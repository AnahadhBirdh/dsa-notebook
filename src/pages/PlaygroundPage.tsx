// The code playground (docs/PLAYGROUND.md): #/playground (an empty template) and
// #/playground/:lessonId/:stepNumber (an editable COPY of that step's code; the notes' code itself
// never changes). Students edit, run (in a Web Worker with a 3-second limit), and see the output,
// how many times each loop ran, its time & space complexity (docs/COMPLEXITY.md: with reasons, checked
// by running, compared with the step's target after a correctness check), and a line-by-line trace.
// Always labelled "Playground: your own experiments, not part of the notes".
// "Ask Notebook AI": select code → "Ask about this"; "Ask about my code"; "Ask about this error".

import helpText from '../data/help-text.json';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { type AskAbout } from '../components/assistant/AskAssistant';
import { useProvideAskAbout, type AskPage } from '../lib/askAbout';
import { AskChip, EXPLAIN_PROMPT } from '../components/assistant/AskChip';
import { openAsk } from '../components/assistant/assistantBus';
import { AnalysisView, EstimateBox } from '../components/playground/ComplexityPanel';
import { detectUnsupported, estimateFromReading, unsupportedText } from '../analysis/estimate';
import { OutputTab } from '../components/playground/ResultTabs';
import { PlaygroundScene } from '../components/playground/PlaygroundScene';
import { PgComplexity, type Measure } from '../components/playground/PgComplexity';

import { LoadFromLesson } from '../components/playground/LoadFromLesson';
import { VarsCard } from '../components/lesson/SideColumn';
import { CodeHighlightContext, type CodeHighlight, type CodeLine } from '../lib/codeHighlight';
import type { VariableRow } from '../lib/variables';
import { decodeShare, encodeShare } from '../lib/explain/share';
import { formatCode } from '../playground/formatCode';
import { useScreenTop } from '../lib/useScreenTop';
import { APP_NAME, ASK_LIMITS, ASSISTANT_NAME } from '../config';
import { PLAYGROUND_LESSON } from '../lib/assistantContext';
import { stepPath } from '../lib/steps';
import { CodeEditor, type EditorSelection } from '../playground/CodeEditor';
import { clearDraft, draftKey, loadDraft, saveDraft, TEMPLATE } from '../playground/drafts';
import { PlaygroundError } from '../playground/errors';
import { DEFAULT_ARRAY, defaultArg, defaultEntry, functionLabel, listFunctions, type FunctionInfo } from '../playground/interpreter';
import { ArrayParamField } from '../components/playground/ArrayParamField';
import { parseSource, type LangId } from '../lang';
import { useLangPref, readsInput } from '../lib/langPref';
import { InputBox, LanguageHint } from '../components/lang/LanguagePicker';
import { chooseFocus } from '../analysis/roles';
import { measurePlan, RATIO_N } from '../lib/measurePlan';
import type { Program } from '../playground/ast';
import type { AnalysisInfo, RunInfo } from '../playground/protocol';
import { explainPath } from '../lib/explain/share';
import { originFor, type PlaygroundOrigin } from '../playground/origin';
import { analyzeJob, runJob } from '../playground/runner';

/** "Looks wrong?": loaded only when opened. */
const ReportDialog = lazy(() => import('../components/playground/ReportDialog'));

export const PLAYGROUND_LABEL = 'Playground: your own experiments, not part of the notes';

export default function PlaygroundPage() {
  const { lessonId, stepNumber } = useParams();
  const { search } = useLocation();
  const origin = useMemo<PlaygroundOrigin | null>(() => originFor(lessonId, stepNumber), [lessonId, stepNumber]);
  // "Share link": the code in the URL hash (#/playground?c=…); nothing goes to a server
  const shared = useMemo(() => {
    const c = new URLSearchParams(search).get('c');
    return c ? decodeShare(c) : null;
  }, [search]);
  const key = shared ? `shared:${new URLSearchParams(search).get('c')?.slice(0, 40) ?? ''}` : origin?.practiceId ? `${draftKey(null, null)}:practice:${origin.practiceId}` : draftKey(origin?.lessonId ?? null, origin?.stepNumber ?? null);
  return <PlaygroundView key={key} origin={origin} draft={key} shared={shared} missing={Boolean(lessonId) && origin === null} />;
}

