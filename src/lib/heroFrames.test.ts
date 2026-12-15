import { describe, expect, it } from 'vitest';
import { factorFrames } from './heroFrames';

describe('home hero: the factor loop', () => {
  it('N = 24 (Class 1, page 4: "factors = 1 2 3 4 6 8 12 24; return 8")', () => {
    const f = factorFrames(24);
    expect(f.filter((x) => x.factor).map((x) => x.i)).toEqual([1, 2, 3, 4, 6, 8, 12, 24]);
    expect(f.at(-1)).toEqual({ i: 24, factor: true, count: 8 });
    expect(f.find((x) => x.i === 6)?.count).toBe(5);
  });
  it('a small N draws only 1…N', () => {
    expect(factorFrames(10).map((x) => x.i)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(factorFrames(10).at(-1)?.count).toBe(4);
  });
});
