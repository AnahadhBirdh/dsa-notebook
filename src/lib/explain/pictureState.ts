// "Explain my code": what each picture shows at a frame, worked out from the trace events up to that
// frame (docs/EXPLAIN_MY_CODE.md "Choosing the picture"). Pure, so the pictures can't disagree with
// the narration: both come from the same events.

import type { ContainerOp, TraceArray, TraceContainer, TraceEvent } from '../../playground/interpreter';
import { stackLabels } from './frames';

const valueOf = (e: TraceEvent, name: string): string | null => e.vars.find((v) => v.name === name && !v.array)?.value ?? null;

const isLoopCheck = (e: TraceEvent, line: number) => e.depth <= 1 && e.line === line && e.detail.kind === 'condition' && e.detail.context === 'loop';

// ---------- value track / value bar ----------

export interface TrackState {
  /** The values the loop variable had at each round's check (true checks). */
  values: string[];
  /** The value at the final (false) check, when reached. */
  exit: string | null;
  rounds: number;
  /** The value now. */
  now: string | null;
  /** The loop's bound now (a number, or the value of the variable it names). */
  bound: string | null;
}

export function trackState(events: readonly TraceEvent[], upto: number, loopLine: number, variable: string, bound: string | null): TrackState {
  const values: string[] = [];
  let exit: string | null = null;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const e = events[k] as TraceEvent;
    if (!isLoopCheck(e, loopLine) || e.detail.kind !== 'condition') continue;
    const v = valueOf(e, variable);
    if (e.detail.result) values.push(v ?? '?');
    else exit = v;
  }
  const at = events[Math.min(upto, events.length - 1)];
  const boundNow = bound === null ? null : /^-?\d+$/.test(bound) ? bound : at ? valueOf(at, bound) : null;
  return { values, exit, rounds: values.length, now: at ? valueOf(at, variable) : null, bound: boundNow };
}

// ---------- iteration table ----------

export interface TableRowState {
  outer: string;
  values: string[];
  count: number;
}

export interface TableState {
  rows: TableRowState[];
  outer: number;
  inner: number;
  total: number;
}

/** One row per round of the outer loop: the inner loop's values and count (like `code-run` iterations). */
export function tableState(events: readonly TraceEvent[], upto: number, outerLine: number, innerLine: number, outerVar: string, innerVar: string): TableState {
  const rows: TableRowState[] = [];
  let inner = 0;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const e = events[k] as TraceEvent;
    if (e.detail.kind !== 'condition' || e.detail.context !== 'loop' || !e.detail.result || e.depth > 1) continue;
    if (e.line === outerLine) rows.push({ outer: valueOf(e, outerVar) ?? '?', values: [], count: 0 });
    else if (e.line === innerLine) {
      const row = rows.at(-1);
      if (!row) continue;
      row.count++;
      inner++;
      if (row.values.length < 8) row.values.push(valueOf(e, innerVar) ?? '?');
    }
  }
  return { rows, outer: rows.length, inner, total: rows.length + inner };
}

// ---------- array cells ----------

export interface ArrayPicture {
  name: string;
  array: TraceArray;
}

/** The arrays in scope now (the ones the code indexes first). */
export function arraysNow(events: readonly TraceEvent[], upto: number, prefer: readonly string[]): ArrayPicture[] {
  const e = events[Math.min(upto, events.length - 1)];
  if (!e) return [];
  const all = e.vars.filter((v): v is typeof v & { array: TraceArray } => v.array !== undefined).map((v) => ({ name: v.name, array: v.array }));
  return [...all.filter((a) => prefer.includes(a.name)), ...all.filter((a) => !prefer.includes(a.name))];
}

/** Rounds of a loop so far (true checks at its line). */
export function roundsSoFar(events: readonly TraceEvent[], upto: number, loopLine: number): number {
  let n = 0;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const e = events[k] as TraceEvent;
    if (isLoopCheck(e, loopLine) && e.detail.kind === 'condition' && e.detail.result) n++;
  }
  return n;
}

// ---------- call stack ----------

export interface StackFrame {
  /** "sum(3)" */
  label: string;
  /** Its variables (as last seen while it was running). */
  vars: { name: string; value: string }[];
  /** The answer it got back from the call above it (travelling down), if any. */
  got: { from: string; value: string } | null;
}

