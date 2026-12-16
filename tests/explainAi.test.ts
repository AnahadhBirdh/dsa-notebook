// "Explain my code", In plain words (docs/EXPLAIN_MY_CODE.md 8): mode "explain" on /api/ask sends the
// code and the facts the app computed; the system prompt gets the explain rules (facts only, 3-6
// sentences). The facts are built from a real explanation.
import { describe, expect, it } from 'vitest';
import { loadServerLessons } from '../api/ask';
import { buildContext, EXPLAIN_FACTS_LIMIT, systemPrompt, validateAskInput } from '../src/lib/assistantContext';
import { buildExplanation, explainFacts } from '../src/lib/explain/explain';
import { explainJob } from '../src/playground/explainJob';
import { parseProgram } from '../src/playground/parser';
import { askQuestion } from '../src/lib/ownKeyClient';

const lessons = loadServerLessons();
const code = 'int countFactors(int N){\n    int c=0;\n    for(int i=1; i*i<=N; i++){\n        if(N%i==0){\n            if(i==N/i){ c=c+1; }\n            else{ c=c+2; }\n        }\n    }\n    return c;\n}';
const out = explainJob({ source: code, entry: 'countFactors', args: { N: '36' } });
const explanation = buildExplanation(parseProgram(code), 'countFactors', out.run, out.analysis);
const facts = explanation ? explainFacts(explanation) : '';

describe('explain mode', () => {
  it('the facts come from the run and the analyzer', () => {
    expect(facts).toContain('TIME: O(√N) ✓');
    expect(facts).toContain('returned 9');
    expect(facts).toContain('line 3 ran 6 times');
    expect(facts).toContain('Loop up to √N (sqrt-bound)');
    expect(facts.length).toBeLessThanOrEqual(EXPLAIN_FACTS_LIMIT);
  });
  it('is accepted from the playground with code and facts, and the facts go into the context', () => {
    const r = validateAskInput({ question: 'Please explain my code in plain words.', lessonId: 'playground', stepNumber: 0, history: [], code, mode: 'explain', facts }, lessons);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const context = buildContext(lessons, r.value.lessonId, r.value.stepNumber, r.value) ?? '';
    expect(context).toContain('FACTS COMPUTED BY THE APP');
    expect(context).toContain('TIME: O(√N)');
    expect(context).toContain("STUDENT'S CODE");
  });
  it('rejects missing or too long facts, a lesson id, and missing code', () => {
    const base = { question: 'x', lessonId: 'playground', stepNumber: 0, history: [], code, mode: 'explain' };
    expect(validateAskInput({ ...base }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...base, facts: 'x'.repeat(EXPLAIN_FACTS_LIMIT + 1) }, lessons).ok).toBe(false);
    expect(validateAskInput({ ...base, facts, lessonId: 'class-01', stepNumber: 1 }, lessons).ok).toBe(false);
    expect(validateAskInput({ question: 'x', lessonId: 'playground', stepNumber: 0, history: [], mode: 'explain', facts }, lessons).ok).toBe(false);
  });
  it('the explain rules are in the system prompt only in explain mode', () => {
    expect(systemPrompt('Notebook AI', 'explain')).toMatch(/Use only the facts given/);
    expect(systemPrompt('Notebook AI', 'explain')).toMatch(/3-6 short sentences/);
    expect(systemPrompt('Notebook AI')).not.toMatch(/Use only the facts given/);
    expect(systemPrompt('Notebook AI', 'hint')).not.toMatch(/Use only the facts given/);
  });
  it('the browser sends only mode, facts and code (never a key) to /api/ask', async () => {
    let sent: unknown = null;
    const fetchImpl = (async (_url: string, init: { body: string }) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ answer: 'ok', links: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await askQuestion({ question: 'q', lessonId: 'playground', stepNumber: 0, history: [], code, mode: 'explain', facts }, null, { lessons, fetchImpl });
    expect(r.kind).toBe('answer');
    expect(sent).toEqual({ question: 'q', lessonId: 'playground', stepNumber: 0, history: [], code, mode: 'explain', facts });
  });
});
