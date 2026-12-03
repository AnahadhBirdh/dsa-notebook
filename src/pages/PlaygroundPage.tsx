// The code playground (docs/PLAYGROUND.md): #/playground (an empty template) and
// #/playground/:lessonId/:stepNumber (an editable COPY of that step's code; the notes' code itself
// never changes). Students edit, run (in a Web Worker with a 3-second limit), and see the output,
// how many times each loop ran, its time & space complexity (docs/COMPLEXITY.md: with reasons, checked
// by running, compared with the step's target after a correctness check), and a line-by-line trace.
// Always labelled "Playground: your own experiments, not part of the notes".
// "Ask Satya": select code → "Ask about this"; "Ask about my code"; "Ask about this error".

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { AskAssistant, type AskAbout } from '../components/assistant/AskAssistant';
import { AskChip, EXPLAIN_PROMPT } from '../components/assistant/AskChip';
import { openAsk } from '../components/assistant/assistantBus';
import { GuideIcon } from '../components/guide/GuideIcon';
import { ComplexityPanel, type TargetInfo } from '../components/playground/ComplexityPanel';
import { IterationsTab, OutputTab } from '../components/playground/ResultTabs';
import { TraceView } from '../components/playground/TraceView';
import { APP_NAME, ASK_LIMITS, ASSISTANT_NAME } from '../config';
import { PLAYGROUND_LESSON } from '../lib/assistantContext';
import { loadLessons } from '../lib/loadLessons';
import { runnableCode } from '../lib/runnableCode';
import { flattenSteps, stepPath } from '../lib/steps';
import { CodeEditor, type EditorSelection } from '../playground/CodeEditor';
import { clearDraft, draftKey, loadDraft, saveDraft, TEMPLATE } from '../playground/drafts';
import { PlaygroundError } from '../playground/errors';
import { DEFAULT_ARRAY, defaultArg, defaultEntry, listFunctions, typeName, type FunctionInfo } from '../playground/interpreter';
import { ArrayParamField } from '../components/playground/ArrayParamField';
import { parseProgram } from '../playground/parser';
import { loadPractice } from '../lib/practice/load';
import { findStep } from '../lib/practice/steps';
import type { Problem } from '../types/lesson';
import type { AnalysisInfo, RunInfo } from '../playground/protocol';
import { analyzeJob, runJob } from '../playground/runner';

export const PLAYGROUND_LABEL = 'Playground: your own experiments, not part of the notes';

export interface PlaygroundOrigin {
  lessonId: string;
  classNumber: number;
  stepNumber: number;
  stepTitle: string;
  code: string;
  /** "What it should be" for this step's code (docs/COMPLEXITY.md). */
  targets: TargetInfo | null;
  /** The copy starts from the runnable version (Extra) because the notes' code can't run as written. */
  runnableVersion: boolean;
  /** The code to compare answers with, and how to test (problem.reference or the notes' code). */
  reference: string;
  problem: Problem | null;
  /** Opened from a practice question's solution ("Open in Playground"). */
  practiceId?: string;
}

/** A practice question's reference solution, opened in the playground (written for this app). */
function practiceOrigin(id: string): PlaygroundOrigin | null {
  const q = loadPractice().byId.get(id);
  if (!q || q.kind !== 'code') return null;
  // the lesson step the question is based on first (for the Ask panel's context)
  const anchor = q.topics.map((t) => findStep(`${t.lesson}/${t.step}`)).find(Boolean);
  if (!anchor) return null;
  const spec = q.code;
  return {
    lessonId: anchor.lesson.id,
    classNumber: anchor.lesson.classNumber,
    stepNumber: anchor.number,
    stepTitle: `Practice: ${q.title}`,
    code: spec.reference,
    runnableVersion: false,
    targets: { classNumber: anchor.lesson.classNumber, stepNumber: anchor.number, time: { value: spec.target.time, source: 'extra' }, space: { value: spec.target.space, source: 'extra' } },
    reference: spec.reference,
    problem: { constraints: spec.constraints, tests: spec.tests, ...(spec.inputs ? { inputs: spec.inputs } : {}) },
    practiceId: q.id,
  };
}

