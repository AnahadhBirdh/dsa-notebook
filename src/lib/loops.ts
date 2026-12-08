// The loop simulator behind `loop-run` (Class 3): it RUNS the loops of a small piece of code with a
// sample N (and M), so every count is real (docs/LESSON_FORMAT.md, "loop-run").
//
//   for (int i = start; i cond bound; update) { body }
//
// - start / bound: a number, "N", "M", or an enclosing loop's variable ("i").
// - update: ++, --, *2, /2 (integer division, as in C++).
// - body: an inner loop run inside every iteration; with `declaredOutside` its variable is created
//   once, before the outer loop, and NOT reset each time (like `int l = 1;` above the for).
//
// Frames = CODE EVENTS, one per frame, so the highlighted line, the Variables panel and the
// narration always describe the same moment (the "Sync rule"):
//   init         the loop variable gets its start value
//   check-true   the condition is tested and holds        → the body runs next
//   body         the body runs (iteration k)
//   update       the variable changes (old → new)
//   check-false  the condition is tested and fails        → the loop stops
//   gap          (long loops) stands for the skipped iterations: first 3 and last 2 are shown
//   infinite     an update that changes nothing, after 3 repeats: the loop would never stop
//   inner        nested loops: the whole inner loop of one outer iteration as one frame (unless the
//                inner events are shown one by one: `fineInner`)
//   summary      after a nested loop: outer + inner totals
// Several top-level loops run one after another.

import type { Loop, LoopCond, LoopRunDiagram, LoopSyncLines, LoopUpdate } from '../types/lesson';
import type { CodeLine } from './codeHighlight';

export const DEFAULT_COMPRESS = 12;
/** A loop (with the sample N) may run at most this many times (unless infinite). */
export const MAX_ITERATIONS = 1000;
/** Iterations shown again after an update that changes nothing, before the ∞ stamp. */
export const INFINITE_REPEATS = 3;

export type LoopFrameKind = 'init' | 'check-true' | 'body' | 'update' | 'check-false' | 'gap' | 'infinite' | 'inner' | 'summary';

export interface LoopFrame {
  kind: LoopFrameKind;
  /** Which top-level loop (0-based). */
  loop: number;
  /** The event belongs to the top-level loop ("outer") or to its inner loop. */
  level: 'outer' | 'inner';
  /** The variable this event is about. */
  var: string;
  /** On the first frame of a top-level loop after the first: iterations of the loop that just ended. */
  previousLoopCount: number | null;
  /** init: start value; checks: the value tested; body: the current value; update / infinite: the NEW
   *  value; inner: the outer variable's value. */
  value: number | null;
  /** update / infinite: the value before the update. */
  old: number | null;
  /** checks: the bound's value. */
  boundValue: number | null;
  /** check-true / body / update: this iteration's number; check-false: how many times the loop ran;
   *  inner: how many times the inner loop ran. */
  k: number;
  /** gap: how many iterations are not shown. */
  skipped: number;
  /** inner: the values the inner variable took in this outer iteration. */
  innerValues: number[];
  /** inner: the inner variable's value when this outer iteration began. */
  innerStart: number | null;
  /** Values of every variable at this moment (null = does not exist yet / any more). */
  vars: Record<string, number | null>;
  /** Iterations so far, per top-level loop (and inner totals, key "<loop>:inner"). */
  counts: Record<string, number>;
  /** The values each variable has taken so far (for the value track). */
  track: Record<string, number[]>;
  /** Nested: rows of the "i | …" table so far. */
  rows: NestedRow[];
  /** The outer iteration this frame belongs to (0 = before the first; count + 1 = the final check). */
  round: number;
}

export interface NestedRow {
  outer: number;
  inner: number[];
  count: number;
  /** declaredOutside and already past its bound: "never reset". */
  stale: boolean;
  /** The inner variable's value when this round began. */
  start: number;
  /** The inner variable's value that made its check false (ends the row). */
  end?: number;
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

export interface SimulateOptions {
  /** Nested loops: show the inner loop's events one by one (Step by step, small N). */
  fineInner?: boolean;
  countOnly?: boolean;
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
    case '--':
      return v - 1;
    case '*2':
      return v * 2;
    case '/2':
      return Math.trunc(v / 2); // integer division, as in C++
  }
}

export function updateText(loop: Pick<Loop, 'var' | 'update'>): string {
  return loop.update === '++' ? `${loop.var}++` : loop.update === '--' ? `${loop.var}--` : loop.update === '*2' ? `${loop.var} = ${loop.var} * 2` : `${loop.var} = ${loop.var} / 2`;
}

