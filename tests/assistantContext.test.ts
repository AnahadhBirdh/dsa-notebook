import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson } from '../src/types/lesson';
import { buildContext, CONTEXT_LIMIT, describeDiagram, parseLinks, RateLimiter, systemPrompt, validateAskInput } from '../src/lib/assistantContext';
import { flattenSteps } from '../src/lib/steps';

const dir = join(process.cwd(), 'src', 'lessons');
const lessons: Lesson[] = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Lesson)
  .sort((a, b) => a.classNumber - b.classNumber);

describe('buildContext', () => {
  it('class-01 step 20 has the notes, the code and the diagram line', () => {
    const lesson = lessons.find((l) => l.id === 'class-01') as Lesson;
    const step = flattenSteps(lesson)[19]!.step;
    const context = buildContext(lessons, 'class-01', 20)!;
    for (const line of step.notes) expect(context).toContain(line);
    expect(context).toContain(step.code!.content);
    expect(context).toContain('factor-scan, N = 36');
    expect(context).toContain("MENTOR'S NOTES");
    expect(context).toContain('(Class 1 · step 18)'); // nearby steps
    expect(context).toContain('ALL LESSONS');
  });

  it('every step stays under the limit and never drops a notes line', () => {
    for (const lesson of lessons) {
      for (const flat of flattenSteps(lesson)) {
        const context = buildContext(lessons, lesson.id, flat.number)!;
        expect(context.length, `${lesson.id} step ${flat.number}`).toBeLessThanOrEqual(CONTEXT_LIMIT);
        for (const line of flat.step.notes) expect(context).toContain(line);
      }
    }
  });

  it('cuts extra first when the context is too long', () => {
    const lesson = structuredClone(lessons.find((l) => l.id === 'class-01') as Lesson);
    const step = flattenSteps(lesson)[19]!.step;
    step.extra = Array.from({ length: 80 }, (_, i) => `Extra line number ${i} `.repeat(4));
    const context = buildContext([lesson], 'class-01', 20)!;
    expect(context.length).toBeLessThanOrEqual(CONTEXT_LIMIT);
    expect(context).toContain('Extra line number 0');
    expect(context).not.toContain('Extra line number 79');
    for (const line of step.notes) expect(context).toContain(line);
  });

  it('unknown lesson or step → null', () => {
    expect(buildContext(lessons, 'class-99', 1)).toBeNull();
    expect(buildContext(lessons, 'class-01', 999)).toBeNull();
  });
});

describe('describeDiagram', () => {
  it('puts N first and lists the main values', () => {
    expect(describeDiagram({ type: 'factor-scan', mode: 'pairs', n: 36 } as never)).toBe('factor-scan, N = 36, mode = pairs');
  });
});

describe('systemPrompt', () => {
  it('fills in the name', () => {
    const prompt = systemPrompt('Satya AI');
    expect(prompt.startsWith('You are Satya AI, an AI study helper')).toBe(true);
    expect(prompt).not.toContain('{NAME}');
  });
});

describe('validateAskInput', () => {
  const ok = { question: 'Why i*i <= N?', lessonId: 'class-01', stepNumber: 20, history: [] };
  it('accepts a good request', () => {
    expect(validateAskInput(ok, lessons).ok).toBe(true);
  });
  it('rejects bad requests', () => {
    expect(validateAskInput({ ...ok, question: 'x'.repeat(501) }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, question: 'x'.repeat(500) }, lessons).ok).toBe(true);
    expect(validateAskInput({ ...ok, question: '   ' }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, lessonId: 'class-99' }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, stepNumber: 0 }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, stepNumber: 25 }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, history: Array(7).fill({ role: 'user', text: 'hi' }) }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, history: [{ role: 'system', text: 'hi' }] }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...ok, history: [{ role: 'user', text: 'x'.repeat(1501) }] }, lessons).ok).toBe(false);
    expect(validateAskInput('nope', lessons).ok).toBe(false);
  });
});

describe('parseLinks', () => {
  it('keeps real steps only, once each', () => {
    const links = parseLinks('See (Class 1 · step 20) and (Class 9 · step 99), again (Class 1 · step 20), (Class 1 · step 99).', lessons);
    expect(links).toEqual([{ lessonId: 'class-01', stepNumber: 20, label: 'Class 1 · step 20' }]);
  });
});

describe('RateLimiter', () => {
  it('allows 8 per 10 minutes and 40 per day', () => {
    const limiter = new RateLimiter();
    const t0 = 1_000_000_000;
    for (let i = 0; i < 8; i++) expect(limiter.allow('ip', t0 + i)).toBe(true);
    expect(limiter.allow('ip', t0 + 9)).toBe(false);
    expect(limiter.allow('other', t0 + 9)).toBe(true);
    // 10 minutes later the short window is free again; the day limit still counts.
    let t = t0 + 10 * 60 * 1000;
    let allowed = 8;
    while (limiter.allow('ip', t)) {
      allowed++;
      t += 10 * 60 * 1000 / 8 + 1;
    }
    expect(allowed).toBe(40);
  });
});
