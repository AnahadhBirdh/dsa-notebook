import { describe, expect, it } from 'vitest';
import type { SpaceTallyDiagram, TleCheckDiagram } from '../types/lesson';
import { iterationsText, spaceFrames, spaceSumErrors, timeText, tleFrames, tleRows, verdictOf } from './space';

describe('tle-check', () => {
  const d: TleCheckDiagram = {
    type: 'tle-check',
    n: 100000,
    exprs: [
      { label: 'O(N)', expr: 'N' },
      { label: 'O(N log N)', expr: 'N*log2(N)' },
      { label: 'O(N√N)', expr: 'N*sqrt(N)' },
      { label: 'O(N²)', expr: 'N^2' },
    ],
  };
  it('N = 10⁵: O(N), O(N log N), O(N√N) work; O(N²) is TLE', () => {
    const rows = tleRows(d);
    expect(rows.map((r) => r.verdict)).toEqual(['works', 'works', 'works', 'TLE']);
    expect(rows.map((r) => r.text)).toEqual(['100,000', '1.66 × 10⁶', '3.16 × 10⁷', '10¹⁰']);
    expect(rows[3]?.time).toBe('1.7 min');
    expect(tleFrames(d)[3]).toBe('O(N²) with N = 100,000: about **10¹⁰** iterations ≈ 1.7 min → **TLE**.');
  });
  it('the bands and times', () => {
    expect(verdictOf(4.9e7)).toBe('works');
    expect(verdictOf(5e7)).toBe('might fail or pass');
    expect(verdictOf(1e8)).toBe('might fail or pass');
    expect(verdictOf(1.5e8)).toBe('TLE'); // the band now ends at 10⁸, like the machine scene
    expect(verdictOf(2e9)).toBe('TLE');
    expect(timeText(1e5 / 1e8)).toBe('0.001 sec');
    expect(timeText(1e18 / 1e8)).toBe('317 years');
    expect(iterationsText(1e18)).toBe('10¹⁸');
  });
});

describe('space-tally', () => {
  const tally = (items: SpaceTallyDiagram['items'], aux: string, total?: string): SpaceTallyDiagram => ({
    type: 'space-tally',
    n: 10,
    items,
    aux: { expr: aux, text: aux, bigO: 'O(?)' },
    ...(total ? { total: { expr: total, text: total, bigO: 'O(?)' } } : {}),
  });
  it('Class 6 sums: 16 B; 56 + 4N; 8N² + 4N + 16; maxarr aux 4, total 4N + 12', () => {
    expect(spaceSumErrors(tally([{ line: 2, decl: 'int x=N;', bytes: '4', kind: 'aux' }, { line: 3, decl: 'int y', bytes: '4', kind: 'aux' }, { line: 4, decl: 'long z', bytes: '8', kind: 'aux' }], '16'))).toEqual([]);
    expect(spaceSumErrors(tally([{ line: 2, decl: 'int ar[10];', bytes: '40', kind: 'aux' }, { line: 3, decl: 'int x,y;', bytes: '8', kind: 'aux' }, { line: 4, decl: 'long z;', bytes: '8', kind: 'aux' }, { line: 5, decl: 'int ar[N];', bytes: '4*N', kind: 'aux' }], '56+4*N'))).toEqual([]);
    expect(spaceSumErrors(tally([{ line: 1, decl: 'x', bytes: '16', kind: 'aux' }, { line: 5, decl: 'arr', bytes: '4*N', kind: 'aux' }, { line: 6, decl: 'd', bytes: '8*N^2', kind: 'aux' }], '8*N^2+4*N+16'))).toEqual([]);
    const maxarr = tally(
      [
        { line: 1, decl: 'int ar[]', bytes: '4*N', kind: 'input' },
        { line: 1, decl: 'int N', bytes: '4', kind: 'input' },
        { line: 2, decl: 'int max=ar[0];', bytes: '4', kind: 'output' },
        { line: 3, decl: 'int i=0', bytes: '4', kind: 'aux' },
      ],
      '4',
      '4*N+12',
    );
    expect(spaceSumErrors(maxarr)).toEqual([]);
    expect(spaceFrames(maxarr)[2]).toBe('`int max=ar[0];` is the **output** (it is returned): 4 B. Not auxiliary.');
  });
  it('a wrong sum is reported', () => {
    expect(spaceSumErrors(tally([{ line: 1, decl: 'int x', bytes: '4', kind: 'aux' }], '8'))[0]).toMatch(/add up to 4 B at N = 1/);
  });
});
