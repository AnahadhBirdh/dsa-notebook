// A code question (docs/PRACTICE.md "Code questions: editor and judge"): the playground's editor
// starting from `starter` (Reset; the draft is saved per question), Run with the first test, and
// Submit to the judge (in a Web Worker): Compile error / Wrong answer / Runtime error / Time Limit
// Exceeded / Accepted / Accepted, can be faster. TLE and overflow verdicts link to the lesson steps
// in the question's topics.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { explainPath } from '../../lib/explain/share';
import { readStorage, writeStorage } from '../../lib/storage';
import { useLangPref } from '../../lib/langPref';
import { codeSpecFor, languagesFor } from '../../lib/practice/langs';
import type { LangId } from '../../lang';
import { LanguageHint, LanguagePicker } from '../lang/LanguagePicker';
import { SUPPORTED_VERSIONS } from '../../lib/practice/check';
import { setLastVerdict } from '../../lib/practice/lastVerdict';
import type { Judgement } from '../../lib/practice/judge';
import { progressOf, saveDraft, updatePractice, usePractice } from '../../lib/practice/progress';
import { CodeEditor } from '../../playground/CodeEditor';
import type { TraceEvent } from '../../playground/interpreter';
import type { RunInfo } from '../../playground/protocol';
import { judgeJob, runJob } from '../../playground/runner';
import type { CodeSpec, Question } from '../../types/practice';
import { IterationsTab, OutputTab } from '../playground/ResultTabs';
import { TraceView } from '../playground/TraceView';
import { StepLink } from './StepLink';

type CodeQuestion = Question & { kind: 'code' };

/** The language picker, then the editor and judge for that language (C++ or C; the same tests). */
export function CodeAnswer({ q, onAnswer, solved }: { q: CodeQuestion; onAnswer: (correct: boolean) => void; solved: boolean }) {
  const [pref, setPref] = useLangPref();
  const langs = languagesFor(q.id);
  const lang = langs.includes(pref) ? pref : 'cpp';
  const spec = codeSpecFor(q.id, q.code, lang) ?? q.code;
  return (
    <>
      <div className="pr-code__lang">
        <LanguagePicker value={lang} onChange={setPref} />
        {!langs.includes(pref) && <span className="pr-muted"> This question is in C++ only for now.</span>}
      </div>
      <CodeAnswerIn key={lang} q={q} spec={spec} lang={lang} onAnswer={onAnswer} solved={solved} onSwitch={setPref} />
    </>
  );
}

/** C drafts are kept apart from the C++ draft (the practice progress keeps one draft per question). */
const cDraftKey = (id: string) => `dsa-notebook:practice-draft:c:${id}`;

