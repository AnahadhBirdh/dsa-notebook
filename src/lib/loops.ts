// The loop simulator behind `loop-run` (Class 3): it RUNS the loops of a small piece of code with a
// sample N (and M), so every count is real (docs/LESSON_FORMAT.md, "loop-run").
//
//   for (int i = start; i cond bound; update) { body }
//
// - start / bound: a number, "N", "M", or an enclosing loop's variable ("i").
// - update: ++, *2, /2 (integer division, as in C++).
// - body: an inner loop run inside every iteration; with `declaredOutside` its variable is created
//   once, before the outer loop, and NOT reset each time (like `int l = 1;` above the for).
//
// Frames (what the diagram shows, one at a time):
//   single loops  start, one frame per iteration, a "condition false" stop frame; a loop that
//                 runs more than `compress` times keeps its first 3 and last 2 iterations, with one
//                 "… k more …" gap frame between.
//   nested loops  start, one frame per OUTER iteration (the whole inner loop at once), summary.
//   several top-level loops run one after another.
// Infinite loops: an update that leaves the variable unchanged while the condition is still true
// (i = 0; i = i * 2) is detected at once; we show 3 more identical iterations, then stop with
// "∞ infinite loop" (the real program would never stop).

import type { Loop, LoopCond, LoopRunDiagram, LoopUpdate } from '../types/lesson';

export const DEFAULT_COMPRESS = 12;
/** A loop (with the sample N) may run at most this many times (unless infinite). */
export const MAX_ITERATIONS = 1000;
/** Identical frames shown after an infinite loop is detected, before the ∞ stamp. */
export const INFINITE_REPEATS = 3;

export type LoopFrameKind = 'start' | 'iteration' | 'gap' | 'stop' | 'infinite' | 'outer' | 'summary';

export interface LoopFrame {
  kind: LoopFrameKind;
  /** Which top-level loop (0-based). */
  loop: number;
  /** For start / next-loop frames after the first loop: iterations of the loop that just ended. */
  previousLoopCount: number | null;
  /** The variable this frame is about (outer variable for nested loops). */
  var: string;
  /** iteration / stop / infinite: the value tested, the bound's value, and the result. */
  value: number | null;
  boundValue: number | null;
  /** iteration: the value after the update. */
  next: number | null;
  /** Iteration number (1-based) for iteration frames; total count on stop frames. */
  k: number;
  /** gap: how many iterations are not shown. */
  skipped: number;
  /** Values of every variable after this frame (null = does not exist yet / any more). */
  vars: Record<string, number | null>;
  /** Iterations so far, per top-level loop (and inner totals, key "<loop>:inner"). */
  counts: Record<string, number>;
  /** The values each variable has taken so far in the current loop (for the value track). */
  track: Record<string, number[]>;
  /** Nested: rows of the "i | …" table so far: outer value, inner values, count. */
  rows: NestedRow[];
  /** Nested: the inner variable at the start of this outer iteration (declaredOutside). */
  innerStart: number | null;
}

export interface NestedRow {
  outer: number;
  inner: number[];
  count: number;
  /** declaredOutside and already past its bound: "never reset". */
  stale: boolean;
  /** The inner variable's value when this round began. */
  start: number;
}

export interface LoopRunResult {
  frames: LoopFrame[];
  /** Iterations of each top-level loop. */
  counts: number[];
  /** Nested: inner iterations in total, per top-level loop (0 when not nested). */
  innerTotals: number[];
  infinite: boolean;
  /** More than MAX_ITERATIONS without being detected as infinite. */
  tooLong: boolean;
}

export function compare(a: number, cond: LoopCond, b: number): boolean {
  switch (cond) {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
  }
}

export function applyUpdate(v: number, update: LoopUpdate): number {
  switch (update) {
    case '++':
      return v + 1;
    case '*2':
      return v * 2;
    case '/2':
      return Math.trunc(v / 2); // integer division, as in C++
  }
}

export function updateText(loop: Pick<Loop, 'var' | 'update'>): string {
  return loop.update === '++' ? `${loop.var}++` : loop.update === '*2' ? `${loop.var} = ${loop.var} * 2` : `${loop.var} = ${loop.var} / 2`;
}

