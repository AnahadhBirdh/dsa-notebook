// `code-run` (docs/LESSON_FORMAT.md): frames built from a REAL run of the step's code by the
// playground interpreter, so every number on screen is what the code does.
//
//   view "trace"       one frame per trace event (line, Variables, generated narration), like the
//                      playground's Step through; long runs keep the first 24 and last 12 events
//   view "iterations"  one frame per outer-loop iteration: the notes' "i | inner values | count"
//                      table fills row by row, with Outer / Inner / Total counters
//   infinite           a few rounds, then the ∞ frame; the interpreter's runaway stop must agree
//   notes code fails   (not valid C++ as written) → an error frame that explains it, then the run of
//                      `runAs` (the "Runnable version", Extra)
// Pure: the diagram gets the runs from the Web Worker; the tests run the interpreter directly.

import type { LoopStat, TraceEvent } from '../playground/interpreter';
import { narrateEvent, traceRows } from '../playground/narrate';
import { narrateArrayEvent } from '../playground/narrateArrays';
import type { CodeRunDiagram } from '../types/lesson';
import type { VariableRow } from './variables';

export interface RunLike {
  error: { kind: string; message: string; line: number; compiler?: string | null } | null;
  /** "main()", "fact(4)": the first call (the bottom box of the call stack). */
  entryCall?: string | null;
  /** Interpreter warnings ("`2^N` is XOR in C++, not a power …"). */
  warnings?: string[];
  trace: TraceEvent[] | null;
  loops: LoopStat[];
  output: string;
}

export interface TableRow {
  outer: string;
  values: string[];
  count: number;
  /** Up to 64 values, and the value that ended the run (the nested-rows scene). */
  allValues?: string[];
  end?: string;
}

export interface CodeRunTable {
  outerVar: string;
  innerVar: string;
  rows: TableRow[];
  outer: number;
  inner: number;
  total: number;
  /** The run's own loop lines (1-based), so the scene lights up these two loops and not the first
   * two loops written in the file. */
  lines?: { outer: number; inner: number };
  /** The outer loop started more than once (a function called twice): the rows are its first start. */
  starts?: number;
}

export interface CodeRunFrame {
  kind: 'error' | 'event' | 'gap' | 'infinite' | 'row' | 'loops' | 'empty';
  say: string;
  /** Line (1-based) in the code that ran. */
  line: number | null;
  rows: VariableRow[] | null;
  output: string;
  table: CodeRunTable | null;
  /** callStack "boxes": the open calls, oldest first (main at the bottom), each with its own variables. */
  stack?: CallBox[] | null;
  /** `line` is a line of the notes' code even when the runnable copy runs (the notes' own error). */
  notesLine?: boolean;
  /** This frame printed something (the bubble points at the output). */
  printed?: boolean;
}

/** One call's box, as the notes draw it: the function's name on top, its own variables inside. */
export interface CallBox {
  fn: string;
  vars: { name: string; value: string }[];
}

/**
 * The call-stack boxes at every trace event (docs/LESSON_FORMAT.md `callStack: "boxes"`): a box
 * appears on the call event (with the copied values, rule 4) and is gone on its return event. Two
 * functions' variables with the same name stay in their own boxes.
 */
