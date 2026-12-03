// "Explain my code": the animation's frames and chapters (docs/EXPLAIN_MY_CODE.md "The animation").
// Frames are the interpreter's trace events with the playground's narration, the Variables panel
// rows and the code line of the SAME event (the sync rule). Long loops compress like `loop-run`:
// the first 3 rounds, a "… k more rounds …" frame, the last 2. Run-time problems end the animation
// with a stamp frame. Every frame has narration.

import type { TraceEvent } from '../../playground/interpreter';
import { narrateEvent, traceRows } from '../../playground/narrate';
import type { VariableRow } from '../variables';
import type { CodePart } from './codeMap';
import type { Picture } from './picture';

export type Stamp = 'infinite' | 'error' | 'overflow' | 'recursion' | 'cut';

export interface ExplainFrame {
  kind: 'event' | 'gap' | 'stop' | 'empty';
  say: string;
  line: number | null;
  rows: VariableRow[] | null;
  output: string;
  /** Index into `chapters`. */
  chapter: number;
  /** The trace event this frame shows (a gap: the last event it skips; -1: none). */
  event: number;
  stamp: Stamp | null;
}

export interface Chapter {
  title: string;
  /** The top-level code-map part (null: the recursion chapters). */
  partId: string | null;
  picture: Picture;
  /** Its first frame. */
  first: number;
}

export interface ExplainPlan {
  frames: ExplainFrame[];
  chapters: Chapter[];
  /** For each code-map part (any level): the first frame that runs one of its lines. */
  partFrame: Record<string, number>;
}

export interface RunForFrames {
  error: { kind: string; message: string; line: number } | null;
  warnings: readonly string[];
  trace: TraceEvent[] | null;
  traceCut: boolean;
  output: string;
}

/** Rounds kept at the start and end of a long loop. */
export const KEEP_ROUNDS_START = 3;
export const KEEP_ROUNDS_END = 2;
export const CUT_NOTE = 'The animation shows the first 2,000 steps. Counts and complexity cover the whole run.';

const withCommas = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** The trace's call-stack labels: for each event, the open calls (entry first). */
export function stackLabels(events: readonly TraceEvent[], entryCall: string): string[][] {
  const labels: string[] = [entryCall];
  const out: string[][] = [];
  for (const e of events) {
    labels.length = Math.max(1, e.depth);
    out.push([...labels]);
    if (e.detail.kind === 'call') labels[e.depth] = e.detail.call;
  }
  return out;
}

/** Narration for one event; recursion gets the call-stack wording. */
function say(events: readonly TraceEvent[], k: number, stacks: string[][] | null, roundOf: Map<number, number>): string {
  const e = events[k] as TraceEvent;
  const d = e.detail;
  if (stacks) {
    const open = stacks[k] ?? [];
    if (d.kind === 'call') return `Line ${e.line}: call \`${d.call}\`. Waiting for its answer.`;
    if (d.kind === 'return') {
      const me = open.at(-1) ?? d.fn;
      const back = open.at(-2);
      if (d.value === null) return back ? `Line ${e.line}: \`${me}\` is done. Back in \`${back}\`.` : `Line ${e.line}: \`${me}\` is done.`;
      return back ? `Line ${e.line}: \`${me}\` returns **${d.value}**. Back in \`${back}\`, which was waiting for this answer.` : `Line ${e.line}: \`${me}\` returns **${d.value}**: the final answer.`;
    }
  }
  const round = roundOf.get(k);
  const base = narrateEvent(e);
  return round !== undefined ? `${base} (round ${round})` : base;
}

function chapterOfLine(parts: readonly CodePart[], line: number): number {
  return parts.findIndex((p) => line >= p.from && line <= p.to);
}

