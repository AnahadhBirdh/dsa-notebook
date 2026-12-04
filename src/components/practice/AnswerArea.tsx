// The answer area for every kind except code (docs/PRACTICE.md "Question kinds and how they are
// checked"): mcq, numeric, formula, output ("Run it" plays the code with the playground trace after
// any attempt) and think (model answer, then a self-check). Results are announced (aria-live).

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { checkNumeric, checkOutput } from '../../lib/practice/answers';
import { checkFormula } from '../../lib/practice/formula';
import { formatNumber } from '../../lib/mathExpr';
import type { TraceEvent } from '../../playground/interpreter';
import { runJob } from '../../playground/runner';
import type { Question } from '../../types/practice';
import { CodeBlock } from '../lesson/CodeBlock';
import { MathText } from '../lesson/MathText';
import { TraceView } from '../playground/TraceView';
import { outputRunOptions } from '../../lib/practice/outputRun';

export interface AnswerProps {
  /** A checked answer: true = correct. */
  onAnswer: (correct: boolean) => void;
  /** Already solved: show it as such. */
  solved: boolean;
}

type Feedback = { tone: 'ok' | 'bad' | 'info'; text: string } | null;

function FeedbackLine({ feedback }: { feedback: Feedback }) {
  return (
    <p className={`pr-feedback${feedback ? ` is-${feedback.tone}` : ''}`} role="status" aria-live="polite">
      {feedback?.text ?? ''}
    </p>
  );
}

export function AnswerArea({ question, onAnswer, solved, onShowSolution }: AnswerProps & { question: Question; onShowSolution: () => void }) {
  switch (question.kind) {
    case 'mcq':
      return <McqAnswer q={question} onAnswer={onAnswer} solved={solved} />;
    case 'numeric':
      return <TextAnswer q={question} onAnswer={onAnswer} solved={solved} />;
    case 'formula':
      return <TextAnswer q={question} onAnswer={onAnswer} solved={solved} />;
    case 'output':
      return <OutputAnswer q={question} onAnswer={onAnswer} solved={solved} />;
    case 'think':
      return <ThinkAnswer onAnswer={onAnswer} solved={solved} onShowSolution={onShowSolution} />;
    default:
      return null;
  }
}

