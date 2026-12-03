import { describe, expect, it } from 'vitest';
import { evaluate, evaluateExact, formatNumber, MathError, pretty } from './mathExpr';

describe('math expressions', () => {
  it('evaluates', () => {
    expect(evaluate('100*log2(N)', 1024)).toBeCloseTo(1000, 9);
    expect(evaluate('N^2/10', 100)).toBeCloseTo(1000, 9);
    expect(evaluate('2^3^2', 0)).toBe(512); // right to left
    expect(evaluate('-N + 1e5', 5)).toBe(99995);
    expect(evaluate('sqrt(N)*N', 64)).toBe(512);
  });
  it('exact big numbers', () => {
    expect(evaluateExact('2^N', 64)).toBe(18446744073709551616n);
    const f = evaluateExact('fact(N)', 64);
    expect(f?.toString()).toHaveLength(90);
    expect(f).toBe(126886932185884164103433389335161480802865516174545192198801894375214704230400000000000000n);
    expect(evaluateExact('N^N', 64)?.toString()).toHaveLength(116);
    expect(evaluateExact('log2(N)', 64)).toBeNull();
    expect(evaluateExact('N/2', 64)).toBeNull();
  });
  it('pretty', () => {
    expect(pretty('N^2/10')).toBe('N²/10');
    expect(pretty('100*log2(N)')).toBe('100 log₂N');
    expect(pretty('N*log2(N)')).toBe('N log₂N');
    expect(pretty('N*sqrt(N)')).toBe('N√N');
    expect(pretty('10*N^2+N')).toBe('10N² + N');
    expect(pretty('fact(N)')).toBe('N!');
    expect(pretty('2^N')).toBe('2^N');
    expect(pretty('10000*N')).toBe('10000N');
  });
  it('bad input gives a clear error', () => {
    expect(() => evaluate('N**', 1)).toThrow(MathError);
    expect(() => evaluate('N**', 1)).toThrow('"N**": "**" is not a power here: use ^');
    expect(() => evaluate('log(N)', 1)).toThrow('unknown name "log"');
    expect(() => evaluate('(N', 1)).toThrow("expected ')'");
  });
  it('formats numbers', () => {
    expect(formatNumber(262144)).toBe('262,144');
    expect(formatNumber(664.3856)).toBe('664.4');
    expect(formatNumber(1000.0004)).toBe('1,000');
    expect(formatNumber(18446744073709551616n)).toBe('≈ 1.84 × 10¹⁹');
    expect(formatNumber(evaluateExact('fact(N)', 64) as bigint)).toBe('≈ 1.27 × 10⁸⁹');
    expect(formatNumber(123456789012345n)).toBe('123,456,789,012,345');
  });
});