/** The codeSync lines of one loop variable (if any). */
export function syncLines(d: Pick<LoopRunDiagram, 'codeSync'>, name: string): LoopSyncLines | null {
  const v = d.codeSync?.[name];
  return typeof v === 'object' ? v : null;
}

/** A body event is shown when there is something to point at: a label or a body line. */
function hasBodyEvent(d: Pick<LoopRunDiagram, 'codeSync'>, loop: Loop): boolean {
  return loop.label !== undefined || syncLines(d, loop.var)?.body !== undefined;
}

/** Nested loops in a step with code and a small N: inner events one by one (docs, "Nested loops"). */
export function wantsFineInner(d: Pick<LoopRunDiagram, 'n' | 'loops'>, hasCode: boolean): boolean {
  return hasCode && d.n <= 4 && d.loops.some((l) => l.body !== undefined);
}

/** Simulates the diagram's loops with its sample N / M and returns every frame. */
export function simulateLoops(d: Pick<LoopRunDiagram, 'n' | 'm' | 'loops' | 'compress' | 'codeSync'>, options: SimulateOptions = {}): LoopRunResult {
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

  d.loops.forEach((loop, li) => {
    const out: LoopFrame[] = [];
    const track: Record<string, number[]> = {};
    const rows: NestedRow[] = [];
    let round = 0;
    const emit = (kind: LoopFrameKind, level: 'outer' | 'inner', name: string, extra: Partial<LoopFrame> = {}) => {
      if (options.countOnly) return;
      out.push({
        kind, loop: li, level, var: name, previousLoopCount: null, value: null, old: null, boundValue: null, k: 0, skipped: 0,
        innerValues: [], innerStart: null,
        ...extra,
        vars: Object.fromEntries(Object.entries(env).filter(([k]) => k !== 'N' && k !== 'M')),
        counts: { ...countMap },
        track: Object.fromEntries(Object.entries(track).map(([k, v]) => [k, [...v]])),
        rows: rows.map((r) => ({ ...r, inner: [...r.inner] })),
        round,
      });
    };

    countMap[li] = 0;
    const inner = loop.body;
    if (inner) countMap[`${li}:inner`] = 0;
    if (inner?.declaredOutside) {
      env[inner.var] = resolve(inner.start);
      emit('init', 'inner', inner.var, { value: env[inner.var] });
    }
    env[loop.var] = resolve(loop.start);
    track[loop.var] = [env[loop.var] as number];
    emit('init', 'outer', loop.var, { value: env[loop.var] });

    let k = 0;
    let innerTotal = 0;
    let stuck = 0;
    let stop = false;
    for (;;) {
      const v = env[loop.var] as number;
      const b = resolve(loop.bound);
      round = k + 1;
      if (!compare(v, loop.cond, b)) {
        emit('check-false', 'outer', loop.var, { value: v, boundValue: b, k });
        break;
      }
      emit('check-true', 'outer', loop.var, { value: v, boundValue: b, k: k + 1 });
      k++;
      countMap[li] = k;
      if (hasBodyEvent(d, loop)) emit('body', 'outer', loop.var, { value: v, k });

      if (inner) {
        // ----- the inner loop, inside this outer iteration -----
        if (!inner.declaredOutside) env[inner.var] = resolve(inner.start);
        const start = env[inner.var] as number;
        const row: NestedRow = { outer: v, inner: [], count: 0, stale: false, start };
        rows.push(row);
        if (options.fineInner && !inner.declaredOutside) {
          track[inner.var] = [start];
          emit('init', 'inner', inner.var, { value: start });
        }
        for (;;) {
          const iv = env[inner.var] as number;
          const ib = resolve(inner.bound);
          if (!compare(iv, inner.cond, ib)) {
            row.end = iv;
            if (options.fineInner) emit('check-false', 'inner', inner.var, { value: iv, boundValue: ib, k: row.count });
            break;
          }
          if (options.fineInner) emit('check-true', 'inner', inner.var, { value: iv, boundValue: ib, k: row.count + 1 });
          row.inner.push(iv);
          row.count++;
          innerTotal++;
          countMap[`${li}:inner`] = innerTotal;
          if (options.fineInner && hasBodyEvent(d, inner)) emit('body', 'inner', inner.var, { value: iv, k: row.count });
          const niv = applyUpdate(iv, inner.update);
          env[inner.var] = niv;
          if (options.fineInner) (track[inner.var] ??= [start]).push(niv);
          if (niv === iv) {
            infinite = true;
            stop = true;
            emit('infinite', 'inner', inner.var, { value: niv, old: iv, k: row.count });
            break;
          }
          if (options.fineInner) emit('update', 'inner', inner.var, { value: niv, old: iv, k: row.count });
          if (row.count > MAX_ITERATIONS) {
            tooLong = true;
            stop = true;
            break;
          }
        }
        row.stale = inner.declaredOutside === true && row.count === 0;
        if (!options.fineInner) {
          // One combined frame for this outer iteration's whole inner loop.
          if (!stop) emit('inner', 'inner', inner.var, { value: v, innerValues: [...row.inner], k: row.count, innerStart: start });
        }
        if (stop) break;
        if (!inner.declaredOutside) {
          env[inner.var] = null; // the inner variable lives inside the outer body
          delete track[inner.var];
        }
      }

      const nv = applyUpdate(v, loop.update);
      env[loop.var] = nv;
      track[loop.var]?.push(nv);
      if (nv === v) {
        infinite = true;
        stuck++;
        if (stuck > INFINITE_REPEATS) {
          emit('infinite', 'outer', loop.var, { value: nv, old: v, k });
          break;
        }
      }
      emit('update', 'outer', loop.var, { value: nv, old: v, k });
      if (k >= MAX_ITERATIONS) {
        tooLong = true;
        break;
      }
    }

    if (options.countOnly) {
      counts.push(k);
      innerTotals.push(innerTotal);
      return;
    }

    const shown = infinite ? out : compressRounds(out, k, compress, loop.var);
    if (shown[0] && li > 0) shown[0] = { ...shown[0], previousLoopCount: counts[li - 1] ?? 0 };
    frames.push(...shown);
    counts.push(k);
    innerTotals.push(innerTotal);
    if (inner && !stop) {
      const last = frames[frames.length - 1] as LoopFrame;
      frames.push({ ...last, kind: 'summary', level: 'outer', var: loop.var, value: null, old: null, boundValue: null, k, innerValues: [] });
    }
  });

  return { frames, counts, innerTotals, infinite, tooLong };
}

