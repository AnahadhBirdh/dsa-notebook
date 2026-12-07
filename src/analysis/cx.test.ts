import { describe, expect, it } from 'vitest';
import { add, cxEqual, cxLeq, formatCx, logOf, mul, ONE, parseCx, power, raise, substitute } from './cx';

const P = (t: string) => {
  const c = parseCx(t);
  if (!c) throw new Error(`cannot parse ${t}`);
  return c;
};

describe('Big-O algebra', () => {
  it('parses and formats every name the course uses', () => {
    for (const t of ['O(1)', 'O(N)', 'O(log N)', 'O(√N)', 'O(∛N)', 'O(N log N)', 'O(N√N)', 'O(N²)', 'O(N² log N)', 'O(N³)', 'O(2^N)', 'O(4^N)', 'O(N!)', 'O(N + M)', 'O(N × M)']) {
      expect(formatCx(P(t))).toBe(t);
    }
  });
  it('drops smaller terms, keeps different letters apart', () => {
    expect(formatCx(add(power('N'), power('N', 2), ONE))).toBe('O(N²)');
    expect(formatCx(add(power('N'), power('M')))).toBe('O(N + M)');
    expect(formatCx(mul(power('N'), logOf('N')))).toBe('O(N log N)');
    expect(formatCx(raise(power('N'), 0.5))).toBe('O(√N)');
  });
  it('compares', () => {
    expect(cxEqual(P('O(N^2)'), P('O(N²)'))).toBe(true);
    expect(cxLeq(P('O(N)'), P('O(N log N)'))).toBe(true);
    expect(cxLeq(P('O(2^N)'), P('O(N³)'))).toBe(false);
    expect(cxEqual(P('O(N + M)'), P('O(M + N)'))).toBe(true);
  });
  it('substitutes a loop variable by its largest value', () => {
    // Σ over j <= i, with i up to N: i² → N²
    expect(formatCx(substitute(mul(power('i', 2), logOf('i')), 'i', power('N')))).toBe('O(N² log N)');
  });
  it('reads a log with a base as log N (the base is a constant factor: Class 8 writes O(log₁₀N))', () => {
    for (const t of ['O(log₁₀N)', 'O(log₂N)', 'O(log_10 N)', 'O(log10(N))', 'O(log2 N)']) expect(cxEqual(P(t), P('O(log N)'))).toBe(true);
    expect(cxEqual(P('O(N log₂N)'), P('O(N log N)'))).toBe(true);
    expect(formatCx(P('O(log N)'))).toBe('O(log N)');
  });
});
