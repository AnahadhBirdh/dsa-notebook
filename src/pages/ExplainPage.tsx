// "Explain my code" (docs/EXPLAIN_MY_CODE.md): #/explain. The student pastes or writes code (or
// picks an Example, or opens a share link / a "Explain my code" button from the playground or a
// practice question), and the app explains it the way the lessons do: summary, code map, an animation
// with chapters, the complexity, the patterns with links to the lessons, things to check, practice,
// and an optional AI summary. Every number comes from running the code or from the analyzer.
// Always labelled "your code, explained by the app (not from the notes)".

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CodeMapView } from '../components/explain/CodeMapView';
import { ExplainAi } from '../components/explain/ExplainAi';
import { ComplexityCard, LearnThis, PractiseThis, ThingsToCheck } from '../components/explain/ExplainSections';
import { ExplainStage } from '../components/explain/ExplainStage';
import { GuideIcon } from '../components/guide/GuideIcon';
import { GuideText } from '../components/guide/GuideText';
import { ArrayParamField } from '../components/playground/ArrayParamField';
import { APP_NAME } from '../config';
import { buildExplanation, EXPLAIN_LABEL, parseForExplain, type Explanation } from '../lib/explain/explain';
import type { CodePart } from '../lib/explain/codeMap';
import { EXAMPLES } from '../lib/explain/examples';
import { defaultInputs, INPUT_TIP } from '../lib/explain/inputs';
import { addToHistory, clearHistory, decodeShare, encodeShare, loadHistory, SHARE_MAX_CODE, type HistoryItem } from '../lib/explain/share';
import type { Program } from '../playground/ast';
import { CodeEditor } from '../playground/CodeEditor';
import { EstimateBox } from '../components/playground/ComplexityPanel';
import type { Estimate } from '../analysis/estimate';
import type { LangId } from '../lang';
import { readsInput, useLangPref } from '../lib/langPref';
import { InputBox, LanguageHint, LanguagePicker } from '../components/lang/LanguagePicker';
import { listFunctions, typeName } from '../playground/interpreter';
import { originFor } from '../playground/origin';
import { explainJob } from '../playground/runner';

type Result =
  | { kind: 'ok'; explanation: Explanation; program: Program; entry: string; code: string; key: string }
  | { kind: 'unsupported'; message: string; rough: CodePart[]; code: string; estimate: Estimate | null }
  | { kind: 'error'; message: string };

const START = EXAMPLES.find((e) => e.id === 'ex-sqrt') ?? EXAMPLES[0];

