// code-run (docs/LESSON_FORMAT.md) on every lesson step that uses it: real runs of the code.
import { describe, expect, it } from 'vitest';
import { run } from '../playground/interpreter';
import type { CodeRunDiagram, Lesson, Step } from '../types/lesson';
import { argStrings, buildCodeRun, changedLines, DIAGRAM_RUNAWAY, usesRunAs } from './codeRun';
import { langOfTag } from '../lang';

const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' }));
const steps = lessons.flatMap((l) => l.sections.flatMap((s) => s.steps).map((step, k) => ({ l, step, n: k + 1 }))).filter(({ step }) => step.diagram.type === 'code-run');

function plan(step: Step) {
  const d = step.diagram as CodeRunDiagram;
  const trace = (d.view ?? 'iterations') === 'trace' || d.infinite === true;
  const opts = { args: argStrings(d.args), trace, runawayAt: DIAGRAM_RUNAWAY, entry: d.entry, stdin: d.stdin ?? '', lang: langOfTag(step.code?.language) };
  const notes = run(step.code?.content ?? '', opts);
  const runAs = d.runAs && usesRunAs(d, notes) ? run(d.runAs, opts) : null;
  return { d, p: buildCodeRun(d, notes, runAs, null, step.code?.content ?? null) };
}

describe('code-run on the lesson steps', () => {
  it('finds them', () => expect(steps.length).toBeGreaterThanOrEqual(11));
  it.each(steps.map(({ l, step, n }) => [`${l.id} step ${n}`, step] as const))('%s: frames, narration, infinite agrees', (_name, step) => {
    const { d, p } = plan(step);
    expect(p.frames.length).toBeGreaterThan(0);
    p.frames.forEach((f, k) => expect(f.say.trim(), `frame ${k + 1}`).not.toBe('')); // no silent frames
    expect(p.infiniteAgrees).toBe(true);
    // the notes' code runs as written, or the runnable version runs (never an error at the end),
    // unless the step is about that error (expectError): then the error is shown, on its line
    if (!d.expectError) {
      expect(p.frames.at(-1)?.kind).not.toBe('error');
      if (p.notesError) expect(d.runAs).toBeDefined();
    } else {
      const err = p.frames.find((f) => f.kind === 'error');
      expect(err?.line).toBe(d.expectError.line);
      expect(err?.say).toMatch(/^Line \d+: /);
    }
    if (d.infinite) expect(p.frames.at(-1)?.kind).toBe('infinite');
  });
  it('Class 4 homework 1: 9 rounds, inner 4 each (j = 16, 8, 4, 2)', () => {
    const s = steps.find(({ l, step }) => l.id === 'class-04' && step.id === 'hw1')!;
    const { p } = plan(s.step);
    const last = p.frames.at(-1)!;
    expect(last.table).toMatchObject({ outer: 9, inner: 36, total: 45 });
    // Part 28: the row also keeps every value (allValues) and the value that ended it (j = 1)
    expect(last.table?.rows[0]).toEqual({ outer: '8', count: 4, values: ['16', '8', '4', '2'], allValues: ['16', '8', '4', '2'], end: '1', start: 1 });
  });
  it('Class 3.5 Q5: i stays 1 → the ∞ frame', () => {
    const s = steps.find(({ l, step }) => l.id === 'class-03-5' && step.id === 'q5')!;
    const { p } = plan(s.step);
    expect(p.frames.at(-1)?.say).toContain('**infinite loop**');
  });
  it('the runnable version marks only the changed lines', () => {
    expect([...changedLines('int a=1;\nprint(i);', 'int a=1;\nint i;\nprint(i);')]).toEqual([2]);
  });
});

describe('runnable version → notes lines', () => {
  it('maps matching, changed and added lines', async () => {
    const { mapRunAsLines } = await import('./codeRun');
    const notes = 'void fun(int N){\n    int s=0;\n    for(int i=1; i<=N; i=i+2){\n        s=s+i;\n    }\n    print(i);\n}';
    const runAs = 'void fun(int N){\n    int s=0;\n    int i;\n    for(i=1; i<=N; i=i+2){\n        s=s+i;\n    }\n    print(i);\n}';
    expect(mapRunAsLines(notes, runAs)).toEqual([1, 2, null, 3, 4, 5, 6, 7]);
    expect(mapRunAsLines('for(int i=1; i<2^N; i++){\n  x++;\n}', 'for(int i=1; i<pow(2,N); i++){\n  x++;\n}')).toEqual([1, 2, 3]);
  });
});