/** A container parameter's sample input, LeetCode style ([5,2,8,…], [[1,3],[2,6]]). */
function defaultParamText(stl0: string): string {
  const stl = stl0.replace(/&$/, '');
  if (/^vector<vector</.test(stl)) return '[[1,2,3],[4,5,6],[7,8,9]]';
  if (/^vector<pair</.test(stl)) return '[[1,3],[8,10],[2,6],[15,18]]';
  if (/^vector</.test(stl)) return `[${DEFAULT_ARRAY.replace(/\s+/g, '')}]`;
  return '[]';
}

function parse(code: string, lang: LangId): { functions: FunctionInfo[]; entry: string | null; error: string | null } {
  try {
    const program = parseSource(code, lang);
    // Run: the program (main) when it has one, so its own example data and output are used; the
    // complexity always analyses the focus function (never main when an algorithm exists)
    const main = program.functions.some((f) => f.name === 'main') ? 'main' : null;
    return { functions: listFunctions(program), entry: main ?? chooseFocus(program).focus ?? defaultEntry(program), error: null };
  } catch (e) {
    if (e instanceof PlaygroundError) return { functions: [], entry: null, error: e.message };
    throw e;
  }
}

interface ViewProps {
  origin: PlaygroundOrigin | null;
  draft: string;
  missing: boolean;
  shared: ReturnType<typeof decodeShare>;
}

/** The N chips (docs/PAGES_V2_5.md section 1). */
const N_CHIPS: { value: string; label: string }[] = [
  { value: '4', label: '4' },
  { value: '10', label: '10' },
  { value: '1000', label: '10³' },
  { value: '100000', label: '10⁵' },
];
/** The sizes "Iterations it really ran" measures. */
const MEASURE_N = [10, 100, 1000];

type OutTab = 'output' | 'errors' | 'warnings';

