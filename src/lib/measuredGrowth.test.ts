import { describe, expect, it } from 'vitest';
import { at1e5, growthName } from './measuredGrowth';

describe('the growth sentence and the N = 10⁵ estimate', () => {
  it('count digits (2, 3, 4 iterations) is log N, not constant; 6 at N = 10⁵', () => {
    expect(growthName(3, 4)).toBe('slower than N: about log N');
    expect(at1e5(3, 4)).toBe(6);
  });
  it('really constant only when the count does not grow', () => {
    expect(growthName(4, 4)).toBe('constant: O(1)');
    expect(at1e5(4, 4)).toBe(4);
  });
  it('N, N², N log N as before', () => {
    expect(growthName(99, 999)).toBe('N');
    expect(at1e5(99, 999)).toBeCloseTo(999 * (999 / 99) ** 2);
    expect(growthName(10100, 1001000)).toBe('N²');
    expect(growthName(664, 9966)).toBe('N log N');
  });
});
