// The Variables panel (docs/LESSON_FORMAT.md): one row per variable the code uses, with its value
// in the current frame. The expression tested in this frame is marked; a value that changed this
// frame flashes and shows its old value struck through; a variable that does not exist yet
// (i before the loop, N % i before it is computed) shows "—".

import type { TraceArray } from '../playground/interpreter';
import type { LoopRunDiagram } from '../types/lesson';
import type { ScanStep } from './factors';
import { loopOfFrame, type LoopFrame } from './loops';

export interface VariableRow {
  name: string;
  /** null = does not exist yet ("—"). */
  value: string | null;
  /** The value in the previous frame, when it changed this frame. */
  old: string | null;
  changed: boolean;
  /** This row is the expression being tested in this frame. */
  tested: boolean;
  /** v2-arrays: the array's cells (drawn as a row of boxes, or a small grid for 2D). */
  array?: TraceArray;
}

function scanValues(n: number, mode: 'brute' | 'pairs', s: ScanStep): { rows: [string, string | null][]; tested: string | null } {
  const inLoop = s.phase !== 'init' && s.phase !== 'return' && s.i !== null;
  const i = inLoop ? s.i : null;
  const computed = s.phase === 'check' || s.phase === 'count' || s.phase === 'countOne' || s.phase === 'countTwo';
  const rows: [string, string | null][] = [
    ['N', String(n)],
    ['i', i === null ? null : String(i)],
    ['c', String(s.c)],
    ['N % i', computed && s.remainder !== null ? String(s.remainder) : null],
  ];
  if (mode === 'pairs') {
    rows.push(['i*i', i === null ? null : String(i * i)]);
    // The partner, once i is known to be a factor (the code compares i == N/i).
    rows.push(['N/i', computed && s.remainder === 0 && i !== null ? String(n / i) : null]);
  }
  // The loop test, on the frames that test it ("tested now").
  if ((s.phase === 'loop' || s.phase === 'stop') && i !== null) {
    const name = mode === 'pairs' ? 'i*i <= N' : 'i <= N';
    rows.push([name, mode === 'pairs' ? `${i * i} <= ${n}` : `${i} <= ${n}`]);
    return { rows, tested: name };
  }
  return { rows, tested: s.phase === 'check' ? 'N % i' : null };
}

/** The panel rows for factor-scan at step `s`, compared with the previous frame's step. */
export function scanVariables(n: number, mode: 'brute' | 'pairs', s: ScanStep, prev: ScanStep | null): VariableRow[] {
  const now = scanValues(n, mode, s);
  const before = prev ? new Map(scanValues(n, mode, prev).rows) : null;
  return now.rows.map(([name, value]) => {
    const old = before ? (before.get(name) ?? null) : null;
    const changed = before !== null && old !== value && value !== null;
    return { name, value, old: changed ? old : null, changed, tested: now.tested === name };
  });
}

// ---------- loop-run ----------

function loopRows(d: LoopRunDiagram, f: LoopFrame): { rows: [string, string | null][]; tested: string | null } {
  const rows: [string, string | null][] = [['N', String(d.n)]];
  if (d.m !== undefined) rows.push(['M', String(d.m)]);
  for (const [name, value] of Object.entries(f.vars)) rows.push([name, value === null ? null : String(value)]);
  // A check frame: the tested condition with the values being compared ("tested now").
  if ((f.kind === 'check-true' || f.kind === 'check-false') && f.value !== null && f.boundValue !== null) {
    const loop = loopOfFrame(d, f);
    const name = `${loop.var} ${loop.cond} ${loop.bound}`;
    rows.push([name, `${f.value} ${loop.cond} ${f.boundValue}`]);
    return { rows, tested: name };
  }
  return { rows, tested: null };
}

/** The Variables panel for loop-run: N (M), every loop variable, and the condition tested now. */
export function loopVariables(d: LoopRunDiagram, f: LoopFrame, prev: LoopFrame | null): VariableRow[] {
  const now = loopRows(d, f);
  const before = prev ? new Map(loopRows(d, prev).rows) : null;
  return now.rows.map(([name, value]) => {
    const old = before ? (before.get(name) ?? null) : null;
    const changed = before !== null && old !== value && value !== null && name !== now.tested;
    return { name, value, old: changed ? old : null, changed, tested: now.tested === name };
  });
}
