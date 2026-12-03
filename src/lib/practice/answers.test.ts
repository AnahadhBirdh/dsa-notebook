import { describe, expect, it } from 'vitest';
import { checkNumeric, checkOutput } from './answers';
import { checkFormula } from './formula';

describe('formula answers', () => {
  it('N(N+1)/2 accepts equivalent forms and rejects N^2/2', () => {
    expect(checkFormula('(N^2+N)/2', 'N*(N+1)/2').kind).toBe('correct');
    expect(checkFormula('0.5*N*N+0.5*N', 'N*(N+1)/2').kind).toBe('correct');
    expect(checkFormula('N(N+1)/2', 'N*(N+1)/2').kind).toBe('correct');
    expect(checkFormula('N^2/2', 'N*(N+1)/2').kind).toBe('wrong');
  });
  it('implicit multiplication, symbols people type', () => {
    expect(checkFormula('10 + 10N', '10+10*N').kind).toBe('correct');
    expect(checkFormula('N²/2 − N/2', 'N*(N-1)/2').kind).toBe('correct');
    expect(checkFormula('(N)(N-1)/2', 'N*(N-1)/2').kind).toBe('correct');
  });
  it('a formula it cannot read is not "wrong"', () => {
    const r = checkFormula('N(N+1', 'N*(N+1)/2');
    expect(r.kind).toBe('unreadable');
    expect(checkFormula('x+1', 'N+1').kind).toBe('unreadable');
  });
});

describe('numeric answers', () => {
  it('thousands separators, spaces, units', () => {
    expect(checkNumeric('1,275', 1275)).toBe('correct');
    expect(checkNumeric(' 1275 ', 1275)).toBe('correct');
    expect(checkNumeric('50 %', 50, '%')).toBe('correct');
    expect(checkNumeric('92B', 92, 'B')).toBe('correct');
    expect(checkNumeric('1274', 1275)).toBe('wrong');
    expect(checkNumeric('about 1275', 1275)).toBe('unreadable');
  });
});

describe('output answers', () => {
  it('ignores trailing spaces, not missing lines', () => {
    expect(checkOutput('1  \n2\n4\n8\n', '1\n2\n4\n8').kind).toBe('correct');
    expect(checkOutput('1\n2\n4', '1\n2\n4\n8')).toEqual({ kind: 'wrong', line: 4, yours: null, expected: '8' });
    expect(checkOutput('1\n 2\n4\n8', '1\n2\n4\n8').kind).toBe('wrong');
  });
});
