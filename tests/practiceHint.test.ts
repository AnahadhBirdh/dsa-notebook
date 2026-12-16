// "Ask Notebook AI for a hint" (docs/PRACTICE.md): the server finds the question by its id and adds
// the hint rules; the solution and reference code never go to the AI.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadServerLessons, loadServerPractice } from '../api/ask';
import { buildContext, systemPrompt, validateAskInput } from '../src/lib/assistantContext';
import type { PracticeFile } from '../src/types/practice';

const lessons = loadServerLessons();
const find = loadServerPractice(lessons);
const q6 = (JSON.parse(readFileSync(join(process.cwd(), 'src/practice/class-01.json'), 'utf8')) as PracticeFile).questions.find((q) => q.id === 'c01-q6');

describe('hint mode', () => {
  it('accepts a known practice question and resolves its topics', () => {
    const r = validateAskInput({ question: 'one hint please', lessonId: 'class-01', stepNumber: 1, history: [], mode: 'hint', practiceId: 'c01-q6', code: 'int countFactors(int N){ return 0; }', verdict: 'Wrong answer' }, lessons, find);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.practice?.title).toBe(q6?.title);
    expect(r.value.practice?.topics.length).toBe(4);
    const context = buildContext(lessons, r.value.lessonId, r.value.stepNumber, r.value) ?? '';
    expect(context).toContain('PRACTICE QUESTION');
    expect(context).toContain('LAST VERDICT');
    // the reference solution is never sent
    expect(context).not.toContain(q6?.kind === 'code' ? q6.code.reference : 'never');
  });
  it('rejects an unknown question and a wrong mode', () => {
    expect(validateAskInput({ question: 'x', lessonId: 'class-01', stepNumber: 1, history: [], mode: 'hint', practiceId: 'nope' }, lessons, find).ok).toBe(false);
    expect(validateAskInput({ question: 'x', lessonId: 'class-01', stepNumber: 1, history: [], mode: 'solve', practiceId: 'c01-q6' }, lessons, find).ok).toBe(false);
  });
  it('the hint rules are in the system prompt only in hint mode', () => {
    expect(systemPrompt('Notebook AI', 'hint')).toMatch(/Never give the full solution or\s+full code/);
    expect(systemPrompt('Notebook AI')).not.toMatch(/Never give the full solution or\s+full code/);
  });
});