export default function ExplainPage() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const shared = search.get('c');
  const from = search.get('from');
  const origin = useMemo(() => {
    if (!from) return null;
    const [a, b] = from.split('/');
    return originFor(a, b);
  }, [from]);

  const initial = useMemo(() => (shared ? decodeShare(shared) : null), [shared]);
  const [code, setCode] = useState(initial?.code ?? START?.code ?? '');
  const [entryChoice, setEntryChoice] = useState<string | null>(initial?.entry ?? START?.entry ?? null);
  const [args, setArgs] = useState<Record<string, string>>(initial?.args ?? START?.args ?? {});
  const [prefLang, setPrefLang] = useLangPref();
  const [langChoice, setLangChoice] = useState<LangId | null>(initial?.lang ?? null);
  const lang = langChoice ?? prefLang;
  const pickLang = (l: LangId) => {
    setLangChoice(l);
    setPrefLang(l);
  };
  const [stdin, setStdin] = useState(initial?.stdin ?? '');
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [copied, setCopied] = useState<string | null>(null);
  const [jump, setJump] = useState<{ frame: number; n: number } | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const runs = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => cancel.current?.(), []);

  // the functions in the code and the inputs of the one to explain (small defaults)
  const parsed = useMemo(() => parseForExplain(code, entryChoice, lang), [code, entryChoice, lang]);
  const program = parsed.kind === 'ok' ? parsed.program : null;
  const entry = parsed.kind === 'ok' ? parsed.entry : null;
  const fn = program ? listFunctions(program).find((f) => f.name === entry) : undefined;
  const defaults = useMemo(() => (program && entry ? defaultInputs(program, entry) : {}), [program, entry]);
  const values = useMemo(() => Object.fromEntries((fn?.params ?? []).map((p) => [p.name, args[p.name] ?? defaults[p.name] ?? ''])), [fn, args, defaults]);

  const explain = async (src: string, entryName: string | null, given: Record<string, string>, language: LangId = lang, input: string = stdin) => {
    cancel.current?.();
    setFailure(null);
    const p = parseForExplain(src, entryName, language);
    if (p.kind === 'unsupported') return setResult({ kind: 'unsupported', message: p.message, rough: p.rough, code: src, estimate: p.estimate });
    if (p.kind === 'error') return setResult({ kind: 'error', message: p.message });
    const fnInfo = listFunctions(p.program).find((f) => f.name === p.entry);
    const d = defaultInputs(p.program, p.entry);
    const full = Object.fromEntries((fnInfo?.params ?? []).map((x) => [x.name, given[x.name] ?? d[x.name] ?? '']));
    setRunning(true);
    const job = explainJob({ source: src, entry: p.entry, args: full, lang: language, stdin: input });
    cancel.current = job.cancel;
    const out = await job.promise;
    setRunning(false);
    if (!out.ok) {
      if (out.message !== 'Stopped.') setFailure(out.message.includes('took too long') ? 'Stopped after 15 seconds: try smaller inputs.' : out.message);
      return;
    }
    const e = buildExplanation(p.program, p.entry, out.value.run, out.value.analysis);
    if (!e) return setResult({ kind: 'error', message: `There is no function called \`${p.entry}\`.` });
    runs.current++;
    setResult({ kind: 'ok', explanation: e, program: p.program, entry: p.entry, code: src, key: `run-${runs.current}` });
    const title = listFunctions(p.program).find((f) => f.name === p.entry);
    setHistory(addToHistory({ code: src, entry: p.entry, args: full, ...(language !== 'cpp' ? { lang: language } : {}), ...(input ? { stdin: input } : {}), at: Date.now(), title: title ? `${title.name}(${title.params.map((x) => x.name).join(', ')})` : (src.split('\n')[0] ?? '').slice(0, 40) }));
  };

  // a share link (or a button from the playground / practice) explains its code at once
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!initial || opened.current === shared) return;
    opened.current = shared;
    setCode(initial.code);
    setEntryChoice(initial.entry);
    setArgs(initial.args);
    void explain(initial.code, initial.entry, initial.args, initial.lang ?? lang, initial.stdin ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per link
  }, [shared]);

  useEffect(() => {
    document.title = `Explain my code · ${APP_NAME}`;
  }, []);

  const load = (src: string, entryName: string | null, a: Record<string, string>, run: boolean, language: LangId = lang, input = '') => {
    setCode(src);
    setEntryChoice(entryName);
    setArgs(a);
    setStdin(input);
    if (language !== lang) pickLang(language);
    setResult(null);
    if (run) void explain(src, entryName, a, language, input);
  };

  const share = async () => {
    if (code.length > SHARE_MAX_CODE) {
      setCopied('This code is too long to share as a link.');
      return;
    }
    const hash = `/explain?c=${encodeShare({ code, entry, args: values, lang, stdin })}`;
    opened.current = new URLSearchParams(hash.split('?')[1]).get('c');
    navigate(hash, { replace: true });
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied('Link copied. Anyone who opens it sees this code explained.');
    } catch {
      setCopied('The link is in the address bar: copy it from there.');
    }
  };

  const onJump = (frame: number) => {
    setJump((j) => ({ frame, n: (j?.n ?? 0) + 1 }));
    stageRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const arrayLen = (() => {
    const nName = fn?.params.find((q) => !q.dims && (q.name === 'N' || q.name === 'n'))?.name ?? null;
    const n = nName ? Number(values[nName]) : 6;
    return { n: Number.isFinite(n) ? n : 6, nName };
  })();

  return (
    <div className="pg explain-page">
      <p className="pg-label guide">
        <GuideIcon /> {EXPLAIN_LABEL}
      </p>
      <header className="pg-head">
        {origin && (
          <Link to={origin.practiceId ? `/practice/${origin.practiceId}` : `/lesson/${origin.lessonId}/${origin.stepNumber}`} className="pg-back">
            <span aria-hidden="true">←</span> Back to {origin.practiceId ? 'the question' : 'the step'}
          </Link>
        )}
        <h1 className="pg-title">Explain my code</h1>
        <p className="pg-sub">Paste or write a C++ function. The app runs it, animates it step by step, works out its time and space, and links what it finds to the lessons.</p>
      </header>

      <section className="ex-input" aria-label="Your code">
        <div className="pg-toolbar ex-toolbar">
          <LanguagePicker value={lang} onChange={pickLang} />
          <label className="pg-field">
            <span>Examples</span>
            <select
              value=""
              onChange={(e) => {
                const ex = EXAMPLES.find((x) => x.id === e.target.value);
                if (ex) load(ex.code, ex.entry, ex.args, true, 'cpp');
              }}
            >
              <option value="">Choose an example…</option>
              {EXAMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </label>
          {history.length > 0 && (
            <details className="ex-history">
              <summary>History ({history.length})</summary>
              <ul>
                {history.map((h) => (
                  <li key={`${h.at}-${h.title}`}>
                    <button type="button" className="pg-linkbtn" onClick={() => load(h.code, h.entry, h.args, true, h.lang ?? 'cpp', h.stdin ?? '')}>
                      {h.title}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pg-btn pg-btn--quiet"
                onClick={() => {
                  clearHistory();
                  setHistory([]);
                }}
              >
                Clear history
              </button>
            </details>
          )}
        </div>
        <CodeEditor
          value={code}
          onChange={(v) => {
            setCode(v);
            // a changed program: the old explanation, card and banner would be about other code
            setResult(null);
            setFailure(null);
          }}
          label="Code to explain"
        />
        <LanguageHint code={code} lang={lang} onSwitch={pickLang} />
        {parsed.kind === 'error' && <p className="pg-syntax">{parsed.message}</p>}
        {readsInput(code) && <InputBox value={stdin} onChange={setStdin} />}
        <div className="pg-run">
          {program && listFunctions(program).length > 1 && (
            <label className="pg-field">
              <span>Run with</span>
              <select value={entry ?? ''} onChange={(e) => setEntryChoice(e.target.value)}>
                {listFunctions(program).map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name === 'main' ? 'the program (main)' : `${f.name}(${f.params.map((p) => `${typeName(p.type)} ${p.name}${p.dims ? '[]'.repeat(p.dims) : ''}`).join(', ')})`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(fn?.params ?? []).map((p) =>
            p.dims ? (
              <ArrayParamField key={p.name} name={p.name} dims={p.dims} value={values[p.name] ?? ''} onChange={(v) => setArgs((a) => ({ ...a, [p.name]: v }))} {...arrayLen} />
            ) : (
              <label key={p.name} className="pg-field pg-field--param">
                <span>
                  <code>{p.name}</code> =
                </span>
                <input
                  type="text"
                  inputMode={p.type === 'double' ? 'decimal' : 'numeric'}
                  value={values[p.name] ?? ''}
                  onChange={(e) => setArgs((a) => ({ ...a, [p.name]: e.target.value }))}
                  aria-label={`Value of ${p.name}`}
                />
              </label>
            ),
          )}
          <button type="button" className="pg-btn pg-btn--run" onClick={() => void explain(code, entry, values)} disabled={running || parsed.kind === 'error'}>
            {running ? 'Explaining…' : '✨ Explain my code'}
          </button>
          <button type="button" className="pg-btn pg-btn--quiet" onClick={() => void share()} disabled={parsed.kind !== 'ok'}>
            Share
          </button>
        </div>
        <p className="pg-muted ex-tip">{INPUT_TIP}</p>
        <p className="pg-muted" role="status" aria-live="polite">
          {copied ?? ''}
        </p>
        {failure && (
          <p className="pg-error" role="alert">
            {failure}
          </p>
        )}
      </section>

      {result?.kind === 'error' && (
        <p className="pg-error" role="alert">
          {result.message}
        </p>
      )}

      {result?.kind === 'unsupported' && (
        <div className="ex-result">
          <p className="ex-honest guide" role="status">
            <GuideIcon />
            <span>
              <GuideText text={result.message} />
            </span>
          </p>
          <section className="ex-section" aria-labelledby="ex-est-title">
            <h2 id="ex-est-title" className="ex-h2">
              Time and space (from reading the code only, not run)
            </h2>
            <EstimateBox message="" estimate={result.estimate} />
          </section>
          <CodeMapView code={result.code} parts={result.rough} />
        </div>
      )}

      {result?.kind === 'ok' && (
        <div className="ex-result" aria-live="polite">
          {result.explanation.banner && (
            <p className="ex-banner">
              <GuideText text={result.explanation.banner} />
            </p>
          )}
          <p className="ex-summary guide">
            <GuideIcon />
            <span>
              <GuideText text={result.explanation.summary} />
            </span>
          </p>
          <div className="ex-main">
            <div ref={stageRef} className="ex-main__stage">
              <ExplainStage explanation={result.explanation} program={result.program} entry={result.entry} code={result.code} runKey={result.key} jump={jump} />
            </div>
            <div className="ex-main__map">
              <CodeMapView code={result.code} parts={result.explanation.parts} partFrame={result.explanation.plan.partFrame} onJump={onJump} />
            </div>
          </div>
          <ComplexityCard explanation={result.explanation} targets={origin && origin.code.trim() !== '' ? origin.targets : null} code={result.code} />
          <LearnThis explanation={result.explanation} />
          <ThingsToCheck explanation={result.explanation} />
          <PractiseThis explanation={result.explanation} exclude={origin?.practiceId ?? null} />
          <ExplainAi explanation={result.explanation} code={result.code} />
        </div>
      )}
    </div>
  );
}