function PlaygroundView({ origin, draft, missing, shared }: ViewProps) {
  const { search } = useLocation();
  const original = shared?.code ?? origin?.code ?? TEMPLATE;
  const [code, setCode] = useState(() => (shared ? shared.code : (loadDraft(draft) ?? original)));
  const [entryChoice, setEntryChoice] = useState<string | null>(shared?.entry ?? null);
  const [args, setArgs] = useState<Record<string, string>>(shared?.args ?? {});
  const [running, setRunning] = useState<'run' | 'analyze' | null>(null);
  const [runResult, setRunResult] = useState<RunInfo | null>(null);
  const [runFailure, setRunFailure] = useState<string | null>(null);
  const [runTime, setRunTime] = useState<number | null>(null);
  const [runId, setRunId] = useState(0);
  /** The values the last run used (the scene draws the same run). */
  const [ranWith, setRanWith] = useState<{ code: string; entry: string | null; args: Record<string, string>; stdin: string } | null>(null);
  const [analysis, setAnalysis] = useState<{ result: AnalysisInfo; code: string } | null>(null);
  const [analysisFailure, setAnalysisFailure] = useState<string | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [outTab, setOutTab] = useState<OutTab>('output');
  const [reporting, setReporting] = useState(false);
  const [selection, setSelection] = useState<EditorSelection | null>(null);
  const [copied, setCopied] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  useScreenTop(pageRef);
  const cancel = useRef<(() => void) | null>(null);
  const cancelMore = useRef<(() => void)[]>([]);
  // The latest code, for the Ask panel (questions typed there are about the student's code).
  const codeRef = useRef(code);
  useEffect(() => {
    codeRef.current = code;
  });
  const defaultAttachment = useCallback(() => ({ code: codeRef.current }), []);
  const aboutKey = origin ? `${origin.lessonId}:${origin.stepNumber}:${origin.classNumber}:${origin.stepTitle}` : '';
  const askPage = useMemo<AskPage>(() => {
    const about: AskAbout = origin
      ? {
          lessonId: origin.lessonId,
          stepNumber: origin.stepNumber,
          label: `Playground · your copy of Class ${origin.classNumber} · step ${origin.stepNumber}`,
          chip: `Your code · Class ${origin.classNumber} · step ${origin.stepNumber}`,
          conversation: `playground:${origin.lessonId}:${origin.stepNumber}`,
        }
      : { lessonId: PLAYGROUND_LESSON, stepNumber: 0, label: 'Playground', chip: 'Your code', conversation: 'playground' };
    return { about, attachment: defaultAttachment };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- origin is described by aboutKey
  }, [aboutKey, defaultAttachment]);
  useProvideAskAbout(askPage);

  // the scene lights the running line in the editor and fills Variables (as on a lesson step)
  const [codeLine, setCodeLine] = useState<CodeLine>(null);
  const [codeVars, setCodeVars] = useState<VariableRow[] | null>(null);
  const highlight = useMemo<CodeHighlight>(() => ({ line: codeLine, setLine: setCodeLine, variables: codeVars, setVariables: setCodeVars }), [codeLine, codeVars]);

  useEffect(() => {
    document.title = `Playground · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
      cancel.current?.();
      cancelMore.current.forEach((c) => c());
    };
  }, []);

  // Save the draft (only when it differs from the starting code; a shared link is not a draft).
  useEffect(() => {
    if (shared) return;
    if (code === original) clearDraft(draft);
    else saveDraft(draft, code);
  }, [code, original, draft, shared]);

  const [prefLang, setPrefLang] = useLangPref();
  const [langChoice, setLangChoice] = useState<LangId | null>(shared?.lang ?? origin?.lang ?? null);
  const lang = langChoice ?? prefLang;
  const pickLang = (l: LangId) => {
    setLangChoice(l);
    if (!origin) setPrefLang(l);
  };
  const [stdin, setStdin] = useState(shared?.stdin ?? origin?.stdin ?? '');
  const parsed = useMemo(() => parse(code, lang), [code, lang]);
  const unsupportedNow = useMemo(() => (parsed.error ? detectUnsupported(code) : null), [parsed.error, code]);
  const entry = entryChoice !== null && parsed.functions.some((f) => f.name === entryChoice) ? entryChoice : parsed.entry;
  const fn = parsed.functions.find((f) => f.name === entry) ?? null;
  const argValues = useMemo(() => paramDefaults(fn, args), [fn, args]);
  const nParam = fn?.params.find((p) => !p.dims && !p.stl && /^n$/i.test(p.name))?.name ?? null;
  const otherParams = (fn?.params ?? []).filter((p) => p.name !== nParam);
  /** The error to ask about: a syntax error while typing, or the last run's error. */
  const currentError = parsed.error ?? runResult?.error?.message ?? runFailure ?? null;
  const errorCount = (parsed.error || runResult?.error || runFailure ? 1 : 0);
  const warnings = [...(runResult?.warnings ?? []), ...(analysis && analysis.code === code ? analysis.result.warnings : [])];

  /** Run: the output and the scene now; then the complexity and the measured counts. */
  const start = async () => {
    cancel.current?.();
    cancelMore.current.forEach((c) => c());
    cancelMore.current = [];
    setRunning('run');
    const input = { source: code, entry, args: argValues, lang, stdin };
    const t0 = clock();
    const job = runJob(input, false);
    cancel.current = job.cancel;
    const outcome = await job.promise;
    setRunTime((clock() - t0) / 1000);
    setRunning(null);
    setRunFailure(outcome.ok ? null : outcome.message === 'Stopped.' ? null : outcome.message);
    setRunResult(outcome.ok ? outcome.value : null);
    if (!outcome.ok || outcome.value.error) setOutTab('errors');
    else setOutTab('output');
    setRanWith({ code, entry, args: argValues, stdin });
    setRunId((k) => k + 1);
    setCodeLine(null);
    setCodeVars(null);
    if (!outcome.ok || entry === null || parsed.error) return;
    // the complexity (read + measured) …
    setAnalysisFailure(null);
    setRunning('analyze');
    const analysed = code;
    const a = analyzeJob({ ...input, reference: origin?.reference ?? null, problem: origin?.problem ?? null, referenceLang: origin?.lang ?? 'cpp' });
    cancelMore.current.push(a.cancel);
    const done = await a.promise;
    setRunning((r) => (r === 'analyze' ? null : r));
    if (done.ok) setAnalysis({ result: done.value, code: analysed });
    else if (done.message !== 'Stopped.') setAnalysisFailure(done.message);
    // … and "Iterations it really ran" at N = 10, 100, 1000, on the ANALYSED function (mergeSort,
    // not main with its fixed data): N itself, or the size of its array / vector parameter filled with
    // random values, with a range's end following it (l = 0, r = N − 1)
    let program: Program;
    try {
      program = parseSource(code, lang);
    } catch {
      setMeasure(null);
      return;
    }
    // no verdict (the analysis could not tell): measured counts would only look like an answer
    if (!done.ok || done.value.time.cx === null) {
      setMeasure(null);
      return;
    }
    const focusName = done.value.focus ?? done.value.entry;
    const target = program.functions.find((f) => f.name === (focusName ?? entry)) ?? null;
    const plan = target ? measurePlan(target) : null;
    if (!target || !plan) {
      setMeasure(null);
      return;
    }
    const base = target.name === entry ? argValues : paramDefaults(parsed.functions.find((f) => f.name === target.name) ?? null, {});
    const steps = async (n: number): Promise<number | null> => {
      const m = runJob({ ...input, entry: target.name, args: { ...base, ...plan.argsFor(n, randomValues) } }, false);
      cancelMore.current.push(m.cancel);
      const r = await m.promise;
      return r.ok && !r.value.error ? (r.value.loops.length ? r.value.loops.reduce((t, l) => t + l.total, 0) : r.value.work) : null;
    };
    const counts: { n: number; count: number | null }[] = [];
    const shown = { code: analysed, param: plan.param, ...(plan.sizeOf ? { sizeOf: plan.sizeOf } : {}) };
    for (const n of MEASURE_N) {
      counts.push({ n, count: await steps(n) });
      setMeasure({ ...shown, counts: [...counts] });
    }
    // the check under "How we know": steps ÷ the time's curve at N = 8, 16, …, 1024 stays flat
    const curve = done.value.time.cx;
    const series: { n: number; count: number | null }[] = [];
    for (const n of RATIO_N) series.push({ n, count: await steps(n) });
    setMeasure({ ...shown, counts: [...counts], series, curve });
  };

  const editCode = (next: string) => {
    setCode(next);
    // results of the old code would be stale (and confusing): clear them
    setRunResult(null);
    setRunFailure(null);
    setRanWith(null);
    setCodeLine(null);
    setCodeVars(null);
  };

  const share = async () => {
    const link = `${window.location.origin}${window.location.pathname}#/playground?c=${encodeShare({ code, entry, args: argValues, lang, stdin })}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      /* no clipboard: the address bar has it too */
    }
    window.history.replaceState(null, '', link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const fileName = lang === 'c' ? 'main.c' : 'main.cpp';
  const explainHref = `${explainPath({ code, entry, args: argValues, lang, stdin })}${origin ? `&from=${origin.practiceId ? `practice/${origin.practiceId}` : `${origin.lessonId}/${origin.stepNumber}`}` : ''}`;

  return (
    <CodeHighlightContext.Provider value={highlight}>
      {/* lesson-v25: the scene card uses the lesson screen's styles */}
      <div ref={pageRef} className="pg2 lesson-v25">
        <header className="pg2-title">
          <div>
            <h1 className="pg2-h1">Playground</h1>
            <p className="page-how">{helpText.pages.playground}</p>
          </div>
          {origin && (
            <Link to={stepPath(origin.lessonId, origin.stepNumber, search)} className="pg2-from">
              <span aria-hidden="true">←</span> Class {origin.classNumber} · step {origin.stepNumber}: {origin.stepTitle}
            </Link>
          )}
          {missing && <span className="pg2-muted">That step has no code, so here is an empty playground.</span>}
          <span className="pg2-gap" />
          <LoadFromLesson />
          <div className="pg2-lang" role="radiogroup" aria-label="Language">
            {(['c', 'cpp'] as const).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} className={`pg2-lang__btn${lang === l ? ' is-on' : ''}`} onClick={() => pickLang(l)}>
                {l === 'c' ? 'C' : 'C++'}
              </button>
            ))}
          </div>
          <button type="button" className="pg2-btn" onClick={() => void share()}>
            {copied ? 'Link copied ✓' : 'Share link'}
          </button>
        </header>

        <div className="pg2-grid">
          {/* ---------- left: the editor and the output ---------- */}
          <div className="pg2-left">
            <section className="pg2-card pg2-editor" aria-label="Your code">
              <header className="pg2-card__head">
                <span className="pg2-file">{fileName}</span>
                {origin && (
                  <button type="button" className="pg2-link" onClick={() => editCode(origin.code)} disabled={code === origin.code}>
                    Reset to the notes&apos; code
                  </button>
                )}
                <span className="pg2-gap" />
                <button
                  type="button"
                  className="pg2-link"
                  onClick={() => {
                    clearDraft(draft);
                    editCode(original);
                  }}
                  disabled={code === original}
                >
                  Clear
                </button>
                <button type="button" className="pg2-link" onClick={() => editCode(formatCode(code))}>
                  Format
                </button>
              </header>
              <div className="pg2-editor__body">
                <CodeEditor value={code} onChange={editCode} activeLine={typeof codeLine === 'number' ? codeLine : null} label="Code editor" onSelection={setSelection} />
                {selection && (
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
                <LanguageHint code={code} lang={lang} onSwitch={pickLang} />
                {parsed.error && unsupportedNow && <EstimateBox message={unsupportedText(unsupportedNow)} estimate={estimateFromReading(code)} />}
                {readsInput(code) && <InputBox value={stdin} onChange={setStdin} />}
              </div>
              <footer className="pg2-run">
                {parsed.functions.length > 0 && (
                  <label className="pg2-fn">
                    <span className="sr-only">Run</span>
                    <select aria-label="Run" value={entry ?? ''} onChange={(e) => setEntryChoice(e.target.value)}>
                      {parsed.functions.map((f) => (
                        <option key={f.name} value={f.name}>
                          {functionLabel(f)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {nParam && (
                  <div className="pg2-nchips" role="group" aria-label={`Value of ${nParam}`}>
                    <span className="pg2-muted">{nParam} =</span>
                    {N_CHIPS.map((c) => (
                      <button key={c.value} type="button" className={`pg2-nchip${argValues[nParam] === c.value ? ' is-on' : ''}`} aria-pressed={argValues[nParam] === c.value} onClick={() => setArgs((a) => ({ ...a, [nParam]: c.value }))}>
                        {c.label}
                      </button>
                    ))}
                    <input
                      className="pg2-ncustom"
                      type="text"
                      inputMode="numeric"
                      value={argValues[nParam] ?? ''}
                      onChange={(e) => setArgs((a) => ({ ...a, [nParam]: e.target.value }))}
                      aria-label={`Value of ${nParam}`}
                    />
                  </div>
                )}
                {otherParams.map((p) =>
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
                <span className="pg2-gap" />
                <button type="button" className="pg2-runbtn" onClick={() => void start()} disabled={running === 'run'} aria-label="▶ Run">
                  {running === 'run' ? 'Running…' : '▶ Run'}
                </button>
              </footer>
            </section>

            <section className="pg2-out" aria-label="Output">
              <div className="pg2-out__tabs" role="tablist" aria-label="Output">
                {(
                  [
                    ['output', 'Output'],
                    ['errors', `Errors (${errorCount})`],
                    ['warnings', `Warnings (${warnings.length})`],
                  ] as [OutTab, string][]
                ).map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={outTab === id} className={`pg2-out__tab${outTab === id ? ' is-on' : ''}`} onClick={() => setOutTab(id)}>
                    {label}
                  </button>
                ))}
                <span className="pg2-gap" />
                {runResult && runResult.ok && runTime !== null && <span className="pg2-out__ok">✓ ran in {runTime.toFixed(3)} s</span>}
              </div>
              <div className="pg2-out__body">
                {outTab === 'output' && <OutputTab result={runResult} failure={runFailure} />}
                {outTab === 'errors' &&
                  (currentError ? (
                    <div>
                      <p className="pg-error" role="alert">
                        {parsed.error ?? runResult?.error?.message ?? runFailure}
                        {runResult?.error?.compiler && <span className="pg-error__compiler"> ({runResult.error.compiler})</span>}
                      </p>
                      <button
                        type="button"
                        className="pg2-link is-light"
                        onClick={() => openAsk({ attachment: { code, error: currentError.slice(0, ASK_LIMITS.errorChars) }, question: 'Why do I get this error, and what is the smallest fix?', send: true })}
                      >
                        Ask {ASSISTANT_NAME} about this error
                      </button>
                    </div>
                  ) : (
                    <p className="pg-empty">No errors.</p>
                  ))}
                {outTab === 'warnings' &&
                  (warnings.length ? (
                    <ul className="pg-warnings">
                      {warnings.map((w) => (
                        <li key={w}>⚠ {w}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="pg-empty">No warnings.</p>
                  ))}
              </div>
            </section>
          </div>

          {/* ---------- middle: the scene ---------- */}
          <section className="pg2-mid v25-cardwrap" aria-label="Scene">
            <PlaygroundScene code={ranWith?.code ?? code} lang={lang} entry={ranWith?.entry ?? entry} args={ranWith?.args ?? argValues} stdin={ranWith?.stdin ?? stdin} run={ranWith ? runResult : null} runId={runId} />
          </section>

          {/* ---------- right: Variables and Complexity ---------- */}
          <div className="pg2-right">
            <VarsCard empty="Run the code: its variables show here, beat by beat." />
            <PgComplexity
              analysis={analysis && analysis.code === code ? analysis.result : null}
              source={code}
              failure={analysisFailure}
              measuring={running === 'analyze'}
              measure={measure && measure.code === code ? measure : null}
              onExplain={() => openAsk({ attachment: { code }, question: 'Explain my code: what does it do, step by step, and how fast does it grow?', send: true })}
              explainHref={explainHref}
              details={analysis && analysis.code === code ? <AnalysisView a={analysis.result} targets={origin?.targets ?? null} code={code} /> : null}
              onReport={ranWith ? () => setReporting(true) : undefined}
            />
            {reporting && ranWith && (
              <Suspense fallback={null}>
                <ReportDialog input={{ code: ranWith.code, lang, entry: ranWith.entry, args: ranWith.args, stdin: ranWith.stdin }} onClose={() => setReporting(false)} />
              </Suspense>
            )}
          </div>
        </div>
      </div>
    </CodeHighlightContext.Provider>
  );
}

/** How many values an array input should have: the value of a parameter named N (else 10). */
/** The time in ms, for "ran in 0.03 s" (only read in the Run handler). */
function clock(): number {
  return performance.now();
}

/** n random values from 1 to 99, as an array parameter's text ("[5, 2, 8]"). */
/** Each parameter's text: what the reader typed, else its default (an array, a vector, a number). */
function paramDefaults(fn: FunctionInfo | null, args: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    (fn?.params ?? []).map((p) => [p.name, args[p.name] ?? (p.stl ? defaultParamText(p.stl) : p.dims ? (p.dims === 2 ? '[[1, 2], [3, 4]]' : DEFAULT_ARRAY) : String(defaultArg(p.name)))]),
  );
}

function randomValues(n: number): string {
  return `[${Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 99)).join(', ')}]`;
}

function arrayLength(fn: FunctionInfo | null, values: Record<string, string>): { n: number; nName: string | null } {
  const nName = fn?.params.find((q) => !q.dims && (q.name === 'N' || q.name === 'n'))?.name ?? null;
  const n = nName ? Number(values[nName]) : 10;
  return { n: Number.isFinite(n) ? n : 10, nName };
}
