// The Variables panel (docs/LESSON_FORMAT.md): one row per variable the code uses, with its value
// in the current frame. The expression tested in this frame is marked; a value that changed this
// frame flashes and shows its old value struck through; a variable that does not exist yet
// (i before the loop, N % i before it is computed) shows "—".

import type { Loop, LoopRunDiagram } from '../types/lesson';
import type { ScanStep } from './factors';
import type { LoopFrame } from './loops';

export interface VariableRow {
  name: string;
  /** null = does not exist yet ("—"). */
  value: string | null;
  /** The value in the previous frame, when it changed this frame. */
  old: string | null;
  changed: boolean;
  /** This row is the expression being tested in this frame. */
  tested: boolean;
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
  if (mode === 'pairs') rows.push(['i*i', i === null ? null : String(i * i)]);
  const tested =
    s.phase === 'check' ? 'N % i' : mode === 'pairs' && (s.phase === 'loop' || s.phase === 'stop') ? 'i*i' : s.phase === 'loop' || s.phase === 'stop' ? 'i' : null;
  return { rows, tested };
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
  const loop = d.loops[f.loop] as Loop;
  if (f.value !== null && f.boundValue !== null && (f.kind === 'iteration' || f.kind === 'stop' || f.kind === 'infinite' || f.kind === 'outer')) {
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
