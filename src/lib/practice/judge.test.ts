// The judge on every code question in src/practice, plus planted wrong / slow versions
// (PROMPTS-PART13.md, Phase 48).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PracticeFile, Question } from '../../types/practice';
import { judge } from './judge';

const files = readdirSync(join(process.cwd(), 'src/practice')).map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src/practice', f), 'utf8')) as PracticeFile);
const code = files.flatMap((f) => f.questions).filter((q): q is Question & { kind: 'code' } => q.kind === 'code');
const byId = (id: string) => code.find((q) => q.id === id) as Question & { kind: 'code' };

describe('the judge on every code question', () => {
  it('has the 10 code questions', () => expect(code).toHaveLength(10));
  it.each(code.map((q) => [q.id, q] as const))('%s: the reference is Accepted, the starter is Wrong answer', (_id, q) => {
    const ref = judge(q.code.reference, q.code);
    expect(ref.verdict, JSON.stringify(ref.verdict)).toMatchObject({ kind: 'accepted', slower: false });
    expect(ref.passed).toBeGreaterThan(q.code.tests.length);
    expect(judge(q.code.starter, q.code).verdict.kind).toBe('wrong');
  });
});

describe('planted versions', () => {
  it('c01-q6 looping to N (O(N), N up to 10⁹) → Time Limit Exceeded', () => {
    const slow = 'int countFactors(int N){\n    int c=0;\n    for(int i=1; i<=N; i++){\n        if(N%i==0){ c++; }\n    }\n    return c;\n}';
    const v = judge(slow, byId('c01-q6').code).verdict;
    expect(v).toMatchObject({ kind: 'tle', yours: 'O(N)', target: 'O(√N)', iterations: '10⁹', time: '10 sec' });
  });
  it('c04-q6 with two nested loops → Time Limit Exceeded', () => {
    const slow = 'int countPairs(int N){\n    int c=0;\n    for(int i=0; i<N; i++){\n        for(int j=i+1; j<N; j++){\n            c++;\n        }\n    }\n    return c;\n}';
    expect(judge(slow, byId('c04-q6').code).verdict).toMatchObject({ kind: 'tle', yours: 'O(N²)' });
  });
  it('c03-q9 with a loop (O(N), N up to 10⁴) → Accepted, can be faster', () => {
    const loop = 'int sumToN(int N){\n    int s=0;\n    for(int i=1; i<=N; i++){\n        s=s+i;\n    }\n    return s;\n}';
    expect(judge(loop, byId('c03-q9').code).verdict).toMatchObject({ kind: 'accepted', slower: true, yours: { time: 'O(N)' } });
  });
  it('c06-q6 with `int s` → Wrong answer on [10⁹, 10⁹, 10⁹] with the overflow note', () => {
    const q = byId('c06-q6');
    const intSum = q.code.reference.replace('long s=0;', 'int s=0;').replace(/^long /, 'int ');
    const v = judge(intSum, q.code).verdict;
    expect(v.kind).toBe('wrong');
    if (v.kind === 'wrong') {
      expect(v.input.ar).toContain('1000000000');
      expect(v.overflow).toMatch(/int overflow/);
    }
  });
  it('c05-q7 that returns 0 when k is missing → Wrong answer', () => {
    const q = byId('c05-q7');
    const bad = q.code.reference.replace('return -1;', 'return 0;');
    expect(bad).not.toBe(q.code.reference);
    expect(judge(bad, q.code).verdict.kind).toBe('wrong');
  });
  it('a syntax error → Compile error; an index past the end → Runtime error', () => {
    const q = byId('c06-q7');
    expect(judge('int maxOf(int ar[], int N){ return ar[0] }', q.code).verdict.kind).toBe('compile');
    const v = judge('int maxOf(int ar[], int N){\n    int max=ar[0];\n    for(int i=0; i<=N; i++){\n        if(ar[i]>max){ max=ar[i]; }\n    }\n    return max;\n}', q.code).verdict;
    expect(v.kind).toBe('runtime');
  });
});
