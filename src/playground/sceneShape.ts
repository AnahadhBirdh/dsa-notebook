// The Playground scene's shape (docs/PAGES_V2_5.md section 1), from a run.
import type { RunInfo } from './protocol';
import type { ArgValue } from '../types/lesson';
import { callsIn } from '../analysis/roles';
import { parseSource, type LangId } from '../lang';

/** Largest size the scene animates (above it: counts only). */
export const MAX_SCENE_N = 64;

export type SceneShape = 'nested' | 'calls' | 'array' | 'trace';

/**
 * Part 30: the code reads an array or a vector at an index held in a variable (`height[left]`,
 * `a[i]`), and that array is a vector / an `int a[]` parameter or a local array.
 */
export function indexesAnArray(source: string): boolean {
  const code = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const arrays = new Set<string>();
  for (const m of code.matchAll(/\bvector\s*<\s*(?:int|long long|long|double|char|bool)\s*>\s*&?\s*([A-Za-z_]\w*)/g)) arrays.add(m[1] as string);
  for (const m of code.matchAll(/\b(?:int|long long|long|double|char|bool)\s+([A-Za-z_]\w*)\s*\[/g)) arrays.add(m[1] as string);
  return [...arrays].some((a) => new RegExp(`\\b${a}\\s*\\[\\s*[A-Za-z_]\\w*\\s*(?:[+-]\\s*\\d+\\s*)?\\]`).test(code));
}

/** Functions that call themselves (recursion), read from the code; [] when it does not parse. */
export function recursiveFunctions(source: string, lang: LangId = 'cpp'): string[] {
  try {
    return parseSource(source, lang).functions.filter((f) => callsIn(f).some((c) => c.name === f.name)).map((f) => f.name);
  } catch {
    return [];
  }
}

/** The code's shape, from a run's loops and calls (and the source, for arrays and recursion).
 * Recursion that really went deep is the heart of the code: it beats a nested loop somewhere else
 * (N-Queens: `solve` calls itself; the nested loops only print the board). */
export function shapeOf(run: RunInfo, source = '', lang: LangId = 'cpp'): SceneShape {
  if (run.maxDepth > 2 && recursiveFunctions(source, lang).length > 0) return 'calls';
  // nested loops only when the picture passes its checks; else the plain step-by-step view
  if (run.loops.some((l) => l.parentLine !== null && l.runs.length > 0)) return nestedProblems(run, source).length === 0 ? 'nested' : 'trace';
  if (run.maxDepth > 1) return 'calls';
  if (indexesAnArray(source)) return 'array';
  return 'trace';
}

/**
 * Checks the nested-loops picture must pass before it is shown (never a confident wrong picture):
 * the two loops the scene draws are the run's own nested pair, their lines are loop heads in the
 * code, the rows come from one start of the outer loop, the row count is the outer loop's count,
 * and each row's cubes are that run's own iterations. [] = fine; otherwise what failed.
 */
export function nestedProblems(run: Pick<RunInfo, 'loops'>, source: string): string[] {
  const problems: string[] = [];
  const outer = run.loops.find((l) => l.parentLine === null && run.loops.some((c) => c.parentLine === l.line));
  const inner = outer ? run.loops.find((c) => c.parentLine === outer.line) : undefined;
  if (!outer || !inner) return ['no outer + inner loop pair'];
  const lines = source.split('\n');
  const head = (n: number) => /\b(for|while)\s*\(/.test(lines[n - 1] ?? '');
  if (!head(outer.line)) problems.push(`line ${outer.line} is not a loop head`);
  if (!head(inner.line)) problems.push(`line ${inner.line} is not a loop head`);
  const starts = outer.starts ?? 1;
  const firstOnly = starts > 1 && inner.runs.some((r) => (r.start ?? 1) > 1);
  const runs = firstOnly ? inner.runs.filter((r) => (r.start ?? 1) === 1) : inner.runs;
  if (runs.length === 0) problems.push('the inner loop never ran');
  if (!firstOnly && new Set(runs.map((r) => r.start ?? 1)).size > 1) problems.push('rows from more than one start of the outer loop');
  // one row per outer round (when every run was kept and the loops started once)
  if (starts <= 1 && inner.runCount === inner.runs.length && outer.total !== runs.length) problems.push(`${runs.length} rows but the outer loop ran ${outer.total} times`);
  for (const r of runs) if (r.allValues && r.count <= 64 && r.allValues.length !== r.count) problems.push(`a row of ${r.count} rounds has ${r.allValues.length} values`);
  return problems;
}

export const SHAPE_TEXT: Record<SceneShape, string> = {
  nested: "picked by the code's shape: nested loops",
  calls: "picked by the code's shape: function calls",
  array: "picked by the code's shape: an array with indexes",
  trace: "picked by the code's shape: step by step",
};

/** The run bar's text values as diagram args (numbers, arrays of numbers); null: not drawable. */
export function sceneArgs(values: Record<string, string>): Record<string, ArgValue> | null {
  const out: Record<string, ArgValue> = {};
  for (const [k, raw] of Object.entries(values)) {
    const v = raw.trim();
    if (/^-?\d+(\.\d+)?$/.test(v)) out[k] = Number(v);
    else {
      const inner = v.replace(/^\[|\]$/g, '').trim();
      const parts = inner === '' ? [] : inner.split(/\s*,\s*|\s+/);
      if (parts.length === 0 || parts.some((x) => !/^-?\d+(\.\d+)?$/.test(x))) return null;
      out[k] = parts.map(Number);
    }
  }
  return out;
}
