import { describe, expect, it, vi } from 'vitest';
import { askAssistant, type AskRequestBody } from './askClient';

const body: AskRequestBody = { question: 'Why?', lessonId: 'class-01', stepNumber: 20, history: [] };

const reply = (status: number, json: unknown) =>
  vi.fn(async () => new Response(json === undefined ? 'not json' : JSON.stringify(json), { status })) as unknown as typeof fetch;

describe('askAssistant', () => {
  it('answer with valid links only', async () => {
    const result = await askAssistant(body, reply(200, { answer: 'Hi', links: [{ lessonId: 'class-01', stepNumber: 17, label: 'Class 1 · step 17' }, { bad: 1 }] }));
    expect(result).toEqual({ kind: 'answer', answer: 'Hi', links: [{ lessonId: 'class-01', stepNumber: 17, label: 'Class 1 · step 17' }] });
  });

  it('fallback reasons', async () => {
    expect(await askAssistant(body, reply(200, { fallback: true, reason: 'quota' }))).toEqual({ kind: 'fallback', reason: 'quota' });
    expect(await askAssistant(body, reply(200, { fallback: true, reason: 'unavailable' }))).toEqual({ kind: 'fallback', reason: 'unavailable' });
    expect(await askAssistant(body, reply(404, undefined))).toEqual({ kind: 'fallback', reason: 'unavailable' });
    expect(await askAssistant(body, reply(500, { error: 'x' }))).toEqual({ kind: 'fallback', reason: 'unavailable' });
  });

  it('our rate limit and bad input', async () => {
    expect(await askAssistant(body, reply(429, { reason: 'slow-down' }))).toEqual({ kind: 'slow-down' });
    expect(await askAssistant(body, reply(400, { error: 'Too long.' }))).toEqual({ kind: 'invalid', message: 'Too long.' });
  });

  it('a network failure can be retried', async () => {
    const failing = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await askAssistant(body, failing)).toEqual({ kind: 'error' });
  });

  it('sends only ids, the question and the history', async () => {
    const fetchMock = reply(200, { answer: 'ok', links: [] });
    await askAssistant(body, fetchMock);
    const [url, init] = (fetchMock as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]!;
    expect(url).toBe('/api/ask');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(body);
  });
});