function CodeAnswerIn({ q, spec, lang, onAnswer, solved, onSwitch }: { q: CodeQuestion; spec: CodeSpec; lang: LangId; onAnswer: (correct: boolean) => void; solved: boolean; onSwitch: (lang: LangId) => void }) {
  const practice = usePractice();
  const saved = lang === 'cpp' ? progressOf(practice, q.id).draft : readStorage(cDraftKey(q.id));
  const [code, setCode] = useState(saved ?? spec.starter);
  const [busy, setBusy] = useState<'run' | 'submit' | 'trace' | null>(null);
  const [run, setRun] = useState<{ result: RunInfo | null; failure: string | null } | null>(null);
  const [trace, setTrace] = useState<{ events: TraceEvent[]; error: string | null; id: number } | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<Judgement | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  // save the draft (not the untouched starter)
  useEffect(() => {
    const t = setTimeout(() => {
      if (lang === 'cpp') updatePractice((d) => saveDraft(d, q.id, code === spec.starter ? null : code));
      else writeStorage(cDraftKey(q.id), code);
    }, 400);
    return () => clearTimeout(t);
  }, [code, q.id, spec.starter, lang]);

  if (!SUPPORTED_VERSIONS.has(spec.requires ?? 'v1')) {
    return <p className="pr-soon">Coding for this question comes soon (the playground doesn&apos;t run {spec.requires ?? 'v1'} yet). The hints and the solution are below.</p>;
  }

  const first = spec.tests[0];
  const args = Object.fromEntries(Object.entries(first?.args ?? {}).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : String(v)]));
  const doRun = async (withTrace: boolean) => {
    cancel.current?.();
    setBusy(withTrace ? 'trace' : 'run');
    setTrace(null);
    const job = runJob({ source: code, entry: spec.entry, args, lang }, withTrace);
    cancel.current = job.cancel;
    const r = await job.promise;
    setBusy(null);
    if (!r.ok) return setRun({ result: null, failure: r.message });
    setRun({ result: r.value, failure: null });
    if (withTrace) setTrace({ events: r.value.trace ?? [], error: r.value.error?.message ?? null, id: Date.now() });
  };
  const submit = async () => {
    cancel.current?.();
    setBusy('submit');
    setFailure(null);
    setVerdict(null);
    const job = judgeJob({ source: code, spec });
    cancel.current = job.cancel;
    const r = await job.promise;
    setBusy(null);
    if (!r.ok) {
      setFailure(r.message.includes('took too long') ? 'Stopped: probably an infinite loop (the judge gives up after 20 seconds).' : r.message);
      return;
    }
    setVerdict(r.value);
    const v = r.value.verdict;
    setLastVerdict(q.id, verdictText(r.value));
    onAnswer(v.kind === 'accepted');
  };

  return (
    <div className="pr-code">
      <div className="pr-code__bar">
        <span className="pr-muted">
          Write <code>{spec.entry}</code>({spec.params.map((p) => `${p.type} ${p.name}`).join(', ')}) → {spec.returns}
        </span>
        <button
          type="button"
          className="pr-link"
          onClick={() => {
            if (code === spec.starter || window.confirm('Reset to the starter code? Your code will be replaced.')) setCode(spec.starter);
          }}
        >
          Reset to starter
        </button>
      </div>
      <LanguageHint code={code} lang={lang} onSwitch={onSwitch} />
      <CodeEditor value={code} onChange={setCode} activeLine={trace ? line : null} readOnly={trace !== null} label={`Your code for ${q.title}`} />
      <div className="pr-answer__row">
        <button type="button" className="pr-btn" onClick={() => void doRun(false)} disabled={busy !== null}>
          {busy === 'run' ? 'Running…' : '▶ Run'}
        </button>
        <button type="button" className="pr-btn" onClick={() => (trace ? setTrace(null) : void doRun(true))} disabled={busy !== null && busy !== 'trace'}>
          {trace ? 'Stop stepping' : busy === 'trace' ? 'Recording…' : 'Step through'}
        </button>
        <button type="button" className="pr-btn is-main" onClick={() => void submit()} disabled={busy !== null}>
          {busy === 'submit' ? 'Judging…' : 'Submit'}
        </button>
      </div>
      {first && (
        <p className="pr-muted">
          Run uses the sample input: {Object.entries(first.args).map(([k, v]) => `${k} = ${Array.isArray(v) ? `[${v.join(', ')}]` : String(v)}`).join(', ')}
        </p>
      )}
      <div aria-live="polite">
        {failure && <p className="pr-verdict is-bad">{failure}</p>}
        {verdict && <VerdictCard j={verdict} q={q} />}
        {verdict && (
          <Link className="pr-btn pr-explain" to={`${explainPath({ code, entry: spec.entry, args, lang })}&from=practice/${q.id}`}>
            ✨ Explain my code
          </Link>
        )}
        {!verdict && !failure && solved && <p className="pr-feedback is-ok">✓ Solved before. Submit again any time.</p>}
      </div>
      {trace && trace.events.length > 0 && <TraceView events={trace.events} runId={trace.id} onLine={setLine} error={trace.error} />}
      {run && !trace && (
        <div className="pr-run">
          <OutputTab result={run.result} failure={run.failure} />
          <IterationsTab result={run.result} />
        </div>
      )}
    </div>
  );
}