export interface StackState {
  frames: StackFrame[];
  /** A frame that is returning in this event (top of the stack), with its value. */
  returning: { label: string; value: string | null } | null;
  depth: number;
  maxDepth: number;
}

export function stackState(events: readonly TraceEvent[], upto: number, entryCall: string): StackState {
  const labels = stackLabels(events, entryCall);
  const seen: StackFrame[] = [];
  let maxDepth = 0;
  let returning: StackState['returning'] = null;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const e = events[k] as TraceEvent;
    const open = labels[k] ?? [entryCall];
    maxDepth = Math.max(maxDepth, open.length);
    // frames that returned are gone
    if (seen.length > open.length) seen.length = open.length;
    while (seen.length < open.length) seen.push({ label: open[seen.length] ?? '?', vars: [], got: null });
    const top = seen[open.length - 1] as StackFrame;
    top.label = open[open.length - 1] ?? top.label;
    top.vars = e.vars.filter((v) => !v.array).map((v) => ({ name: v.name, value: v.value }));
    returning = null;
    if (e.detail.kind === 'return') {
      returning = { label: top.label, value: e.detail.value };
      const below = seen[open.length - 2];
      if (below && e.detail.value !== null) below.got = { from: top.label, value: e.detail.value };
    }
    if (e.detail.kind === 'call') top.got = null;
  }
  return { frames: seen.map((f) => ({ ...f, vars: [...f.vars] })), returning, depth: seen.length, maxDepth };
}

// ---------- range on array cells (binary search) ----------

export interface RangeState {
  /** The array's cells as text, and its name. */
  name: string | null;
  cells: string[];
  lo: number | null;
  hi: number | null;
  mid: number | null;
  /** Rounds so far: true loop checks (a loop) or calls of the function (recursion). */
  rounds: number;
}

export function rangeState(events: readonly TraceEvent[], upto: number, shape: { lo: string; hi: string; mid: string; array: string | null; line: number; recursive: boolean }, fn: string): RangeState {
  const e = events[Math.min(upto, events.length - 1)];
  const num = (name: string) => {
    const v = e?.vars.find((x) => x.name === name && !x.array)?.value;
    return v === undefined || v === '—' ? null : Number(v);
  };
  const arr = shape.array ? e?.vars.find((x) => x.name === shape.array && x.array) : undefined;
  let rounds = 0;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const x = events[k] as TraceEvent;
    if (!shape.recursive && x.line === shape.line && x.detail.kind === 'condition' && x.detail.context === 'loop' && x.detail.result) rounds++;
    if (shape.recursive && x.detail.kind === 'call' && x.detail.call.startsWith(`${fn}(`)) rounds++;
  }
  // a recursive search: the first call (the one main makes, or the entry) is round 1
  if (shape.recursive && rounds === 0 && e) rounds = 1;
  return { name: shape.array, cells: arr?.array?.cells[0] ?? [], lo: num(shape.lo), hi: num(shape.hi), mid: num(shape.mid), rounds };
}

// ---------- containers (v4-stl) ----------

export interface ContainerState {
  /** The container as it is after this event (null: not in scope yet). */
  now: TraceContainer | null;
  /** What this event did to it (push_back, erase, a hash lookup…), if anything. */
  op: ContainerOp | null;
  /** push_back so far, and how many of them had to grow the capacity. */
  pushes: number;
  grows: number;
}

export function containerState(events: readonly TraceEvent[], upto: number, name: string): ContainerState {
  let pushes = 0;
  let grows = 0;
  for (let k = 0; k <= upto && k < events.length; k++) {
    const d = (events[k] as TraceEvent).detail;
    if (d.kind === 'container' && d.name === name && d.detail.op === 'push') {
      pushes++;
      if (d.detail.grew) grows++;
    }
  }
  const e = events[Math.min(upto, events.length - 1)];
  const now = e?.vars.find((v) => v.name === name)?.container ?? null;
  const op = e && e.detail.kind === 'container' && e.detail.name === name ? e.detail.detail : null;
  return { now, op, pushes, grows };
}
