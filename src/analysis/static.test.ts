// Method 1 (static analysis) and the verdict table (docs/COMPLEXITY.md).
import { describe, expect, it } from 'vitest';
import { parseProgram } from '../playground/parser';
import { analyzeSource, verdict } from './analyze';
import { formatCx, parseCx } from './cx';
import { analyzeStatic } from './static';

const stat = (code: string, entry?: string) => {
  const p = parseProgram(code);
  return analyzeStatic(p, entry ?? (p.functions[0] as { name: string }).name);
};
const time = (code: string) => {
  const r = stat(code);
  return r.time ? formatCx(r.time) : `none: ${r.why}`;
};

describe('static analysis: reasons', () => {
  it('doubling: "i doubles each round → about log₂N rounds"', () => {
    const r = stat('void f(int N){\n  for(int i=1; i<N; i=i*2){\n    print(i);\n  }\n}');
    expect(formatCx(r.time!)).toBe('O(log N)');
    expect(r.reasons).toContain('Line 2: i doubles each round up to N → about log₂N rounds');
  });
  it('triangle: "1 + 2 + … + N = N(N+1)/2 → O(N²)"', () => {
    const r = stat('void f(int N){\n  for(int i=1; i<=N; i++){\n    for(int j=1; j<=i; j++){ print(j); }\n  }\n}');
    expect(r.reasons.at(-1)).toBe('Line 2: i goes from 1 up to N → about N rounds; the inner loop runs about i times → 1 + 2 + … + N = N(N+1)/2 → O(N²)');
  });
  it('l never reset: sum, not product (Class 3)', () => {
    const r = stat('void fun(int N){\n  int l=1;\n  for(int i=1;i<=N;i++){\n    while(l<=10){ l++; }\n  }\n}');
    expect(formatCx(r.time!)).toBe('O(N)');
    expect(r.reasons[0]).toContain('IN TOTAL (sum, not product)');
  });
  it('recursion: sum(N) → O(N) time, O(N) stack', () => {
    const r = stat('int sum(int N){\n  if(N==1){ return 1; }\n  return sum(N-1) + N;\n}');
    expect(formatCx(r.time!)).toBe('O(N)');
    expect(formatCx(r.space!)).toBe('O(N)');
    expect(r.reasons[0]).toContain('T(N) = T(N − 1) + 1 → O(N)');
    expect(r.spaceFormula).toBe('4 B per call (N 4 B) × N calls on the stack = 4·N B → O(N)');
  });
  it("the notes' space example: 16 B", () => {
    expect(stat('void fun(int N){\n  int x = N;\n  int y = x * x;\n  long z = x + y;\n}').spaceFormula).toBe('x 4 B + y 4 B + z 8 B = 16 B → O(1)');
  });
  it('a break on the loop variable is a bound (v2): if(i==5) break → exactly O(1)', () => {
    const r = stat('void f(int N){ for(int i=0;i<N;i++){ if(i==5) break; } }');
    expect(r.upper).toBe(false);
    expect(formatCx(r.time!)).toBe('O(1)');
  });
  it('a break that depends on the data → an upper bound (the worst case)', () => {
    const r = stat('int f(int a[], int N, int k){ for(int i=0;i<N;i++){ if(a[i]==k) break; } return 0; }');
    expect(r.upper).toBe(true);
    expect(formatCx(r.time!)).toBe('O(N)');
  });
  it('break when j reaches the outer i: the inner loop runs i + 1 times → O(N²), exact', () => {
    const r = stat('int f(int n){ int c=0; for(int i=0;i<n;i++){ for(int j=0;j<n;j++){ if(j==i){ break; } c++; } } return c; }');
    expect(r.upper).toBe(false);
    expect(formatCx(r.time!)).toBe('O(N²)');
  });
});

describe('static analysis: never a guess', () => {
  it('a loop variable changed inside an if → not analysable', () => {
    expect(time('void f(int N){\n  for(int i=0;i<N;i++){\n    if(i%3==0){ i = i + 2; }\n  }\n}')).toBe('none: Line 2: `i` is also changed inside the loop body, so the rounds can\'t be counted exactly');
  });
  it('a condition on data, a call in the condition, i*2 from 0', () => {
    expect(time('void f(int N){ int x = 1; while(x != N){ x = x * 3 % 7; } }')).toMatch(/^none/);
    expect(stat('int g(int a){ return a; }\nvoid f(int N){ for(int i=0; i<g(N); i++){} }', 'f').why).toBe('Line 2: the loop condition calls a function');
    expect(time('void f(int N){\n  for(int i=0;i<N;i=i*2){}\n}')).toBe('none: Line 2: i starts at 0, and i*2 stays 0: the loop never ends');
  });
  it('recursion without a base case', () => {
    expect(time('int f(int N){ return f(N-1); }')).toBe('none: Line 1: `f` has no base case that stops the recursion');
  });
});

describe('the verdict table', () => {
  const N = parseCx('O(N)')!;
  const one = parseCx('O(1)')!;
  const fit = (cx: typeof N | null) => ({ cx, ranking: [], constant: 1 });
  const bug: string[] = [];
  const onBug = (t: string) => bug.push(t);
  it('exact + same measurement → confirmed', () => expect(verdict(N, false, fit(N), 'time', onBug)).toMatchObject({ text: 'O(N) ✓', status: 'confirmed' }));
  it('exact + inconclusive → analysed', () => expect(verdict(N, false, fit(null), 'time', onBug)).toMatchObject({ text: 'O(N)', status: 'analysed' }));
  it('upper bound + smaller measurement → the measurement, explained', () => expect(verdict(N, true, fit(one), 'time', onBug)).toMatchObject({ text: '≈ O(1)', status: 'measured' }));
  it('not analysable + measurement → ≈, not proven', () => expect(verdict(null, false, fit(N), 'time', onBug)).toMatchObject({ text: '≈ O(N)', status: 'measured' }));
  it('not analysable + inconclusive → Can\'t determine', () => expect(verdict(null, false, fit(null), 'time', onBug).cx).toBeNull());
  it('exact + a different measurement → Can\'t determine, and it is reported', () => {
    expect(verdict(N, false, fit(one), 'time', onBug)).toMatchObject({ cx: null, status: 'mismatch' });
    expect(bug).toHaveLength(1);
  });
});

describe('the check-yourself list (docs: Part 8)', () => {
  it('weird code gives the measurement or "Can\'t determine", never a wrong answer', () => {
    const a = analyzeSource('void f(int N){\n  for(int i=0;i<N;i++){\n    if(i%3==0){ i = i + 2; }\n  }\n}');
    expect(a.time.status === 'measured' || a.time.status === 'unknown').toBe(true);
    if (a.time.cx) expect(formatCx(a.time.cx)).toBe('O(N)'); // it really is linear (about N/2 rounds)
  });
  it('fib → O(2^N) time, O(N) space', () => {
    const a = analyzeSource('int fib(int N){\n  if(N<=1){ return N; }\n  return fib(N-1) + fib(N-2);\n}');
    expect(a.time.text).toBe('O(2^N)');
    expect(a.space.text).toBe('O(N) ✓');
  });
  it('an infinite loop is reported as one', () => {
    const a = analyzeSource('void fun(int N){\n  for(int i=0; i<N; i=i*2){\n    print(i);\n  }\n}');
    expect(a.time.cx).toBeNull();
    expect(a.time.detail).toContain('infinite loop');
  });
});
