// Practice in C (docs/LANGUAGES.md; tests/practice-c.json): for every code question, the judge
// accepts the C reference and rejects the C starter, exactly as in C++. Same tests, same answers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { judge } from '../src/lib/practice/judge';
import { codeSpecFor } from '../src/lib/practice/langs';
import type { PracticeFile, Question } from '../src/types/practice';

const dir = join(process.cwd(), 'src', 'practice');
const files = ['class-00', 'class-01', 'class-02', 'class-03', 'class-03-5', 'class-04', 'class-05', 'class-06', 'class-06-5'].map((f) => JSON.parse(readFileSync(join(dir, `${f}.json`), 'utf8')) as PracticeFile);
const codeQs = files.flatMap((f) => f.questions).filter((q): q is Question & { kind: 'code' } => q.kind === 'code');
const cFile = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'practice-c.json'), 'utf8')) as { questions: { id: string }[] };

describe('practice code questions in C', () => {
  it('every code question has a C version', () => {
    expect(cFile.questions.map((q) => q.id).sort()).toEqual(codeQs.map((q) => q.id).sort());
  });
  it.each(codeQs.map((q) => [q.id, q] as const))('%s: the C reference is accepted, the C starter is not', { timeout: 120_000 }, (_id, q) => {
    const spec = codeSpecFor(q.id, q.code, 'c');
    expect(spec?.lang).toBe('c');
    if (!spec) return;
    const ref = judge(spec.reference, spec);
    expect(ref.verdict.kind, JSON.stringify(ref.verdict)).toBe('accepted');
    const starter = judge(spec.starter, spec);
    expect(starter.verdict.kind).not.toBe('accepted');
  });
  it('c01-q6 in C: a loop to N gets Time Limit Exceeded, as in C++', { timeout: 120_000 }, () => {
    const q = codeQs.find((x) => x.id === 'c01-q6') as Question & { kind: 'code' };
    const spec = codeSpecFor(q.id, q.code, 'c');
    if (!spec) throw new Error('no C version');
    const slow = 'int countFactors(int N){\n    int c=0;\n    for(int i=1; i<=N; i++){\n        if(N%i==0){ c++; }\n    }\n    return c;\n}';
    expect(judge(slow, spec).verdict.kind).toBe('tle');
    expect(judge(slow, q.code).verdict.kind).toBe('tle');
  });
  it('C++ in a C answer gets the C error', () => {
    const q = codeQs.find((x) => x.id === 'c01-q6') as Question & { kind: 'code' };
    const spec = codeSpecFor(q.id, q.code, 'c');
    if (!spec) throw new Error('no C version');
    const v = judge('#include <iostream>\nint countFactors(int N){ return 0; }', spec).verdict;
    expect(v.kind).toBe('compile');
    if (v.kind === 'compile') expect(v.message).toContain('is a C++ header');
  });
});
