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
    const prompt = systemPrompt('Notebook AI');
    expect(prompt.startsWith('You are Notebook AI, an AI study helper')).toBe(true);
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

describe('ask about a selection, my code, or an error', () => {
  const base = { question: 'Explain this part:', lessonId: 'class-01', stepNumber: 20, history: [] };
  const section = (context: string, title: string) => {
    const start = context.indexOf(title);
    if (start < 0) return '';
    const next = context.indexOf('\n\n', start);
    return context.slice(start, next < 0 ? undefined : next);
  };

  it('a notes-code selection must be in the step\'s code (spaces do not matter)', () => {
    expect(validateAskInput({ ...base, selection: { text: 'if(i==N/i){   c=c+1; }', source: 'notes-code' } }, lessons).ok).toBe(true);
    const bad = validateAskInput({ ...base, selection: { text: 'while(true){ hack(); }', source: 'notes-code' } }, lessons);
    expect(bad).toEqual({ ok: false, error: "The selected text is not part of this step's code." });
    // a step without code
    expect(validateAskInput({ ...base, stepNumber: 1, selection: { text: 'int', source: 'notes-code' } }, lessons).ok).toBe(false);
  });

  it('limits: selection 600, code 4,000, error 500', () => {
    expect(validateAskInput({ ...base, selection: { text: 'x'.repeat(601), source: 'notes-code' } }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...base, code: 'x'.repeat(4001) }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...base, code: 'int a;', error: 'x'.repeat(501) }, lessons).ok).toBe(false);
  });

  it('the standalone playground: lessonId "playground", step 0, code required', () => {
    expect(validateAskInput({ ...base, lessonId: 'playground', stepNumber: 0, code: 'int f(int N){ return N; }' }, lessons).ok).toBe(true);
    expect(validateAskInput({ ...base, lessonId: 'playground', stepNumber: 0 }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...base, lessonId: 'playground', stepNumber: 3, code: 'int a;' }, lessons).ok).toBe(false);
    const context = buildContext(lessons, 'playground', 0, { code: 'int f(int N){ return N; }' })!;
    expect(context).toContain("STUDENT'S CODE (written or edited by the student, NOT from the notes)");
    expect(context).not.toContain("MENTOR'S NOTES");
  });

  it("student code is never put in the MENTOR'S NOTES section", () => {
    const marker = 'int studentMarker = 424242;';
    const context = buildContext(lessons, 'class-01', 20, { code: `${marker}\nint f(int N){ return N; }`, error: 'Line 2: something' })!;
    expect(section(context, "MENTOR'S NOTES")).not.toContain('424242');
    expect(section(context, 'CODE (cpp')).not.toContain('424242');
    expect(section(context, "STUDENT'S CODE")).toContain(marker);
    expect(context.indexOf("STUDENT'S CODE")).toBeGreaterThan(context.indexOf("MENTOR'S NOTES"));
    expect(context).toContain('ERROR MESSAGE (from the playground, for the student\'s code):\nLine 2: something');
  });

  it('a notes-code selection gets its own section', () => {
    const context = buildContext(lessons, 'class-01', 20, { selection: { text: 'if(i==N/i){ c=c+1; }', source: 'notes-code' } })!;
    expect(context).toContain("SELECTED PART OF THE NOTES' CODE (the student selected this and asks about it):\n```cpp\nif(i==N/i){ c=c+1; }\n```");
  });

  it('long student code is trimmed around the selection first, never the notes', () => {
    const lines = Array.from({ length: 120 }, (_, k) => `    int v${k} = ${k}; // filler line ${k}`);
    lines[100] = '    int target = 777;';
    const code = lines.join('\n'); // ~4,000 characters
    const context = buildContext(lessons, 'class-01', 20, { code, selection: { text: 'int target = 777;', source: 'playground' } })!;
    expect(context.length).toBeLessThanOrEqual(CONTEXT_LIMIT);
    expect(section(context, "STUDENT'S CODE")).toContain('int target = 777;');
    expect(context).toContain('lines left out');
    const lesson = lessons.find((l) => l.id === 'class-01')!;
    for (const line of flattenSteps(lesson)[19]!.step.notes) expect(context).toContain(line);
  });

  it('the system prompt has the addition', () => {
    expect(systemPrompt('Notebook AI')).toContain("Their code is\nnot the mentor's code; never say the notes contain it.");
  });
});
