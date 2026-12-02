import { describe, expect, it } from 'vitest';
import {
  bruteScan,
  countFactorsOfPowerOfTen,
  factorPairs,
  factors,
  iterationFrames,
  iterationsForPowerOfTen,
  pairsFound,
  pairsScan,
} from './factors';
import { AXIS_MARKS, logDomain, logPosition } from './logScale';

describe('factors (examples from the notes)', () => {
  it('factors(24) = 1 2 3 4 6 8 12 24', () => {
    expect(factors(24)).toEqual([1, 2, 3, 4, 6, 8, 12, 24]);
  });
  it('factors(10) = 1 2 5 10', () => {
    expect(factors(10)).toEqual([1, 2, 5, 10]);
  });
  it('factors(36) and its pairs, 6 pairs with itself', () => {
    expect(factors(36)).toEqual([1, 2, 3, 4, 6, 9, 12, 18, 36]);
    expect(factorPairs(36)).toEqual([[1, 36], [2, 18], [3, 12], [4, 9], [6, 6]]);
  });
  it('factor pairs of 24 match the notes table (1 ≤ 24 … 4 ≤ 6)', () => {
    expect(factorPairs(24)).toEqual([[1, 24], [2, 12], [3, 8], [4, 6]]);
  });
  it('1 has one factor', () => {
    expect(factors(1)).toEqual([1]);
  });
});

describe('bruteScan (countfactor)', () => {
  it('N = 24 → c = 8 after 24 iterations', () => {
    const scan = bruteScan(24);
    expect(scan.c).toBe(8);
    expect(scan.iterations).toBe(24);
  });
  it('N = 10 → c = 4, lights 1 2 5 10', () => {
    const scan = bruteScan(10);
    expect(scan.c).toBe(4);
    expect(scan.steps.at(-1)?.lit).toEqual([1, 2, 5, 10]);
  });
  it('frames without code: init, one per i, then stop + return', () => {
    const frames = iterationFrames(bruteScan(24));
    expect(frames).toHaveLength(26);
    expect(frames[0]?.phase).toBe('init');
    expect(frames.at(-1)).toMatchObject({ phase: 'return', c: 8, iterations: 24 });
  });
  it('steps run init → loop → check → (count) … → stop → return', () => {
    const phases = bruteScan(2).steps.map((s) => s.phase);
    expect(phases).toEqual(['init', 'start', 'loop', 'check', 'count', 'update', 'loop', 'check', 'count', 'update', 'stop', 'return']);
    expect(bruteScan(2).steps.at(-2)?.i).toBe(3);
  });
});

describe('pairsScan (countFactorsOpt)', () => {
  it('N = 15 → c = 4 after 3 iterations', () => {
    expect(pairsScan(15)).toMatchObject({ c: 4, iterations: 3 });
  });
  it('N = 16 → c = 5 after 4 iterations (4 == 16/4 counts once)', () => {
    const scan = pairsScan(16);
    expect(scan).toMatchObject({ c: 5, iterations: 4 });
    expect(scan.steps.find((s) => s.phase === 'countOne')).toMatchObject({ i: 4, partner: 4 });
  });
  it('N = 36 → c = 9 after 6 iterations, stops at i = 7', () => {
    const scan = pairsScan(36);
    expect(scan).toMatchObject({ c: 9, iterations: 6 });
    expect(scan.steps.find((s) => s.phase === 'stop')).toMatchObject({ i: 7, square: 49 });
    expect(scan.steps.find((s) => s.phase === 'countOne')?.i).toBe(6);
  });
  it('N = 49 → c = 3', () => {
    expect(pairsScan(49).c).toBe(3);
  });
  it('agrees with bruteScan for every N from 1 to 300', () => {
    for (let n = 1; n <= 300; n++) {
      expect(pairsScan(n).c, `N = ${n}`).toBe(bruteScan(n).c);
      expect(pairsScan(n).c, `N = ${n}`).toBe(factors(n).length);
    }
  });
  it('lights each factor exactly once', () => {
    expect([...(pairsScan(36).steps.at(-1)?.lit ?? [])].sort((a, b) => a - b)).toEqual(factors(36));
  });
});

describe('N = 10^k (algo-race)', () => {
  it('(k+1)² factors, same as running the pairs code, for k = 0 … 10', () => {
    for (let k = 0; k <= 10; k++) expect(countFactorsOfPowerOfTen(k), `k = ${k}`).toBe(pairsScan(10 ** k).c);
  });
  it('iterations: 10^18 → brute 10^18, pairs 10^9 (notes, page 6)', () => {
    expect(iterationsForPowerOfTen(18)).toEqual({ brute: 1e18, pairs: 1e9 });
  });
});

describe('log scale', () => {
  it('10 sec and 10^10 sec: domain 1 sec … 10^10, bars at 10% and 100%', () => {
    const domain = logDomain([10, 1e10]);
    expect(domain).toEqual({ lo: 0, hi: 10 });
    expect(logPosition(10, domain)).toBeCloseTo(0.1);
    expect(logPosition(1e10, domain)).toBeCloseTo(1);
  });
  it('axis marks are in increasing order and all fit', () => {
    const domain = logDomain([10]);
    const positions = AXIS_MARKS.map((m) => logPosition(m.seconds, domain));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(Math.max(...positions)).toBeLessThanOrEqual(1);
  });
});

describe('pairsFound', () => {
  it('N = 36: 1 & 36, 2 & 18, 3 & 12, 4 & 9, 6 & 6 in that order', () => {
    const last = pairsScan(36).steps.at(-1);
    expect(last && pairsFound(last, 36).map((p) => [p.i, p.partner])).toEqual([[1, 36], [2, 18], [3, 12], [4, 9], [6, 6]]);
  });
});