export function callBoxes(events: readonly TraceEvent[], entryCall: string): CallBox[][] {
  const stack: CallBox[] = [{ fn: entryCall.replace(/\(.*$/, ''), vars: [] }];
  const out: CallBox[][] = [];
  for (const e of events) {
    // calls that returned are gone
    if (stack.length > Math.max(1, e.depth)) stack.length = Math.max(1, e.depth);
    const top = stack[stack.length - 1] as CallBox;
    top.vars = e.vars.filter((v) => !v.array && !v.container).map((v) => ({ name: v.name, value: v.value }));
    const d = e.detail;
    if (d.kind === 'call') stack.push({ fn: d.fn ?? d.call.replace(/\(.*$/, ''), vars: (d.copies ?? []).map((c) => ({ name: c.param, value: c.value })) });
    const shown = d.kind === 'return' && e.depth > 1 ? stack.slice(0, -1) : stack;
    out.push(shown.map((b) => ({ fn: b.fn, vars: [...b.vars] })));
  }
  return out;
}

export interface CodeRunPlan {
  /** Which code the frames come from. */
  source: 'notes' | 'runAs';
  /** Why the notes' code can't run as written (shown inline, like the playground). */
  notesError: string | null;
  frames: CodeRunFrame[];
  /** The diagram says `infinite` and the interpreter stopped a runaway loop (or neither). */
  infiniteAgrees: boolean;
}

/** Lesson diagrams stop a runaway loop sooner than the playground (the outcome is the same). */
export const DIAGRAM_RUNAWAY = 200_000;
export const KEEP_FIRST = 24;
export const KEEP_LAST = 12;
const INFINITE_SHOWN = 15;

const isCodeError = (run: RunLike) => run.error !== null && run.error.kind !== 'runaway';
const xorWarning = (run: RunLike) => run.warnings?.find((w) => w.includes('is XOR')) ?? null;

/**
 * The notes' code can't be used as written: it stops with an error, or (with a runnable version
 * given) it writes `^` meaning a power, which C++ reads as XOR (`2^N`).
 */
export function needsRunAs(d: CodeRunDiagram, notesRun: RunLike): boolean {
  return d.runAs !== undefined && (isCodeError(notesRun) || xorWarning(notesRun) !== null);
}

/** Why the notes' code doesn't run as meant (shown like the playground shows it). */
function notesProblem(run: RunLike): string | null {
  if (isCodeError(run)) return run.error?.message ?? null;
  return xorWarning(run);
}

function traceFrames(run: RunLike, infinite: boolean, boxes = false): CodeRunFrame[] {
  const events = run.trace ?? [];
  const stacks = boxes ? callBoxes(events, run.entryCall ?? 'main()') : null;
  const frame = (e: TraceEvent, k: number): CodeRunFrame => ({
    kind: 'event',
    say: narrateArrayEvent(events, k) ?? narrateEvent(e),
    line: e.line,
    rows: traceRows(e, k > 0 ? (events[k - 1] ?? null) : null),
    output: e.output,
    table: null,
    ...(stacks ? { stack: stacks[k] ?? null } : {}),
    ...(e.detail.kind === 'print' ? { printed: true } : {}),
  });
  const runaway = run.error?.kind === 'runaway';
  if (runaway || infinite) {
    const shown = events.slice(0, INFINITE_SHOWN).map(frame);
    const last = shown.at(-1);
    return [
      ...shown,
      {
        kind: 'infinite',
        say: runaway
          ? `The same values come back every round, so the condition never becomes false. The interpreter stopped it after ${(/Stopped after ([\d,]+)/.exec(run.error?.message ?? '')?.[1]) ?? 'many'} rounds (line ${run.error?.line}): **infinite loop**.`
          : 'This loop was expected never to end, but it finished: please report this.',
        line: run.error?.line ?? last?.line ?? null,
        rows: last?.rows ?? null,
        output: last?.output ?? '',
        table: null,
      },
    ];
  }
  if (events.length === 0) return [{ kind: 'empty', say: 'This code runs without doing any steps we can show.', line: null, rows: null, output: run.output, table: null }];
  const all = events.map(frame);
  if (all.length <= KEEP_FIRST + KEEP_LAST + 4) return all;
  const skipped = all.length - KEEP_FIRST - KEEP_LAST;
  const before = all[KEEP_FIRST - 1] as CodeRunFrame;
  return [
    ...all.slice(0, KEEP_FIRST),
    { ...before, kind: 'gap', say: `… the same pattern goes on for ${skipped} more steps …`, line: null },
    ...all.slice(-KEEP_LAST),
  ];
}

function iterationFrames(run: RunLike): CodeRunFrame[] {
  const outer = run.loops.find((l) => l.parentLine === null && run.loops.some((c) => c.parentLine === l.line));
  const inner = outer ? run.loops.find((c) => c.parentLine === outer.line) : undefined;
  if (!outer || !inner) {
    // no nested loop: one frame with each loop's count
    return [
      {
        kind: 'loops',
        say: run.loops.map((l) => `The loop on line ${l.line} runs **${l.total}** times.`).join(' ') || 'This code has no loops.',
        line: null,
        rows: null,
        output: run.output,
        table: null,
      },
    ];
  }
  const outerVar = inner.outerVar ?? 'i';
  const innerVar = inner.ownVar ?? 'j';
  const frames: CodeRunFrame[] = [];
  let innerSum = 0;
  // The two loops can start more than once (they are in a function called twice, like printing a
  // board for each answer). Rows of different starts are not one loop: draw the first start only.
  // (Only when the kept runs hold the whole first start; else every kept run, as before.)
  const firstOnly = (outer.starts ?? 1) > 1 && inner.runs.some((r) => (r.start ?? 1) > 1);
  const starts = firstOnly ? (outer.starts as number) : 1;
  const runs = firstOnly ? inner.runs.filter((r) => (r.start ?? 1) === 1) : inner.runs;
  const lines = { outer: outer.line, inner: inner.line };
  runs.forEach((r, k) => {
    innerSum += r.count;
    const values = r.values.join(', ');
    const more = r.count > r.values.length ? ', …' : '';
    const say =
      r.count === 0
        ? `${outerVar} = **${r.outer}**: the inner loop does not run (**0** times).`
        : `${outerVar} = **${r.outer}**: the inner loop runs **${r.count}** times (${innerVar} = ${values}${more}).`;
    frames.push({
      kind: 'row',
      say,
      line: inner.line,
      rows: null,
      output: '',
      table: { outerVar, innerVar, rows: runs.slice(0, k + 1), outer: k + 1, inner: innerSum, total: k + 1 + innerSum, lines, ...(starts > 1 ? { starts } : {}) },
    });
  });
  if (starts === 1 && inner.runCount > inner.runs.length && frames.length > 0) {
    const last = frames.at(-1) as CodeRunFrame;
    frames.push({ ...last, say: `… and ${inner.runCount - inner.runs.length} more rounds of ${outerVar} …` });
  }
  const lastFrame = frames.at(-1);
  if (lastFrame?.table && starts > 1) {
    // the counts of this first start; the whole run's counts are said, not drawn
    const first = { outer: runs.length, inner: runs.reduce((a, r) => a + r.count, 0) };
    lastFrame.table = { ...lastFrame.table, outer: first.outer, inner: first.inner, total: first.outer + first.inner };
    lastFrame.say = `${lastFrame.say}\nThis is the **1st of ${starts}** separate times these loops ran (for example, the function was called ${starts} times). This time: outer **${first.outer}**, inner **${first.inner}**. All ${starts} times together: outer **${outer.total}**, inner **${inner.total}**.`;
  } else if (lastFrame?.table) {
    const totals = { outer: outer.total, inner: inner.total, total: outer.total + inner.total };
    lastFrame.table = { ...lastFrame.table, outer: totals.outer, inner: totals.inner, total: totals.total };
    lastFrame.say = `${lastFrame.say}\nOuter loop: **${totals.outer}**. Inner loop: **${totals.inner}** in total. Together: **${totals.total}** iterations.`;
  }
  return frames.length ? frames : [{ kind: 'empty', say: 'The outer loop does not run at all.', line: null, rows: null, output: '', table: null }];
}

/** "The loop ran **1** time." (the first loop that is not inside another one). */
export function loopCountText(run: RunLike): string | null {
  const loop = run.loops.find((l) => l.parentLine === null);
  if (!loop) return null;
  return `The loop ran **${loop.total}** time${loop.total === 1 ? '' : 's'}.`;
}

/**
 * @param scenario  a `scenarios` tab: its `say` and the loop count are added to the last frame.
 */
/** A compile-time error (the code never starts) vs a stop while running (output before it stays). */
const isRuntimeError = (run: RunLike) => run.error !== null && (run.error.kind === 'runtime' || run.error.kind === 'recursion');

/**
 * Which run the frames come from: the runnable copy when the notes' code can't run as meant, or when
 * the step states the copy's output / an error of the notes' code (docs/LESSON_FORMAT.md, Class 6.5).
 */
export function usesRunAs(d: CodeRunDiagram, notesRun: RunLike): boolean {
  return d.runAs !== undefined && (needsRunAs(d, notesRun) || d.expectOutput !== undefined || d.expectError !== undefined);
}

export function buildCodeRun(d: CodeRunDiagram, notesRun: RunLike, runAsRun: RunLike | null, scenario: { say?: string } | null = null, notesCode: string | null = null): CodeRunPlan {
  const notesBroken = isCodeError(notesRun) || (d.runAs !== undefined && xorWarning(notesRun) !== null);
  const useRunAs = runAsRun !== null && (notesBroken || usesRunAs(d, notesRun));
  const run = useRunAs ? (runAsRun as RunLike) : notesRun;
  const traced = (r: RunLike) => ((d.view ?? 'iterations') === 'trace' || d.infinite ? traceFrames(r, d.infinite === true, d.callStack === 'boxes') : iterationFrames(r));
  const frames: CodeRunFrame[] = [];
  // a stop while running, with nothing to run instead: the run up to the stop, then the error
  if (notesBroken && !runAsRun && isRuntimeError(notesRun)) {
    frames.push(...((d.view ?? 'iterations') === 'trace' ? traced(notesRun) : []));
    const e = notesRun.error as NonNullable<RunLike['error']>;
    const last = frames.at(-1);
    frames.push({ kind: 'error', say: `${e.message}${e.compiler ? ` (${e.compiler})` : ''}`, line: e.line, rows: last?.rows ?? null, output: notesRun.output, table: null, notesLine: true, ...(last?.stack ? { stack: last.stack } : {}) });
  } else if (notesBroken) {
    const e = notesRun.error;
    const expected = d.expectError !== undefined && e !== null;
    frames.push({
      kind: 'error',
      say: expected
        ? `${e.message}${e.compiler ? ` (${e.compiler})` : ''}${useRunAs ? '\nNext: the runnable copy (Extra), with that line fixed, runs below.' : ''}`
        : useRunAs
          ? `The notes' code can't run exactly as written (${notesProblem(notesRun)}). The idea is the same: below we run the **runnable version** (Extra), which only changes that part.`
          : `The code stops with an error: ${notesRun.error?.message}`,
      line: expected ? e.line : null,
      rows: null,
      output: '',
      table: null,
      notesLine: true,
    });
  }
  // the frames of the run itself: the notes' code when it runs, else the runnable copy
  if (!notesBroken || useRunAs) {
    if (isCodeError(run) && !isRuntimeError(run)) {
      frames.push({ kind: 'error', say: `The runnable version stops with an error: ${run.error?.message}`, line: null, rows: null, output: '', table: null });
    } else if (isRuntimeError(run)) {
      frames.push(...traced(run));
      const last = frames.at(-1);
      frames.push({ kind: 'error', say: run.error?.message ?? '', line: run.error?.line ?? null, rows: last?.rows ?? null, output: run.output, table: null });
    } else {
      frames.push(...traced(run));
    }
  }
  // the runnable copy's line numbers in the narration → the notes' lines (its added #include lines
  // are not counted), so the words and the highlighted line of the notes' code agree
  if (useRunAs && notesCode !== null && d.runAs) {
    const map = mapRunAsLines(notesCode, d.runAs);
    const fix = (text: string) => text.replace(/\b(Line|line) (\d+)\b/g, (m, word: string, n: string) => {
      const to = map[Number(n) - 1];
      return to ? `${word} ${to}` : m;
    });
    for (let k = 0; k < frames.length; k++) {
      const f = frames[k] as CodeRunFrame;
      if (!f.notesLine) frames[k] = { ...f, say: fix(f.say) };
    }
  }
  const last = frames.at(-1);
  if (scenario && last && last.kind !== 'error') {
    const count = loopCountText(run);
    const extra = [scenario.say, count].filter(Boolean).join(' ');
    if (extra) frames[frames.length - 1] = { ...last, say: `${last.say}\n${extra}` };
  }
  const runaway = run.error?.kind === 'runaway';
  return { source: useRunAs ? 'runAs' : 'notes', notesError: notesBroken ? notesProblem(notesRun) : null, frames, infiniteAgrees: runaway === (d.infinite === true) };
}

/** The lines of `runAs` that differ from the notes' code (to highlight in the Runnable version). */
export function changedLines(notes: string, runAs: string): Set<number> {
  const norm = (l: string) => l.replace(/\s+/g, '');
  const original = new Set(notes.split('\n').map(norm));
  const out = new Set<number>();
  runAs.split('\n').forEach((l, k) => {
    if (norm(l) !== '' && !original.has(norm(l))) out.add(k + 1);
  });
  return out;
}

/** The diagram's sample inputs as the interpreter expects them. */
export const argStrings = (args: CodeRunDiagram['args']) =>
  Object.fromEntries(Object.entries(args ?? {}).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]));