/**
 * A loop that ran more than `compress` times keeps its first 3 and last 2 iterations (all their
 * events) and the final check, with one gap frame for the skipped iterations between.
 */
function compressRounds(frames: LoopFrame[], iterations: number, compress: number, name: string): LoopFrame[] {
  if (iterations <= compress || iterations < 6) return frames;
  const keep = (f: LoopFrame) => f.round <= 3 || f.round >= iterations - 1;
  const head = frames.filter((f) => keep(f) && f.round <= 3);
  const tail = frames.filter((f) => keep(f) && f.round > 3);
  // The gap shows the state just before the first kept tail iteration.
  const firstTail = frames.indexOf(tail[0] as LoopFrame);
  const before = frames[firstTail - 1] as LoopFrame;
  const gap: LoopFrame = {
    ...before, kind: 'gap', level: 'outer', var: name, value: before.vars[name] ?? null, old: null, boundValue: null,
    skipped: iterations - 5, k: iterations - 2, innerValues: [],
  };
  return [...head, gap, ...tail];
}

/** The loop (outer or inner) a frame is about. */
export function loopOfFrame(d: Pick<LoopRunDiagram, 'loops'>, f: LoopFrame): Loop {
  const outer = d.loops[f.loop] as Loop;
  return f.level === 'inner' && outer.body ? outer.body : outer;
}

/**
 * The code line(s) to highlight for a frame (codeSync), by its event:
 * init → the loop's check line (or the line before the loop for a `while` / declared-outside
 * variable); checks → check; body → body; update / infinite → update; gap → check; inner → the
 * inner loop's lines; summary → end.
 */
export function loopCodeLine(d: Pick<LoopRunDiagram, 'loops' | 'codeSync'>, f: LoopFrame): CodeLine {
  const loop = loopOfFrame(d, f);
  const own = syncLines(d, loop.var);
  const outerLines = syncLines(d, (d.loops[f.loop] as Loop).var);
  switch (f.kind) {
    case 'init': {
      if (!own) return null;
      if (loop.declaredOutside) return outerLines ? outerLines.check - 1 : null;
      if (loop.kind === 'while') return own.check - 1;
      return own.check;
    }
    case 'check-true':
    case 'check-false':
    case 'gap':
      return own?.check ?? null;
    case 'body':
      return own?.body ?? null;
    case 'update':
    case 'infinite':
      return own?.update ?? own?.check ?? null;
    case 'inner': {
      if (!own) return null;
      const lines = [own.check, own.update, own.body].filter((x): x is number => x !== undefined);
      return { from: Math.min(...lines), to: Math.max(...lines) };
    }
    case 'summary': {
      const end = d.codeSync?.end;
      return typeof end === 'number' ? end : null;
    }
  }
}