function TopicLinks({ q, prefer }: { q: CodeQuestion; prefer?: RegExp }) {
  const keys = q.topics.map((t) => `${t.lesson}/${t.step}`);
  const chosen = prefer ? keys.filter((k) => prefer.test(k)) : [];
  const show = chosen.length ? chosen : keys;
  return (
    <span className="pr-verdict__links">
      See{' '}
      {show.map((k, i) => (
        <span key={k}>
          {i > 0 && ', '}
          <StepLink stepKey={k} />
        </span>
      ))}
    </span>
  );
}

function VerdictCard({ j, q }: { j: Judgement; q: CodeQuestion }) {
  const v = j.verdict;
  const tests = `${j.passed} of ${j.total} tests passed`;
  switch (v.kind) {
    case 'compile':
      return (
        <div className="pr-verdict is-bad">
          <strong>Compile error</strong>
          <p className="pr-mono">{v.message}</p>
        </div>
      );
    case 'wrong':
      return (
        <div className="pr-verdict is-bad">
          <strong>Wrong answer</strong> on test {v.test} · {tests}
          <dl className="pr-io">
            <dt>Input</dt>
            <dd className="pr-mono">{Object.entries(v.input).map(([k, x]) => `${k} = ${x}`).join(', ')}</dd>
            <dt>Expected</dt>
            <dd className="pr-mono">{v.expected}</dd>
            <dt>Yours</dt>
            <dd className="pr-mono">{v.yours}</dd>
          </dl>
          {v.overflow && (
            <p className="pr-verdict__note">
              Your value overflowed: {v.overflow} <TopicLinks q={q} prefer={/class-06/} />
            </p>
          )}
        </div>
      );
    case 'runtime':
      return (
        <div className="pr-verdict is-bad">
          <strong>Runtime error</strong> on test {v.test}
          <p className="pr-mono">{v.message}</p>
          <p className="pr-muted">Input: {Object.entries(v.input).map(([k, x]) => `${k} = ${x}`).join(', ')}</p>
        </div>
      );
    case 'tle':
      return (
        <div className="pr-verdict is-tle">
          <strong>Time Limit Exceeded</strong> · {tests}
          <p>
            Correct answers, but at {v.at} your {v.yours} code needs about {v.iterations} iterations ≈ <strong>{v.time}</strong> (10⁸ iterations per second, limit 1 sec). Target: {v.target}.
          </p>
          <TopicLinks q={q} />
        </div>
      );
    case 'accepted':
      return (
        <div className={`pr-verdict ${v.slower ? 'is-maybe' : 'is-ok'}`}>
          <strong>{v.slower ? 'Accepted, can be faster' : 'Accepted ✓'}</strong> · {tests}
          <p>
            Your code: {v.yours.time ?? '?'} · {v.yours.space ?? '?'}. Target: {v.target.time} · {v.target.space}.
          </p>
          {v.speedUnknown && <p className="pr-muted">Couldn&apos;t check speed: the analyzer couldn&apos;t determine your code&apos;s time complexity.</p>}
          {v.slower && <TopicLinks q={q} />}
        </div>
      );
  }
}

/** The verdict in one line (sent with an AI hint request). */
function verdictText(j: Judgement): string {
  const v = j.verdict;
  switch (v.kind) {
    case 'compile':
      return `Compile error: ${v.message}`;
    case 'wrong':
      return `Wrong answer on input ${Object.entries(v.input).map(([k, x]) => `${k} = ${x}`).join(', ')}: expected ${v.expected}, got ${v.yours}${v.overflow ? ` (${v.overflow})` : ''}`;
    case 'runtime':
      return `Runtime error: ${v.message}`;
    case 'tle':
      return `Time Limit Exceeded: ${v.yours} needs ${v.iterations} iterations at ${v.at}; target ${v.target}`;
    case 'accepted':
      return v.slower ? `Accepted but slower than the target (${v.yours.time} vs ${v.target.time})` : 'Accepted';
  }
}
