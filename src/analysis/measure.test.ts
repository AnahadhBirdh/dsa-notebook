// Method 2: measurement (docs/COMPLEXITY.md), with the mentor's space examples.
import { describe, expect, it } from 'vitest';
import { run } from '../playground/interpreter';
import { parseProgram } from '../playground/parser';
import { formatCx } from './cx';
import { fit, measure } from './measure';

const text = (cx: unknown) => (cx ? formatCx(cx as Parameters<typeof formatCx>[0]) : 'inconclusive');

describe("the mentor's space examples (Class 6 notes)", () => {
  it('int x; int y; long z; → exactly 16 B → O(1)', () => {
    const r = run('void fun(int N){\n  int x = N;\n  int y = x * x;\n  long z = x + y;\n}', { args: { N: 10 } });
    expect(r.peakBytes).toBe(16);
    const m = measure(parseProgram('void fun(int N){\n  int x = N;\n  int y = x * x;\n  long z = x + y;\n}'), 'fun');
    expect(m.kind === 'ok' && text(m.space.cx)).toBe('O(1)');
  });
  // These need arrays (interpreter v2): kept here so they run the day arrays arrive.
  it.skip('+ int arr[10]; int arr[N]; → 56 + 4N B → O(N)', () => {
    const r = run('void fun(int N){ int x; int y; long z; int a[10]; int b[N]; }', { args: { N: 10 } });
    expect(r.peakBytes).toBe(56 + 4 * 10);
  });
  it.skip('+ long d[N][N]; → 8N² + 4N + 16 B → O(N²)', () => {
    const r = run('void fun(int N){ int x; int y; long z; int b[N]; long d[N][N]; }', { args: { N: 10 } });
    expect(r.peakBytes).toBe(8 * 100 + 4 * 10 + 16);
  });
});

describe('recursion: the stack is the space', () => {
  it('sum(N) → time O(N), space O(N)', () => {
    const m = measure(parseProgram('int sum(int N){\n  if(N==1){ return 1; }\n  return sum(N-1) + N;\n}'), 'sum');
    expect(m.kind).toBe('ok');
    if (m.kind !== 'ok') return;
    expect(text(m.time.cx)).toBe('O(N)');
    expect(text(m.space.cx)).toBe('O(N)');
    // every call below the first keeps its int N (4 B) on the stack
    expect(run('int sum(int N){ if(N==1){ return 1; } return sum(N-1) + N; }', { args: { N: 100 } }).peakBytes).toBe(4 * 99);
  });
  it('a loop variable is freed when its loop ends', () => {
    const r = run('void f(int N){ for(int i=0;i<N;i++){ int t = i; } for(int j=0;j<N;j++){} }', { args: { N: 5 } });
    expect(r.peakBytes).toBe(8); // i + t at most; j comes after i is gone
  });
});

describe('fitting', () => {
  const samples = (f: (n: number) => number) => [8, 16, 32, 64, 128, 256].map((n) => ({ n, work: f(n), bytes: 0 }));
  it('accepts a clear winner only', () => {
    expect(text(fit(samples((n) => 3 * n + 2), 'work', 'N').cx)).toBe('O(N)');
    expect(text(fit(samples((n) => n * Math.log2(n)), 'work', 'N').cx)).toBe('O(N log N)');
    expect(text(fit(samples((n) => n * n + n), 'work', 'N').cx)).toBe('O(N²)');
    // jumps around: no candidate fits
    expect(fit(samples((n) => (Math.log2(n) % 2 === 0 ? n * n : n)), 'work', 'N').cx).toBeNull();
  });
  it('several sizes: N + M is kept as N + M', () => {
    const m = measure(parseProgram('void fun(int N, int M){ for(int i=1;i<=N;i++){} for(int i=1;i<=M;i++){} }'), 'fun');
    expect(m.kind === 'ok' && text(m.time.cx)).toBe('O(N + M)');
    const nested = measure(parseProgram('void fun(int N, int M){ for(int i=1;i<=N;i++){ for(int j=1;j<=M;j++){} } }'), 'fun');
    expect(nested.kind === 'ok' && text(nested.time.cx)).toBe('O(N × M)');
  });
});