export default function PlaygroundPage() {
  const { lessonId, stepNumber } = useParams();
  const origin = useMemo<PlaygroundOrigin | null>(() => {
    if (!lessonId || !stepNumber) return null;
    if (lessonId === 'practice') return practiceOrigin(stepNumber);
    const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
    const flat = lesson ? flattenSteps(lesson)[Number(stepNumber) - 1] : undefined;
    if (!lesson || !flat?.step.code) return null;
    const step = flat.step;
    const code = step.code as NonNullable<typeof step.code>;
    // the runnable version when the notes' code is not valid C++ as written
    const runnable = runnableCode(step);
    const startCode = runnable.kind === 'runAs' ? runnable.code : code.content;
    return {
      lessonId: lesson.id,
      classNumber: lesson.classNumber,
      stepNumber: flat.number,
      stepTitle: step.title,
      code: startCode,
      runnableVersion: runnable.kind === 'runAs',
      targets: step.complexity ? { classNumber: lesson.classNumber, stepNumber: flat.number, ...step.complexity } : null,
      reference: step.problem?.reference ?? startCode,
      problem: step.problem ?? null,
    };
  }, [lessonId, stepNumber]);
  const key = origin?.practiceId ? `${draftKey(null, null)}:practice:${origin.practiceId}` : draftKey(origin?.lessonId ?? null, origin?.stepNumber ?? null);
  return <PlaygroundView key={key} origin={origin} draft={key} missing={Boolean(lessonId) && origin === null} />;
}

type Tab = 'output' | 'iterations' | 'complexity' | 'trace';
const TABS: { id: Tab; label: string }[] = [
  { id: 'output', label: 'Output' },
  { id: 'iterations', label: 'Iterations' },
  { id: 'complexity', label: 'Complexity' },
  { id: 'trace', label: 'Trace' },
];

function parse(code: string): { functions: FunctionInfo[]; entry: string | null; error: string | null } {
  try {
    const program = parseProgram(code);
    return { functions: listFunctions(program), entry: defaultEntry(program), error: null };
  } catch (e) {
    if (e instanceof PlaygroundError) return { functions: [], entry: null, error: e.message };
    throw e;
  }
}

interface ViewProps {
  origin: PlaygroundOrigin | null;
  draft: string;
  missing: boolean;
}

