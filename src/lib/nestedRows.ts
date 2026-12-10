// Where a nested-rows scene gets its rows (docs/UI_V2_4.md section 3): a two-level `loop-run`
// (the loop simulator) or a `code-run` with view "iterations" (the table from a real run of the
// code). Every value is the code's own; nothing is typed in by hand.
import type { NestedRowsParams } from '../scenes/nested-rows/machine';
import type { SceneState } from '../scenes/types';
import { bodyText, loopCondition } from './loopCheck';
import type { CodeRunDiagram, Diagram, LoopRunDiagram, Step } from '../types/lesson';
import type { CodeRunTable } from './codeRun';
import { simulateLoops } from './loops';

/** Does this step's diagram get the nested-rows scene? */
export function usesNestedRows(d: Diagram): boolean {
  if (d.type === 'loop-run') return (d as LoopRunDiagram).loops.length === 1 && Boolean((d as LoopRunDiagram).loops[0]?.body);
  if (d.type === 'code-run') return ((d as CodeRunDiagram).view ?? 'iterations') === 'iterations' && !(d as CodeRunDiagram).infinite;
  return false;
}

/** Outer head, inner head and inner body lines found in the code (1-based). */
export function loopLines(code: string | undefined): { outer?: number; inner?: number; body?: number } {
  if (!code) return {};
  const lines = code.split('\n');
  const heads = lines.flatMap((l, k) => (/\b(for|while)\s*\(/.test(l) ? [k + 1] : []));
  const outer = heads[0];
  const inner = heads[1];
  let body: number | undefined;
  if (inner !== undefined) for (let k = inner; k < lines.length; k++) if ((lines[k] ?? '').trim() && !/^[{}]+$/.test((lines[k] ?? '').trim())) {
      body = k + 1;
      break;
    }
  return { outer, inner, body };
}

/** A two-level loop-run: the simulator's rows (with the step's codeSync lines when it has them). */
export function rowsFromLoopRun(d: LoopRunDiagram, code?: string): NestedRowsParams | null {
  const loop = d.loops[0];
  if (!loop?.body) return null;
  const result = simulateLoops(d);
  const last = result.frames[result.frames.length - 1];
  if (!last) return null;
  const sync = d.codeSync ?? {};
  const o = sync[loop.var];
  const i = sync[loop.body.var];
  const found = loopLines(code);
  const lineOf = (x: unknown, key: 'check' | 'body') => (typeof x === 'number' ? x : x && typeof x === 'object' ? ((x as Record<string, number>)[key] ?? undefined) : undefined);
  return {
    outerVar: loop.var,
    innerVar: loop.body.var,
    rows: last.rows.map((r) => ({ outer: String(r.outer), inner: r.inner.map(String), count: r.count, ...(r.end !== undefined ? { end: String(r.end) } : {}) })),
    lines: { outer: lineOf(o, 'check') ?? found.outer, inner: lineOf(i, 'check') ?? found.inner, body: lineOf(i, 'body') ?? found.body },
  };
}

/** The run's own loop lines when they are loop heads in the code shown; else the first two loops
 * written in it (a runnable copy's lines can differ from the notes' code). */
export function tableLines(t: CodeRunTable, code?: string): { outer?: number; inner?: number; body?: number } {
  const lines = code?.split('\n') ?? [];
  const isHead = (n: number) => /\b(for|while)\s*\(/.test(lines[n - 1] ?? '');
  if (!t.lines || !isHead(t.lines.outer) || !isHead(t.lines.inner) || t.lines.inner <= t.lines.outer) return loopLines(code);
  let body: number | undefined;
  // `for (…) t++;` on one line: the body is that line
  if (/;\s*(\/\/.*)?$/.test(lines[t.lines.inner - 1] ?? '') && /\)\s*[^\s{]/.test(lines[t.lines.inner - 1] ?? '')) return { outer: t.lines.outer, inner: t.lines.inner, body: t.lines.inner };
  for (let k = t.lines.inner; k < lines.length; k++) {
    const text = (lines[k] ?? '').trim();
    if (text && !/^[{}]+$/.test(text)) {
      body = k + 1;
      break;
    }
  }
  return { outer: t.lines.outer, inner: t.lines.inner, body };
}

/** A code-run "iterations" table: the rows of a real run. */
export function rowsFromTable(t: CodeRunTable, code?: string): NestedRowsParams {
  return { outerVar: t.outerVar, innerVar: t.innerVar, rows: t.rows.map((r) => ({ outer: r.outer, inner: r.allValues ?? r.values, count: r.count, ...(r.end !== undefined ? { end: r.end } : {}) })), lines: tableLines(t, code), ...(t.starts && t.starts > 1 ? { starts: t.starts } : {}) };
}

/** The step's "N = 16" style arguments, for the Variables panel. */
export function stepArgs(step: Step): Record<string, string> {
  const d = step.diagram;
  if (d.type === 'code-run') return Object.fromEntries(Object.entries((d as CodeRunDiagram).args ?? {}).map(([k, v]) => [k, String(v)]));
  if (d.type === 'loop-run' && typeof (d as LoopRunDiagram).n === 'number') return { N: String((d as LoopRunDiagram).n) };
  return {};
}

/** The default KEY lines for a nested-rows scene (and which start of the loops it shows). */
export function nestedRowsKey(outerVar: string, innerVar: string, starts?: number): string[] {
  return [
    `row = one value of ${outerVar}`,
    'cube = one round of the inner loop',
    `number = ${innerVar} before it changes`,
    ...(starts && starts > 1 ? [`shown: the 1st of ${starts} times these loops ran (the function was called ${starts} times)`] : []),
  ];
}

/** The inner loop's own check and body line, so the sentences say the real test (Part 28 item 10). */
export function withCheck(p: NestedRowsParams, step: Step): NestedRowsParams {
  const code = step.code?.content;
  const cond = loopCondition(code, p.lines?.inner);
  if (!cond) return p;
  const head = code?.split('\n')[(p.lines?.inner ?? 1) - 1] ?? '';
  const countsUp = new RegExp(`\\b${p.innerVar}\\s*(\\+\\+|\\+=\\s*1\\b)`).test(head);
  return { ...p, check: { cond, body: bodyText(code, p.lines?.body), countsUp, values: stepArgs(step) } };
}

/** The inner variable shown in Variables on this beat (Part 28 items 4, 8): its first value when a
 * row starts, the value tested on a cube beat, the value that fails the check on the "end" beat,
 * and "—" between rows (it does not exist then). The sentences say the same numbers. */
export function innerValueAt(p: NestedRowsParams, state: SceneState): string {
  const phase = String(state.phase ?? '');
  const row = p.rows[Number(state.row)];
  if (phase === 'row') return row?.inner[0] ?? row?.end ?? '—';
  if (phase === 'cube') return state.iv ? String(state.iv) : '—';
  if (phase === 'end') return row?.end ?? '—';
  return '—';
}