export function buildFrames(run: RunForFrames, parts: readonly CodePart[], pictures: readonly Picture[], opts: { recursive: boolean; entryCall: string; entry?: string }): ExplainPlan {
  const events = run.trace ?? [];
  const stacks = opts.recursive ? stackLabels(events, opts.entryCall) : null;

  // ----- chapter of every event -----
  type Key = { title: string; partId: string | null; picture: Picture };
  const chapterKeys: Key[] = [];
  const eventChapter: number[] = [];
  if (opts.recursive) {
    const firstReturn = events.findIndex((e) => e.detail.kind === 'return');
    // the function's picture (call stack; a binary search on a range: the range on the array)
    const picture = pictures[0] ?? 'call-stack';
    chapterKeys.push({ title: 'Calling itself', partId: parts[0]?.id ?? null, picture });
    if (firstReturn >= 0) chapterKeys.push({ title: 'Answers coming back', partId: parts[0]?.id ?? null, picture });
    events.forEach((_, k) => eventChapter.push(firstReturn >= 0 && k >= firstReturn ? 1 : 0));
  } else {
    const index = new Map<number, number>();
    let current = -1;
    events.forEach((e) => {
      // whole programs: every function's parts are chapters, so an event in a called function goes to
      // that function's chapter; otherwise (a helper not on the map) it stays in the caller's
      const part = chapterOfLine(parts, e.line);
      if (part >= 0 && part !== current) current = part;
      if (current < 0) current = 0;
      if (!index.has(current)) {
        index.set(current, chapterKeys.length);
        const p = parts[current];
        chapterKeys.push({ title: p?.title ?? 'Run', partId: p?.id ?? null, picture: pictures[current] ?? 'step-list' });
      }
      eventChapter.push(index.get(current) as number);
    });
  }

  // ----- rounds of each top-level loop (for compression and "(round n)") -----
  const roundOf = new Map<number, number>();
  const keep = new Array<boolean>(events.length).fill(true);
  const gaps = new Map<number, { skipped: number; last: number }>(); // first kept event after a gap → the gap
  if (!opts.recursive) {
    // how many times each function runs (its loop's rounds can be cut only when it runs once)
    const calls = new Map<string, number>();
    for (const e of events) if (e.detail.kind === 'call') calls.set(e.detail.call.split('(')[0] as string, (calls.get(e.detail.call.split('(')[0] as string) ?? 0) + 1);
    for (const part of parts) {
      if (part.kind !== 'loop') continue;
      const fn = part.fn ?? opts.entry ?? '';
      const runs = (calls.get(fn) ?? 0) + (fn === (opts.entry ?? fn) ? 1 : 0);
      if (runs > 1) continue;
      const starts: number[] = [];
      let exit = -1;
      events.forEach((e, k) => {
        if (e.line !== part.from || e.detail.kind !== 'condition' || e.detail.context !== 'loop') return;
        if (e.detail.result) {
          starts.push(k);
          roundOf.set(k, starts.length);
        } else exit = k;
      });
      const total = starts.length;
      if (total <= KEEP_ROUNDS_START + KEEP_ROUNDS_END + 1) continue;
      const endOf = (r: number) => (r + 1 < total ? (starts[r + 1] as number) : exit >= 0 ? exit : events.length) - 1;
      const dropFrom = starts[KEEP_ROUNDS_START] as number;
      const dropTo = endOf(total - KEEP_ROUNDS_END - 1);
      for (let k = dropFrom; k <= dropTo; k++) keep[k] = false;
      gaps.set(dropTo + 1, { skipped: total - KEEP_ROUNDS_START - KEEP_ROUNDS_END, last: dropTo });
    }
  }

  // ----- frames -----
  const frames: ExplainFrame[] = [];
  const eventFrame = (k: number): ExplainFrame => {
    const e = events[k] as TraceEvent;
    return { kind: 'event', say: say(events, k, stacks, roundOf), line: e.line, rows: traceRows(e, k > 0 ? (events[k - 1] ?? null) : null), output: e.output, chapter: eventChapter[k] ?? 0, event: k, stamp: null };
  };
  events.forEach((_, k) => {
    const gap = gaps.get(k);
    if (gap) {
      const last = events[gap.last] as TraceEvent;
      const v = last.vars.filter((x) => !x.array).map((x) => `${x.name} = ${x.value}`).join(', ');
      frames.push({
        kind: 'gap',
        say: `… ${withCommas(gap.skipped)} more round${gap.skipped === 1 ? '' : 's'} like these …${v ? ` Now ${v}.` : ''}`,
        line: null,
        rows: traceRows(last, gap.last > 0 ? (events[gap.last - 1] ?? null) : null),
        output: last.output,
        chapter: eventChapter[gap.last] ?? 0,
        event: gap.last,
        stamp: null,
      });
    }
    if (keep[k]) frames.push(eventFrame(k));
  });
  // ----- the end: problems as a stamp frame -----
  const lastFrame = frames.at(-1);
  const lastChapter = lastFrame?.chapter ?? 0;
  const stop = (stamp: Stamp, text: string, line: number | null) =>
    frames.push({ kind: 'stop', say: text, line, rows: lastFrame?.rows ?? null, output: lastFrame?.output ?? run.output, chapter: lastChapter, event: lastFrame?.event ?? -1, stamp });
  const err = run.error;
  if (err?.kind === 'runaway') {
    const rounds = /Stopped after ([\d,]+)/.exec(err.message)?.[1];
    stop('infinite', `The condition never becomes false, so the loop would go on forever. The interpreter stopped it${rounds ? ` after ${rounds} rounds` : ''} (line ${err.line}): **infinite loop**.`, err.line || null);
  } else if (err?.kind === 'recursion') {
    stop('recursion', `${err.message} The calls never reach a base case: **recursion too deep**.`, err.line || null);
  } else if (err) {
    const outOfRange = /out of range/.test(err.message);
    stop('error', `${outOfRange ? 'Out of range: ' : 'The run stopped: '}${err.message}`, err.line || null);
  } else if (run.traceCut) {
    stop('cut', CUT_NOTE, null);
  }
  const overflow = run.warnings.find((w) => /\bint overflow\b/.test(w));
  if (overflow && !err) {
    const line = Number(/^Line (\d+)/.exec(overflow)?.[1] ?? 0) || null;
    stop('overflow', `Careful: ${overflow.replace(/^Line \d+: /, `Line ${line ?? '?'}: `)} The printed / returned value is wrong because of it.`, line);
  }
  if (frames.length === 0) {
    frames.push({ kind: 'empty', say: 'This code runs without doing any steps we can show.', line: null, rows: null, output: run.output, chapter: 0, event: -1, stamp: null });
    if (chapterKeys.length === 0) chapterKeys.push({ title: 'Run', partId: null, picture: 'step-list' });
  }

  // ----- chapters' first frames; parts' first frames -----
  const chapters: Chapter[] = chapterKeys.map((c, k) => ({ ...c, first: Math.max(0, frames.findIndex((f) => f.chapter === k)) }));
  const partFrame: Record<string, number> = {};
  const visit = (p: CodePart) => {
    const k = frames.findIndex((f) => f.line !== null && f.line >= p.from && f.line <= p.to);
    if (k >= 0) partFrame[p.id] = k;
    p.children.forEach(visit);
  };
  parts.forEach(visit);
  return { frames, chapters, partFrame };
}