function PlaygroundView({ origin, draft, missing }: ViewProps) {
  const { search } = useLocation();
  const original = origin?.code ?? TEMPLATE;
  const [code, setCode] = useState(() => loadDraft(draft) ?? original);
  const [tab, setTab] = useState<Tab>('output');
  const [entryChoice, setEntryChoice] = useState<string | null>(null);
  const [args, setArgs] = useState<Record<string, string>>({});
  const [running, setRunning] = useState<'run' | 'analyze' | 'trace' | null>(null);
  const [runResult, setRunResult] = useState<RunInfo | null>(null);
  const [runFailure, setRunFailure] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<{ result: AnalysisInfo; code: string } | null>(null);
  const [analysisFailure, setAnalysisFailure] = useState<string | null>(null);
  const [trace, setTrace] = useState<{ result: RunInfo; id: number } | null>(null);
  const [traceFailure, setTraceFailure] = useState<string | null>(null);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const traceId = useRef(0);
  // The latest code, for the Ask panel (questions typed there are about the student's code).
  const codeRef = useRef(code);
  useEffect(() => {
    codeRef.current = code;
  });
  const defaultAttachment = useCallback(() => ({ code: codeRef.current }), []);
  const about: AskAbout = origin
    ? {
        lessonId: origin.lessonId,
        stepNumber: origin.stepNumber,
        label: `Playground · your copy of Class ${origin.classNumber} · step ${origin.stepNumber}`,
        chip: `About: your copy of Class ${origin.classNumber} · step ${origin.stepNumber} · ${origin.stepTitle}`,
        conversation: `playground:${origin.lessonId}:${origin.stepNumber}`,
      }
    : { lessonId: PLAYGROUND_LESSON, stepNumber: 0, label: 'Playground', chip: 'About: your playground code', conversation: 'playground' };

  // A selection goes away when the page scrolls (its position would be wrong).
  useEffect(() => {
    if (!selection) return;
    const hide = () => setSelection(null);
    window.addEventListener('scroll', hide, { passive: true, once: true });
    return () => window.removeEventListener('scroll', hide);
  }, [selection]);

  useEffect(() => {
    document.title = `Playground · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
      cancel.current?.();
    };
  }, []);

  // Save the draft (only when it differs from the starting code).
  useEffect(() => {
    if (code === original) clearDraft(draft);
    else saveDraft(draft, code);
  }, [code, original, draft]);

  const parsed = useMemo(() => parse(code), [code]);
  const entry = entryChoice !== null && parsed.functions.some((f) => f.name === entryChoice) ? entryChoice : parsed.entry;
  const fn = parsed.functions.find((f) => f.name === entry) ?? null;
  const argValues = useMemo(
    () =>
      Object.fromEntries(
        (fn?.params ?? []).map((p) => [p.name, args[p.name] ?? (p.dims ? (p.dims === 2 ? '[[1, 2], [3, 4]]' : DEFAULT_ARRAY) : String(defaultArg(p.name)))]),
      ),
    [fn, args],
  );
  const canAnalyze = entry !== null && parsed.error === null;

  const tracing = trace !== null && tab === 'trace';
  /** The error to ask about: a syntax error while typing, or the last run's error. */
  const currentError = parsed.error ?? runResult?.error?.message ?? runFailure ?? null;
  const onLine = useCallback((line: number | null) => setActiveLine(line), []);

  const start = async (kind: 'run' | 'analyze' | 'trace') => {
    cancel.current?.();
    setRunning(kind);
    const input = { source: code, entry, args: argValues };
    if (kind === 'analyze') {
      setTab('complexity');
      setAnalysisFailure(null);
      const analysed = code;
      const job = analyzeJob({ ...input, reference: origin?.reference ?? null, problem: origin?.problem ?? null });
      cancel.current = job.cancel;
      const outcome = await job.promise;
      setRunning(null);
      if (outcome.ok) setAnalysis({ result: outcome.value, code: analysed });
      else if (outcome.message !== 'Stopped.') setAnalysisFailure(outcome.message);
      return;
    }
    const job = runJob(input, kind === 'trace');
    cancel.current = job.cancel;
    const outcome = await job.promise;
    setRunning(null);
    if (kind === 'run') {
      setTab((t) => (t === 'trace' || t === 'complexity' ? 'output' : t));
      setRunFailure(outcome.ok ? null : outcome.message === 'Stopped.' ? null : outcome.message);
      setRunResult(outcome.ok ? outcome.value : null);
      return;
    }
    setTab('trace');
    if (!outcome.ok) {
      if (outcome.message !== 'Stopped.') setTraceFailure(outcome.message);
      return;
    }
    const result = outcome.value;
    if (result.traceCut) {
      setTraceFailure('Too many steps to step through (more than 2,000). Try a smaller N.');
      return;
    }
    if (!result.trace || result.trace.length === 0) {
      setTraceFailure(result.error?.message ?? 'Nothing to step through: this code does nothing yet.');
      return;
    }
    setTraceFailure(null);
    traceId.current++;
    setTrace({ result, id: traceId.current });
  };

  const stopTrace = () => {
    setTrace(null);
    setActiveLine(null);
  };

  const editCode = (next: string) => {
    setCode(next);
    setTrace(null);
  };

  return (
    <div className="pg">
      <p className="pg-label guide">
        <GuideIcon /> {PLAYGROUND_LABEL}
      </p>

      <header className="pg-head">
        {origin ? (
          <>
            <Link to={stepPath(origin.lessonId, origin.stepNumber, search)} className="pg-back">
              <span aria-hidden="true">←</span> Back to the step
            </Link>
            <h1 className="pg-title">
              Try it: {origin.stepTitle} <span className="pg-title__where">Class {origin.classNumber} · step {origin.stepNumber}</span>
            </h1>
            <p className="pg-sub">
              {origin.runnableVersion
                ? "An editable copy of the step's runnable version (Extra): the notes' code can't run exactly as written, so this copy fixes only that. Change anything: the notes stay as they are."
                : "An editable copy of the notes' code. Change anything: the notes stay as they are."}
            </p>
          </>
        ) : (
          <>
            <h1 className="pg-title">Playground</h1>
            <p className="pg-sub">
              {missing ? "That step has no code, so here's an empty playground. " : ''}Write a small C++ function, run it, and see how
              its loops grow.
            </p>
          </>
        )}
      </header>

      <div className="pg-layout">
        <section className="pg-left" aria-label="Your code">
          <div className="pg-toolbar">
            {origin && (
              <button type="button" className="pg-btn pg-btn--quiet" onClick={() => editCode(origin.code)} disabled={code === origin.code}>
                Reset to the notes' code
              </button>
            )}
            <button
              type="button"
              className="pg-btn pg-btn--quiet"
              onClick={() => {
                clearDraft(draft);
                editCode(original);
              }}
              disabled={code === original}
            >
              Clear my draft
            </button>
          </div>
          <CodeEditor
            value={code}
            onChange={editCode}
            readOnly={tracing}
            activeLine={tracing ? activeLine : null}
            label="Code editor"
            onSelection={setSelection}
          />
          {selection && !tracing && (
            <AskChip
              x={selection.x}
              y={selection.y}
              tooLong={selection.text.length > ASK_LIMITS.selectionChars}
              onAsk={() => {
                openAsk({ attachment: { selection: { text: selection.text, source: 'playground' }, code }, question: EXPLAIN_PROMPT });
                setSelection(null);
              }}
            />
          )}
          {tracing && (
            <p className="pg-readonly-note">
              Stepping through: the code is read-only.{' '}
              <button type="button" className="pg-linkbtn" onClick={stopTrace}>
                Stop stepping
              </button>
            </p>
          )}
          {parsed.error && <p className="pg-syntax">{parsed.error}</p>}

          <div className="pg-run">
            {parsed.functions.length > 0 && (
              <label className="pg-field">
                <span>Run</span>
                <select value={entry ?? ''} onChange={(e) => setEntryChoice(e.target.value)}>
                  {parsed.functions.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}({f.params.map((p) => `${typeName(p.type)} ${p.name}${p.dims ? '[]'.repeat(p.dims) : ''}`).join(', ')})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(fn?.params ?? []).map((p) =>
              p.dims ? (
                <ArrayParamField
                  key={p.name}
                  name={p.name}
                  dims={p.dims}
                  value={argValues[p.name] ?? ''}
                  onChange={(v) => setArgs((a) => ({ ...a, [p.name]: v }))}
                  {...arrayLength(fn, argValues)}
                />
              ) : (
                <label key={p.name} className="pg-field pg-field--param">
                  <span>
                    <code>{p.name}</code> =
                  </span>
                  <input
                    type="text"
                    inputMode={p.type === 'double' ? 'decimal' : 'numeric'}
                    value={argValues[p.name] ?? ''}
                    onChange={(e) => setArgs((a) => ({ ...a, [p.name]: e.target.value }))}
                    aria-label={`Value of ${p.name}`}
                  />
                </label>
              ),
            )}
            <button type="button" className="pg-btn pg-btn--run" onClick={() => void start('run')} disabled={running !== null}>
              {running === 'run' ? 'Running…' : '▶ Run'}
            </button>
          </div>
          <div className="pg-ask">
            <button
              type="button"
              className="pg-btn pg-btn--quiet"
              onClick={() => openAsk({ attachment: { code }, question: 'Please look at my code: what does it do, and is anything wrong?', send: true })}
            >
              Ask {ASSISTANT_NAME} about my code
            </button>
            {currentError && (
              <button
                type="button"
                className="pg-btn pg-btn--quiet"
                onClick={() =>
                  openAsk({
                    attachment: { code, error: currentError.slice(0, ASK_LIMITS.errorChars) },
                    question: 'Why do I get this error, and what is the smallest fix?',
                    send: true,
                  })
                }
              >
                Ask {ASSISTANT_NAME} about this error
              </button>
            )}
          </div>
        </section>

        <section className="pg-right" aria-label="Results">
          <div className="pg-tabs" role="tablist" aria-label="Results">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`pg-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`pg-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                className={`pg-tab${tab === t.id ? ' is-active' : ''}`}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => {
                  const k = TABS.findIndex((x) => x.id === t.id);
                  if (e.key === 'ArrowRight') setTab((TABS[(k + 1) % TABS.length] as { id: Tab }).id);
                  if (e.key === 'ArrowLeft') setTab((TABS[(k + TABS.length - 1) % TABS.length] as { id: Tab }).id);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="pg-panel" role="tabpanel" id={`pg-panel-${tab}`} aria-labelledby={`pg-tab-${tab}`}>
            {tab === 'output' && <OutputTab result={runResult} failure={runFailure} />}
            {tab === 'iterations' && <IterationsTab result={runResult} />}
            {tab === 'complexity' && (
              <ComplexityPanel
                analysis={analysis && analysis.code === code ? analysis.result : null}
                failure={analysisFailure}
                running={running === 'analyze'}
                canAnalyze={canAnalyze}
                targets={origin?.targets ?? null}
                code={code}
                onAnalyze={() => void start('analyze')}
              />
            )}
            {tab === 'trace' && (
              <div>
                {!trace && (
                  <>
                    <p className="pg-empty">
                      Step through your code one line at a time, with the values of every variable. Best with a small N (at most 2,000
                      steps).
                    </p>
                    <button type="button" className="pg-btn" onClick={() => void start('trace')} disabled={running !== null}>
                      {running === 'trace' ? 'Recording…' : 'Step through'}
                    </button>
                    {traceFailure && (
                      <p className="pg-error" role="alert">
                        {traceFailure}
                      </p>
                    )}
                  </>
                )}
                {trace && trace.result.trace && (
                  <TraceView events={trace.result.trace} runId={trace.id} onLine={onLine} error={trace.result.error?.message ?? null} />
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <AskAssistant about={about} defaultAttachment={defaultAttachment} />
    </div>
  );
}

/** How many values an array input should have: the value of a parameter named N (else 10). */
function arrayLength(fn: FunctionInfo | null, values: Record<string, string>): { n: number; nName: string | null } {
  const nName = fn?.params.find((q) => !q.dims && (q.name === 'N' || q.name === 'n'))?.name ?? null;
  const n = nName ? Number(values[nName]) : 10;
  return { n: Number.isFinite(n) ? n : 10, nName };
}
