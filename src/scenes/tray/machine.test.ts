import { describe, expect, it } from 'vitest';
import { formatFill, formatIterations, formatTwoDigits, trayCase } from './machine';

describe('tray (docs/UI_V2.md section 7)', () => {
  it('golden values for N = 10⁵', () => {
    const rows = [
      { label: 'O(N)', expr: 'N' },
      { label: 'O(N log N)', expr: 'N*log2(N)' },
      { label: 'O(N√N)', expr: 'N*sqrt(N)' },
      { label: 'O(N²)', expr: 'N^2' },
    ].map((c) => trayCase(c, 100000));
    expect(rows.map((r) => r.iterations)).toEqual(['10⁵', '1.66 × 10⁶', '3.16 × 10⁷', '10¹⁰']);
    expect(rows.map((r) => r.cubes)).toEqual([1, 2, 32, 100]);
    expect(rows.map((r) => r.fill)).toEqual(['0.1% full', '1.7% full', '32% full', '10,000% full']);
    expect(rows.map((r) => r.seconds)).toEqual(['0.001', '0.017', '0.32', '100']);
    expect(rows.map((r) => r.verdict)).toEqual(['works', 'works', 'works', 'TLE']);
    expect(rows.map((r) => r.trays)).toEqual(['0.001', '0.017', '0.32', '100']);
    expect(rows.map((r) => r.layers)).toEqual([1, 1, 1, 4]);
  });
  it('formats', () => {
    expect(formatIterations(9_996_000)).toBe('1 × 10⁷'); // not an exact power of ten
    expect(formatIterations(1e7)).toBe('10⁷');
    expect(formatIterations(2_000_000)).toBe('2 × 10⁶');
    expect(formatTwoDigits(1.234)).toBe('1.2');
    expect(formatTwoDigits(1234.5)).toBe('1,235');
    expect(formatFill(9.96)).toBe('10% full');
    expect(formatFill(55)).toBe('55% full');
  });
  it('verdict by the machine rule: 0.6 s might fail or pass', () => {
    expect(trayCase({ label: 'x', expr: 'N' }, 6e7).verdict).toBe('might fail or pass');
  });
});