function McqAnswer({ q, onAnswer, solved }: AnswerProps & { q: Question & { kind: 'mcq' } }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const right = picked.includes(q.correct) || solved;
  const choose = (k: number) => {
    if (right || picked.includes(k)) return;
    setPicked((p) => [...p, k]);
    const ok = k === q.correct;
    setFeedback(ok ? { tone: 'ok', text: '✓ Correct!' } : { tone: 'bad', text: 'Not this one. Try again (or use a hint).' });
    onAnswer(ok);
  };
  // keys 1–4 pick an option (not while typing somewhere)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      const k = Number(e.key) - 1;
      if (Number.isInteger(k) && k >= 0 && k < q.options.length) {
        e.preventDefault();
        choose(k);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="pr-answer">
      <ol className="pr-options" aria-label="Choose one answer (keys 1 to 4)">
        {q.options.map((o, k) => {
          const state = (right && k === q.correct) ? 'is-right' : picked.includes(k) && k !== q.correct ? 'is-wrong' : '';
          return (
            <li key={k}>
              <button type="button" className={`pr-option ${state}`} onClick={() => choose(k)} aria-pressed={picked.includes(k)} disabled={right && k !== q.correct}>
                <span className="pr-option__key">{k + 1}</span>
                <span>
                  <MathText text={o} />
                </span>
                {state === 'is-right' && <span className="sr-only"> (correct)</span>}
                {state === 'is-wrong' && <span className="sr-only"> (wrong)</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <FeedbackLine feedback={feedback ?? (solved ? { tone: 'ok', text: '✓ Solved' } : null)} />
    </div>
  );
}

function TextAnswer({ q, onAnswer, solved }: AnswerProps & { q: Question & ({ kind: 'numeric' } | { kind: 'formula' }) }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(solved ? { tone: 'ok', text: '✓ Solved' } : null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() === '') return;
    if (q.kind === 'numeric') {
      const r = checkNumeric(value, q.answer, q.unit);
      if (r === 'unreadable') return setFeedback({ tone: 'info', text: 'Type a number (like 1275 or 1,275).' });
      setFeedback(r === 'correct' ? { tone: 'ok', text: '✓ Correct!' } : { tone: 'bad', text: 'Not quite. Check your working (a hint can help).' });
      onAnswer(r === 'correct');
      return;
    }
    const r = checkFormula(value, q.answer, q.variables);
    if (r.kind === 'unreadable') return setFeedback({ tone: 'info', text: `I can't read this formula: ${r.error}` });
    if (r.kind === 'correct') setFeedback({ tone: 'ok', text: '✓ Correct! (checked at N = 1 … 30)' });
    else setFeedback({ tone: 'bad', text: `Not the same: at ${Object.entries(r.at).map(([k, v]) => `${k} = ${v}`).join(', ')} yours gives ${formatNumber(r.yours)}, the answer gives ${formatNumber(r.expected)}.` });
    onAnswer(r.kind === 'correct');
  };
  return (
    <form className="pr-answer" onSubmit={submit}>
      <label htmlFor={id} className="pr-answer__label">
        {q.kind === 'numeric' ? 'Your answer (a number)' : `Your formula in ${(q.variables ?? ['N']).join(', ')}`}
      </label>
      <div className="pr-answer__row">
        <input
          id={id}
          type="text"
          inputMode={q.kind === 'numeric' ? 'decimal' : 'text'}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={q.kind === 'numeric' ? 'e.g. 1275' : 'e.g. N(N+1)/2'}
        />
        {q.kind === 'numeric' && q.unit && <span className="pr-answer__unit">{q.unit}</span>}
        <button type="submit" className="pr-btn is-main">
          Check
        </button>
      </div>
      {q.kind === 'formula' && <p className="pr-muted">Use N, numbers, + − × / ^ and brackets. 2N and N(N+1) are fine.</p>}
      <FeedbackLine feedback={feedback} />
    </form>
  );
}

function OutputAnswer({ q, onAnswer, solved }: AnswerProps & { q: Question & { kind: 'output' } }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(solved);
  const [feedback, setFeedback] = useState<Feedback>(solved ? { tone: 'ok', text: '✓ Solved' } : null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = checkOutput(value, q.answer);
    setTried(true);
    setFeedback(
      r.kind === 'correct'
        ? { tone: 'ok', text: '✓ Correct!' }
        : { tone: 'bad', text: r.yours === null ? `Line ${r.line} is missing.` : r.expected === null ? `There is an extra line ${r.line}.` : `Line ${r.line} is not right.` },
    );
    onAnswer(r.kind === 'correct');
  };
  return (
    <form className="pr-answer" onSubmit={submit}>
      <label htmlFor={id} className="pr-answer__label">
        What does it print? (one line per line)
      </label>
      <textarea
        id={id}
        rows={Math.min(10, Math.max(4, q.answer.split('\n').length + 1))}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
        }}
        spellCheck={false}
        className="pr-mono"
      />
      <div className="pr-answer__row">
        <button type="submit" className="pr-btn is-main">
          Check
        </button>
        <span className="pr-muted">Ctrl + Enter</span>
      </div>
      <FeedbackLine feedback={feedback} />
      {tried && <RunIt code={q.code} args={q.args ?? {}} />}
    </form>
  );
}

/** "Run it": the code played step by step with the playground's trace. */
function RunIt({ code, args }: { code: string; args: Record<string, unknown> }) {
  const [trace, setTrace] = useState<{ events: TraceEvent[]; error: string | null } | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const start = async () => {
    setBusy(true);
    const how = outputRunOptions(code);
    const job = runJob({ source: code, entry: how.entry ?? null, lang: how.lang, args: Object.fromEntries(Object.entries(args).map(([k, v]) => [k, String(v)])) }, true);
    cancel.current = job.cancel;
    const r = await job.promise;
    setBusy(false);
    if (r.ok) setTrace({ events: r.value.trace ?? [], error: r.value.error?.message ?? null });
    else setTrace({ events: [], error: r.message });
  };
  if (!trace)
    return (
      <button type="button" className="pr-btn" onClick={() => void start()} disabled={busy}>
        {busy ? 'Running…' : '▶ Run it (step by step)'}
      </button>
    );
  return (
    <div className="pr-runit">
      <CodeBlock code={{ language: outputRunOptions(code).lang, content: code }} highlightLine={line} />
      {trace.events.length > 0 ? <TraceView events={trace.events} runId={1} onLine={setLine} error={trace.error} /> : <p className="pg-error">{trace.error}</p>}
    </div>
  );
}

function ThinkAnswer({ onAnswer, solved, onShowSolution }: AnswerProps & { onShowSolution: () => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [shown, setShown] = useState(solved);
  const [feedback, setFeedback] = useState<Feedback>(solved ? { tone: 'ok', text: '✓ Solved' } : null);
  return (
    <div className="pr-answer">
      <label htmlFor={id} className="pr-answer__label">
        Your answer (for yourself: it is not graded)
      </label>
      <textarea id={id} rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      {!shown ? (
        <button
          type="button"
          className="pr-btn is-main"
          onClick={() => {
            setShown(true);
            onShowSolution();
          }}
        >
          Show model answer
        </button>
      ) : (
        <div className="pr-answer__row" role="group" aria-label="How did you do?">
          <button
            type="button"
            className="pr-btn is-ok"
            onClick={() => {
              setFeedback({ tone: 'ok', text: '✓ Marked as solved.' });
              onAnswer(true);
            }}
          >
            I had it
          </button>
          <button
            type="button"
            className="pr-btn"
            onClick={() => {
              setFeedback({ tone: 'bad', text: 'Saved for review: it comes back tomorrow.' });
              onAnswer(false);
            }}
          >
            I missed something
          </button>
        </div>
      )}
      <FeedbackLine feedback={feedback} />
    </div>
  );
}
