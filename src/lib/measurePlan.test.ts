import { describe, expect, it } from 'vitest';
import { parseCx } from '../analysis/cx';
import { parseProgram } from '../playground/parser';
import { curveLabel, measurePlan, ratios, RATIO_N } from './measurePlan';

const fnOf = (code: string, name: string) => parseProgram(code).functions.find((f) => f.name === name)!;
const values = (n: number) => `[${n} values]`;

describe('what the Playground grows', () => {
  it('a range of a vector: the vector gets N values, l = 0, r = N − 1 (like main: a.size() - 1)', () => {
    const fn = fnOf('void mergeSort(vector<int>& a, int l, int r) { if (l >= r) return; int mid = (l + r) / 2; mergeSort(a, l, mid); mergeSort(a, mid + 1, r); }', 'mergeSort');
    const plan = measurePlan(fn)!;
    expect(plan.param).toBe('N');
    expect(plan.sizeOf).toBe('a');
    expect(plan.argsFor(1024, values)).toEqual({ a: '[1024 values]', l: '0', r: '1023' });
  });
  it('an int n and an array: both follow N', () => {
    const plan = measurePlan(fnOf('int sum(int a[], int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }', 'sum'))!;
    expect(plan.param).toBe('n');
    expect(plan.argsFor(10, values)).toEqual({ n: '10', a: '[10 values]' });
  });
  it('nothing to grow → no plan', () => {
    expect(measurePlan(fnOf('int f() { return 1; }', 'f'))).toBeNull();
  });
});

describe('the ratio check (steps ÷ curve as N doubles)', () => {
  it('merge sort: 2·N·log₂N steps → 2.00 at every N, flat', () => {
    const cx = parseCx('O(N log N)')!;
    // the counts g++ (and the Playground) give for N = 8 … 1024
    const counts = [48, 128, 320, 768, 1792, 4096, 9216, 20480];
    const r = ratios(RATIO_N.map((n, k) => ({ n, count: counts[k]! })), cx);
    expect(r.rows.map((x) => x.ratio.toFixed(2))).toEqual(Array(8).fill('2.00'));
    expect(r.flat).toBe(true);
    expect(curveLabel(cx)).toBe('N·log₂N');
  });
  it('a ratio that keeps growing is not flat', () => {
    const r = ratios(RATIO_N.map((n) => ({ n, count: n * n })), parseCx('O(N log N)')!);
    expect(r.flat).toBe(false);
  });
});
