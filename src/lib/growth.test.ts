import { describe, expect, it } from 'vitest';
import type { GrowthChartDiagram, OrderLadderDiagram, TermShareDiagram } from '../types/lesson';
import { crossText, crossings, growthFrames, ladderFrames, ladderRows, niceCeil, outOfOrder, shareText, shares, shortNumber, termShareFrames } from './growth';

describe('growth-chart', () => {
  it('finds the crossings named in Class 5', () => {
    expect(crossText(crossings('100*N*log10(N)', 'N^2/10', 2, 20000, 'linear')[0] as number)).toBe('3,550');
    expect(crossText(crossings('100*N*log2(N)', 'N^2/10', 2, 20000, 'linear')[0] as number)).toBe('13,747');
    const x = crossings('10000*N', 'N^2/10', 10, 1e7, 'log');
    expect(x).toHaveLength(1);
    expect(x[0]).toBeCloseTo(100000, 3);
    expect(crossText(x[0] as number)).toBe('100,000');
    expect(crossText(crossings('10*N^2+N', '3*N^2+10*N', 1, 20, 'linear')[0] as number)).toBe('1.29');
  });
  it('builds frames and narration from the formulas', () => {
    const d: GrowthChartDiagram = {
      type: 'growth-chart',
      functions: [
        { label: 'DSort', expr: '100*N*log10(N)', color: 'green' },
        { label: 'NSort', expr: 'N^2/10', color: 'red' },
      ],
      xMin: 2,
      xMax: 20000,
      probes: [1000, 3550, 20000],
      regions: true,
    };
    const f = growthFrames(d);
    expect(f.map((x) => x.kind)).toEqual(['curve', 'curve', 'cross', 'probe', 'probe', 'probe', 'regions']);
    expect(f[0]?.say).toBe('The green line is **DSort**: 100N log₁₀N iterations.');
    expect(f[2]?.say).toMatch(/^They cross at \*\*N ≈ 3,550\*\*/);
    expect(f[3]?.say).toBe('At N = **1,000**: DSort = 300,000, NSort = 100,000 → **NSort** does fewer iterations.');
    expect(f[4]?.say).toMatch(/→ \*\*about the same\*\*\.$/);
    expect(f[6]?.say).toBe('Left of 3,550: **NSort** is faster. Right of 3,550: **DSort** is faster.');
  });
  it('says when there is no crossing', () => {
    const d: GrowthChartDiagram = { type: 'growth-chart', functions: [{ label: 'A', expr: 'N' }, { label: 'B', expr: 'N^2' }], xMin: 2, xMax: 100, crossover: true };
    expect(growthFrames(d)[2]?.say).toBe('No crossing between N = 2 and 100: **A** is always lower.');
  });
  it('nice numbers', () => {
    expect(niceCeil(4e7)).toBe(5e7);
    expect(niceCeil(1.2e6)).toBe(2e6);
    expect(niceCeil(2.2)).toBe(2.5);
    expect(shortNumber(2500000)).toBe('2.5M');
    expect(shortNumber(1e12)).toBe('10¹²');
  });
});

describe('order-ladder', () => {
  const d: OrderLadderDiagram = {
    type: 'order-ladder',
    n: 64,
    terms: [
      { label: 'log N', expr: 'log2(N)' },
      { label: '√N', expr: 'sqrt(N)' },
      { label: 'N', expr: 'N' },
      { label: 'N log N', expr: 'N*log2(N)' },
      { label: 'N√N', expr: 'N*sqrt(N)' },
      { label: 'N²', expr: 'N^2' },
      { label: 'N³', expr: 'N^3' },
      { label: '2^N', expr: '2^N' },
      { label: 'N!', expr: 'fact(N)' },
      { label: 'N^N', expr: 'N^N' },
    ],
  };
  it('values at N = 64', () => {
    const rows = ladderRows(d);
    expect(rows.slice(0, 7).map((r) => r.text)).toEqual(['6', '8', '64', '384', '512', '4,096', '262,144']);
    expect(rows[7]?.exact).toBe(2n ** 64n);
    expect(rows[8]?.text).toBe('≈ 1.27 × 10⁸⁹ (90 digits)');
    expect(rows[9]?.text).toMatch(/\(116 digits\)$/);
    expect(outOfOrder(rows)).toEqual([]);
    const says = ladderFrames(d);
    expect(says).toHaveLength(11);
    expect(says[0]).toBe('log N at N = 64 is **6**.');
    expect(says[10]).toBe('Slowest to fastest: log N < √N < N < N log N < N√N < N² < N³ < 2^N < N! < N^N');
  });
  it('N = 9: N³ (729) > 2^N (512) is out of order', () => {
    const rows = ladderRows(d, 9);
    expect(rows[6]?.text).toBe('729');
    expect(rows[7]?.text).toBe('512');
    expect(outOfOrder(rows)).toContain(7);
  });
});

describe('term-share', () => {
  const d: TermShareDiagram = { type: 'term-share', terms: [{ label: 'N²', expr: 'N^2' }, { label: '10N', expr: '10*N' }], ns: [10, 100, 10000] };
  it('shares', () => {
    expect([10, 100, 10000].map((n) => shareText(shares(d, n)[1]?.share ?? 0))).toEqual(['50%', '9.09%', '0.0999%']);
    const says = termShareFrames(d);
    expect(says[0]).toBe('At N = **10**: N² = 100, 10N = 100, total 200. 10N is **50%** of the total.');
    expect(says[2]).toMatch(/As N grows, 10N shrinks toward 0%\.$/);
  });
});
