// "Estimated time complexity" (docs/PLAYGROUND.md): the cases from the notes.
import { describe, expect, it } from 'vitest';
import { estimateSource, fitCandidates, formatDuration } from './complexity';

const verdict = (src: string, args: Record<string, number> = {}) => {
  const e = estimateSource(src, undefined, args);
  return e.kind === 'ok' ? e.best.name : `${e.kind}: ${e.verdict}`;
};

describe('estimateComplexity', () => {
  it('countfactor → O(N), with the notes\' 317 years for N = 10^18', () => {
    const e = estimateSource('int countfactor(int N){ int c=0; for(int i=1; i<=N; i++){ if(N%i==0){ c++; } } return c; }');
    expect(e.kind === 'ok' && e.best.name).toBe('O(N)');
    expect(e.kind === 'ok' && e.predictions.map((p) => p.text)).toEqual(['N = 10^9: about 10 sec', 'N = 10^18: about 317 years']);
  });
  it('countFactorsOpt → O(√N), about 1.41× per doubling, 10 sec for 10^18', () => {
    const e = estimateSource('int f(int N){ int c=0; for(int i=1; i*i<=N; i++){ if(N%i==0){ if(i==N/i){c=c+1;} else {c=c+2;} } } return c; }');
    expect(e.kind === 'ok' && e.best.name).toBe('O(√N)');
    expect(e.kind === 'ok' && e.verdict).toBe('≈ O(√N): when N doubles, the work grows about 1.41×');
    expect(e.kind === 'ok' && e.predictions[1]?.text).toBe('N = 10^18: about 10 sec');
  });
  it('halving and doubling → O(log N)', () => {
    expect(verdict('void fun(int N){ int i=N; while(i>1){ i=i/2; } }')).toBe('O(log N)');
    expect(verdict('void fun(int N){ for(int i=1; i<N; i=i*2){ print(i); } }')).toBe('O(log N)');
  });
  it('two loops N then M (M fixed) → O(N)', () => {
    expect(verdict('void fun(int N, int M){ for(int i=1;i<=N;i++){} for(int i=1;i<=M;i++){} }', { M: 5 })).toBe('O(N)');
  });
  it('nested loops', () => {
    expect(verdict('void fun(int N){ for(int i=1;i<=N;i++){ for(int j=1;j<=N;j++){} } }')).toBe('O(N²)');
    expect(verdict('void fun(int N){ for(int i=1;i<=N;i++){ for(int j=1;j<=i;j++){} } }')).toBe('O(N²)');
    expect(verdict('void fun(int N){ for(int i=1;i<=10;i++){ for(int j=1;j<=N;j++){} } }')).toBe('O(N)');
    expect(verdict('void fun(int N){ int l=1; for(int i=1;i<=N;i++){ while(l<=10){ l++; } } }')).toBe('O(N)');
  });
  it('i = 0; i = i*2 → reports an infinite loop instead of a complexity', () => {
    const e = estimateSource('void fun(int N){\n  for(int i=0;i<N;i=i*2){\n  }\n}');
    expect(e.kind).toBe('error');
    expect(e.verdict).toContain('infinite loop');
    expect(e.verdict).toContain('(Line 2)');
  });
  it('O(1) and O(N log N)', () => {
    expect(verdict('int f(int N){ return N * 2; }')).toBe('O(1)');
    expect(verdict('void fun(int N){ for(int i=1;i<=N;i++){ for(int j=1;j<N;j=j*2){} } }')).toBe('O(N log N)');
  });
  it('fitting and durations', () => {
    const fits = fitCandidates([1, 2, 3, 4, 5].map((k) => ({ n: 2 ** (k + 3), work: 3 * 2 ** (k + 3) })));
    expect(fits.find((f) => f.name === 'O(N)')?.cv).toBe(0);
    expect(fits.find((f) => f.name === 'O(N)')?.constant).toBe(3);
    expect(formatDuration(10)).toBe('about 10 sec');
    expect(formatDuration(1e10)).toBe('about 317 years');
    expect(formatDuration(1e30)).toBe('far longer than the age of the universe');
  });
});