/**
 * For each line of `runAs` (1-based), the matching line of the notes' code, or null. Lines match when
 * they are the same apart from spaces and type words (`for(i=1;…` = `for(int i=1;…`); between two
 * matches, a block of changed lines maps line by line when both sides have the same number of lines
 * (`i<pow(2,N)` ↔ `i<2^N`); an added line (`int i;`) maps to nothing.
 * So the notes' code panel can highlight the line the runnable version is running.
 */
export function mapRunAsLines(notes: string, runAs: string): (number | null)[] {
  const norm = (l: string) => l.replace(/\b(long long|long|int|bool|double)\b/g, '').replace(/\s+/g, '');
  const a = runAs.split('\n').map(norm);
  const b = notes.split('\n').map(norm);
  // longest common subsequence of the non-empty lines
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const rowNext = dp[i + 1] as number[];
      const row = dp[i] as number[];
      row[j] = a[i] !== '' && a[i] === b[j] ? (rowNext[j + 1] as number) + 1 : Math.max(rowNext[j] as number, row[j + 1] as number);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] !== '' && a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) i++;
    else j++;
  }
  const out: (number | null)[] = new Array<number | null>(a.length).fill(null);
  let pi = -1;
  let pj = -1;
  for (const [i, j] of [...pairs, [a.length, b.length] as [number, number]]) {
    // the gap between two matches: same size → line by line
    if (i - pi === j - pj) for (let k = 1; k < i - pi; k++) out[pi + k] = pj + k + 1;
    if (i < a.length) out[i] = j + 1;
    pi = i;
    pj = j;
  }
  return out;
}

