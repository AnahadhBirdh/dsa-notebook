// Where a nested-rows scene gets its rows (docs/UI_V2_4.md section 3): a two-level `loop-run`
// (the loop simulator) or a `code-run` with view "iterations" (the table from a real run of the
// code). Every value is the code's own; nothing is typed in by hand.
import type { NestedRowsParams } from '../scenes/nested-rows/machine';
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
    rows: last.rows.map((r) => ({ outer: String(r.outer), inner: r.inner.map(String), count: r.count })),
    lines: { outer: lineOf(o, 'check') ?? found.outer, inner: lineOf(i, 'check') ?? found.inner, body: lineOf(i, 'body') ?? found.body },
  };
}

/** A code-run "iterations" table: the rows of a real run. */
export function rowsFromTable(t: CodeRunTable, code?: string): NestedRowsParams {
  return { outerVar: t.outerVar, innerVar: t.innerVar, rows: t.rows.map((r) => ({ outer: r.outer, inner: r.values, count: r.count })), lines: loopLines(code) };
}

/** The step's "N = 16" style arguments, for the Variables panel. */
export function stepArgs(step: Step): Record<string, string> {
  const d = step.diagram;
  if (d.type === 'code-run') return Object.fromEntries(Object.entries((d as CodeRunDiagram).args ?? {}).map(([k, v]) => [k, String(v)]));
  if (d.type === 'loop-run' && typeof (d as LoopRunDiagram).n === 'number') return { N: String((d as LoopRunDiagram).n) };
  return {};
}

/** The default KEY lines for a nested-rows scene. */
export function nestedRowsKey(outerVar: string, innerVar: string): string[] {
  return [`row = one value of ${outerVar}`, 'cube = one round of the inner loop', `number = ${innerVar} before it changes`];
}
