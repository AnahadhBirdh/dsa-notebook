// Golden v2 additions (implicit base case, bodies without braces, fixed-size local arrays).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExplanation, parseForExplain } from '../lib/explain/explain';
import { explainJob } from '../playground/explainJob';
import { run } from '../playground/interpreter';
import { analyzeSource } from './analyze';
import { formatCx } from './cx';

const v2 = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: { id: string; code: string; warnings?: string[] }[] };
const mergeCase = v2.cases.find((c) => c.id === 'merge-sort-guarded-fixed-temp') as { code: string; warnings: string[] };
const WARNING = 'temp has a fixed size of 100: for more than 100 elements merge writes past the end of temp (out of range). Use int temp[high - low + 1]; then extra space is O(N).';

describe('implicit base case: the recursion inside a guard', () => {
  it('if (n > 0) { printN(n - 1); … } → O(N), stack N', () => {
    const a = analyzeSource('void printN(int n) {\n    if (n > 0) {\n        printN(n - 1);\n        cout << n << " ";\n    }\n}');
    expect(a.staticResult?.why).toBeNull();
    expect(a.time.text).toMatch(/^O\(N\)/);
    expect(a.space.text).toMatch(/^O\(N\)/);
  });
  it('if (low < high) { …two calls + merge… } → T(N) = 2T(N/2) + N → O(N log N), from the code', () => {
    const a = analyzeSource(mergeCase.code);
    expect(a.focus).toBe('mergeSort');
    expect(a.time.cx && formatCx(a.time.cx)).toBe('O(N log N)');
    expect(a.time.status).not.toBe('measured');
    expect(a.reasons.join('\n')).toMatch(/T\(N\) = 2T\(N\/2\) \+ N → O\(N log N\)/);
    expect(a.reasons.join('\n')).not.toMatch(/-N|−N/); // no negative round counts
  });
});

describe('bodies without braces are analysed like braced ones', () => {
  const braced = mergeCase.code
    .replace(/(while \([^\n]*\))\n(\s+)(temp\[k\+\+\] = arr\[[ij]\+\+\];)/g, '$1 {\n$2$3\n}')
    .replace(/(for \(int x = 0; x < k; x\+\+\))\n(\s+)(arr\[low \+ x\] = temp\[x\];)/, '$1 {\n$2$3\n}')
    .replace(/if \(arr\[i\] < arr\[j\]\)\n(\s+)(temp\[k\+\+\] = arr\[i\+\+\];)\n(\s+)else\n(\s+)(temp\[k\+\+\] = arr\[j\+\+\];)/, 'if (arr[i] < arr[j]) {\n$1$2\n$3} else {\n$4$5\n$3}');
  it('same time, space and reasons', () => {
    expect(braced).not.toBe(mergeCase.code);
    const a = analyzeSource(mergeCase.code);
    const b = analyzeSource(braced);
    expect([a.time.text, a.space.text]).toEqual([b.time.text, b.space.text]);
    expect(a.reasons.map((r) => r.replace(/^Line \d+/, ''))).toEqual(b.reasons.map((r) => r.replace(/^Line \d+/, '')));
  });
});

describe('a fixed-size local array (temp[100])', () => {
  it('extra space: temp 400 B once + log N stack frames → O(log N); valid up to N = 100', () => {
    const a = analyzeSource(mergeCase.code);
    expect(a.space.cx && formatCx(a.space.cx)).toBe('O(log N)');
    expect(a.spaceFormula).toContain('temp[100] = 400 B');
    expect(a.validUpTo).toBe(100);
    expect(a.warnings).toEqual([WARNING]);
    expect(mergeCase.warnings).toEqual([WARNING]);
  });
  it('the measurement stays within the capacity', () => {
    const a = analyzeSource(mergeCase.code);
    const ns = a.measurement && 'params' in a.measurement ? a.measurement.params.flatMap((p) => p.samples.map((s) => s.n)) : [];
    expect(Math.max(...ns)).toBeLessThan(100);
  });
  it('Explain my code lists it under "Things to check"', () => {
    const p = parseForExplain(mergeCase.code, null);
    const out = explainJob({ source: mergeCase.code, entry: p.kind === 'ok' ? p.entry : null, args: {} });
    const e = p.kind === 'ok' ? buildExplanation(p.program, p.entry, out.run, out.analysis) : null;
    expect(out.run.output.trim()).toBe('3 9 10 27 38 43 82');
    expect(e?.checks.map((c) => c.text)).toContain(WARNING);
  });
  it('a run with 101 elements stops with the out-of-range error, not wrong output', () => {
    const arr = Array.from({ length: 101 }, (_, k) => 101 - k).join(', ');
    const r = run(mergeCase.code, { entry: 'mergeSort', args: { arr, low: '0', high: '100' } });
    expect(r.error?.kind).toBe('runtime');
    expect(r.error?.message).toBe('Line 16: `temp[100]` is out of range: temp has 100 elements (indexes 0 … 99).');
    expect(r.output).toBe('');
  });
  it('a table indexed by the data (cnt[a[i]]) is not a risk', () => {
    const a = analyzeSource((v2.cases.find((c) => c.id === 'freq-fixed-table') as { code: string }).code);
    expect(a.warnings).toEqual([]);
    expect(a.validUpTo).toBeNull();
  });
});