/** Simulates the diagram's loops with its sample N / M and returns every frame. */
export function simulateLoops(d: Pick<LoopRunDiagram, 'n' | 'm' | 'loops' | 'compress'>): LoopRunResult {
  const compress = d.compress ?? DEFAULT_COMPRESS;
  const env: Record<string, number | null> = { N: d.n, ...(d.m !== undefined ? { M: d.m } : {}) };
  const resolve = (x: number | string): number => {
    if (typeof x === 'number') return x;
    const v = env[x];
    if (v === undefined || v === null) throw new Error(`unknown name "${x}" in loop-run`);
    return v;
  };
  const frames: LoopFrame[] = [];
  const counts: number[] = [];
  const innerTotals: number[] = [];
  const countMap: Record<string, number> = {};
  let infinite = false;
  let tooLong = false;

  // The variables of every loop (they show "—" until they exist).
  const allVars = (loops: Loop[]): string[] => loops.flatMap((l) => [l.var, ...(l.body ? allVars([l.body]) : [])]);
  for (const name of allVars(d.loops)) env[name] ??= null;

  const snapshot = (): Pick<LoopFrame, 'vars' | 'counts'> => ({
    vars: Object.fromEntries(Object.entries(env).filter(([k]) => k !== 'N' && k !== 'M')),
    counts: { ...countMap },
  });

  d.loops.forEach((loop, li) => {
    const base = { loop: li, var: loop.var, skipped: 0, innerStart: null, rows: [] as NestedRow[] };
    const previousLoopCount = li > 0 ? (counts[li - 1] ?? 0) : null;
    if (loop.body?.declaredOutside) env[loop.body.var] = resolve(loop.body.start);
    env[loop.var] = resolve(loop.start);
    countMap[li] = 0;
    const track: number[] = [env[loop.var] as number];
    frames.push({ ...base, kind: 'start', previousLoopCount, value: env[loop.var] as number, boundValue: null, next: null, k: 0, ...snapshot(), track: { [loop.var]: [...track] } });

    if (loop.body) {
      // ----- nested: one frame per outer iteration -----
      const inner = loop.body;
      const rows: NestedRow[] = [];
      let innerTotal = 0;
      let k = 0;
      const outerFrames: LoopFrame[] = [];
      while (compare(env[loop.var] as number, loop.cond, resolve(loop.bound))) {
        k++;
        const o = env[loop.var] as number;
        if (!inner.declaredOutside) env[inner.var] = resolve(inner.start);
        const innerStart = env[inner.var] as number;
        const values: number[] = [];
        while (compare(env[inner.var] as number, inner.cond, resolve(inner.bound))) {
          values.push(env[inner.var] as number);
          const nxt = applyUpdate(env[inner.var] as number, inner.update);
          if (nxt === env[inner.var] || values.length > MAX_ITERATIONS) {
            infinite = nxt === env[inner.var];
            tooLong = !infinite;
            break;
          }
          env[inner.var] = nxt;
        }
        innerTotal += values.length;
        countMap[li] = k;
        countMap[`${li}:inner`] = innerTotal;
        rows.push({ outer: o, inner: values, count: values.length, stale: inner.declaredOutside === true && values.length === 0, start: innerStart });
        const next = applyUpdate(o, loop.update);
        outerFrames.push({
          ...base, kind: 'outer', previousLoopCount: null, value: o, boundValue: resolve(loop.bound), next, k,
          ...snapshot(), track: { [loop.var]: [...track], [inner.var]: values }, rows: [...rows], innerStart,
        });
        if (infinite || tooLong) break;
        if (next === o) {
          infinite = true;
          break;
        }
        env[loop.var] = next;
        track.push(next);
        if (k > MAX_ITERATIONS) {
          tooLong = true;
          break;
        }
        if (!inner.declaredOutside) env[inner.var] = null; // the inner variable lives inside the loop
      }
      frames.push(...compressFrames(outerFrames, compress, loop.var));
      counts.push(k);
      innerTotals.push(innerTotal);
      const last = frames[frames.length - 1] as LoopFrame;
      frames.push({ ...last, kind: 'summary', value: null, boundValue: null, next: null });
      return;
    }

    // ----- single loop: one frame per iteration -----
    const iterFrames: LoopFrame[] = [];
    let k = 0;
    while (compare(env[loop.var] as number, loop.cond, resolve(loop.bound))) {
      k++;
      const v = env[loop.var] as number;
      const next = applyUpdate(v, loop.update);
      countMap[li] = k;
      env[loop.var] = next;
      track.push(next);
      iterFrames.push({ ...base, kind: 'iteration', previousLoopCount: null, value: v, boundValue: resolve(loop.bound), next, k, ...snapshot(), track: { [loop.var]: [...track] } });
      if (next === v) {
        // Unchanged and the condition is still true: it can never stop.
        infinite = true;
        for (let r = 1; r <= INFINITE_REPEATS; r++) {
          countMap[li] = k + r;
          iterFrames.push({ ...base, kind: 'iteration', previousLoopCount: null, value: v, boundValue: resolve(loop.bound), next, k: k + r, ...snapshot(), track: { [loop.var]: [...track] } });
        }
        iterFrames.push({ ...base, kind: 'infinite', previousLoopCount: null, value: v, boundValue: resolve(loop.bound), next, k: k + INFINITE_REPEATS, ...snapshot(), track: { [loop.var]: [...track] } });
        break;
      }
      if (k > MAX_ITERATIONS) {
        tooLong = true;
        break;
      }
    }
    frames.push(...(infinite ? iterFrames : compressFrames(iterFrames, compress, loop.var)));
    counts.push(k);
    innerTotals.push(0);
    if (!infinite) {
      frames.push({
        ...base, kind: 'stop', previousLoopCount: null, value: env[loop.var] as number, boundValue: resolve(loop.bound), next: null, k,
        ...snapshot(), track: { [loop.var]: [...track] },
      });
    }
  });

  return { frames, counts, innerTotals, infinite, tooLong };
}

/** Keeps the first 3 and last 2 frames of a long run, with one gap frame between. */
function compressFrames(frames: LoopFrame[], compress: number, name: string): LoopFrame[] {
  if (frames.length <= compress) return frames;
  const head = frames.slice(0, 3);
  const tail = frames.slice(-2);
  const skipped = frames.length - 5;
  const before = head[head.length - 1] as LoopFrame;
  const gap: LoopFrame = { ...(frames[frames.length - 3] as LoopFrame), kind: 'gap', skipped, var: name, k: before.k + skipped };
  return [...head, gap, ...tail];
}
