// What the Playground's "Iterations it really ran" changes to grow N (docs/PAGES_V2_5.md section 1,
// Part 30; recursion fix 2026-12): it runs the ANALYSED function (mergeSort, not main with its fixed
// example data) with
//   - an int size parameter (n) = N, and/or
//   - its array / vector parameter = N random values, and
//   - when the function works on a range of that array (mergeSort(a, l, r)): l = 0, r = N − 1,
//     like main's `mergeSort(a, 0, a.size() - 1)` for a vector of N values.
// Pure, so it can be tested; the page fills in the other parameters' defaults.
import type { FunctionDecl } from '../playground/ast';
import { sizeRoles } from '../analysis/roles';
import { evalCx, formatCx, type Cx } from '../analysis/cx';

export interface MeasurePlan {
  /** The parameter shown as "N" (n itself, or the array whose size is N). */
  param: string;
  /** Part 30: N is the size of this array / vector parameter. */
  sizeOf: string | null;
  /** The arguments that change with N (the caller adds the rest). */
  argsFor: (n: number, values: (n: number) => string) => Record<string, string>;
}

export function measurePlan(fn: FunctionDecl): MeasurePlan | null {
  const roles = sizeRoles(fn);
  const array = fn.params.find((p) => (p.dims?.length ?? 0) === 1) ?? null;
  const range = array && roles.range && roles.arrayLength.get(array.name) === roles.range.hi ? roles.range : null;
  const ints = fn.params.filter((p) => !p.dims && !p.stl);
  const nParam = range ? null : (ints.find((p) => /^n$/i.test(p.name)) ?? ints.find((p) => roles.sizes.includes(p.name)) ?? null);
  if (!nParam && !array) return null;
  return {
    param: nParam?.name ?? 'N',
    sizeOf: !nParam && array ? array.name : null,
    argsFor: (n, values) => ({
      ...(nParam ? { [nParam.name]: String(n) } : {}),
      ...(array ? { [array.name]: values(n) } : {}),
      ...(range ? { [range.lo]: '0', [range.hi]: String(n - 1) } : {}),
    }),
  };
}

/** The sizes of the ratio check under "How we know": N = 8, 16, …, 1024. */
export const RATIO_N = [8, 16, 32, 64, 128, 256, 512, 1024];

/** "N log N" → "N·log₂N" (the curve the steps are divided by; logs are base 2 here). */
export function curveLabel(cx: Cx): string {
  return formatCx(cx).slice(2, -1).replace(/ log /g, '·log₂').replace(/^log /, 'log₂').replace(/\(log /g, '(log₂');
}

/** steps ÷ curve(N) for each size; flat (within 15 % on the larger half) means the curve fits. */
export function ratios(series: { n: number; count: number | null }[], curve: Cx, letter = 'N'): { rows: { n: number; count: number; ratio: number }[]; flat: boolean } {
  const vars = new Set(curve.flatMap((m) => [...Object.keys(m.pow), ...Object.keys(m.log)]));
  const v = vars.size === 1 ? ([...vars][0] as string) : letter;
  const rows = series.filter((s): s is { n: number; count: number } => s.count !== null).map((s) => ({ n: s.n, count: s.count, ratio: s.count / evalCx(curve, { [v]: s.n }) }));
  const tail = rows.slice(Math.floor(rows.length / 2)).map((r) => r.ratio);
  const flat = tail.length >= 3 && Math.max(...tail) <= 1.15 * Math.min(...tail);
  return { rows, flat };
}
