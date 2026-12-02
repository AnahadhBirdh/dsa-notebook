// api/ask.ts with the Gemini client mocked: no real API calls.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSISTANT_NAME } from '../src/config';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const { default: handler } = await import('../api/ask');

interface Sent {
  status: number;
  body: unknown;
  headers: Record<string, string>;
}

let ipCounter = 0;
async function call(body: unknown, method = 'POST', ip = `10.0.0.${++ipCounter}`): Promise<Sent> {
  const sent: Sent = { status: 0, body: undefined, headers: {} };
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(value: unknown) {
      sent.body = value;
    },
    setHeader(name: string, value: string) {
      sent.headers[name] = value;
    },
  };
  await handler({ method, body, headers: { 'x-forwarded-for': ip } }, res);
  return sent;
}

const good = { question: 'Explain this step simply', lessonId: 'class-01', stepNumber: 20, history: [] };

beforeEach(() => {
  generateContent.mockReset();
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
});

describe('POST /api/ask', () => {
  it('only accepts POST', async () => {
    const sent = await call(undefined, 'GET');
    expect(sent.status).toBe(405);
    expect(sent.headers.Allow).toBe('POST');
  });

  it('a 501-character question → 400', async () => {
    expect((await call({ ...good, question: 'x'.repeat(501) })).status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('unknown lesson → 400', async () => {
    expect((await call({ ...good, lessonId: 'class-42' })).status).toBe(400);
  });

  it('answers with links that really exist', async () => {
    generateContent.mockResolvedValue({ text: 'Look at (Class 1 · step 20) and (Class 9 · step 99).' });
    const sent = await call(good);
    expect(sent.status).toBe(200);
    expect(sent.body).toEqual({
      answer: 'Look at (Class 1 · step 20) and (Class 9 · step 99).',
      links: [{ lessonId: 'class-01', stepNumber: 20, label: 'Class 1 · step 20' }],
    });
    // The server built the context, with the spec's settings.
    const request = generateContent.mock.calls[0]![0] as {
      model: string;
      contents: { role: string; parts: { text: string }[] }[];
      config: { temperature: number; maxOutputTokens: number; systemInstruction: string };
    };
    expect(request.model).toBe('test-model');
    expect(request.config.temperature).toBe(0.3);
    expect(request.config.maxOutputTokens).toBe(700);
    expect(request.config.systemInstruction).toContain(`You are ${ASSISTANT_NAME}, an AI study helper`);
    expect(request.contents[0]!.parts[0]!.text).toContain('factor-scan, N = 36');
    expect(request.contents.at(-1)!.parts[0]!.text).toBe('Explain this step simply');
  });

  it('sends the history with Gemini roles', async () => {
    generateContent.mockResolvedValue({ text: 'ok' });
    await call({ ...good, history: [{ role: 'user', text: 'q1' }, { role: 'assistant', text: 'a1' }] });
    const request = generateContent.mock.calls[0]![0] as { contents: { role: string }[] };
    expect(request.contents.map((c) => c.role)).toEqual(['user', 'user', 'model', 'user']);
  });

  it('a 429 from Gemini → fallback quota (no retry)', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }));
    const sent = await call(good);
    expect(sent.body).toEqual({ fallback: true, reason: 'quota' });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('other failures → fallback unavailable', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('Internal'), { status: 500 }));
    expect((await call(good)).body).toEqual({ fallback: true, reason: 'unavailable' });
  });

  it('no API key configured → fallback unavailable, Gemini not called', async () => {
    delete process.env.GEMINI_API_KEY;
    expect((await call(good)).body).toEqual({ fallback: true, reason: 'unavailable' });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('a 20 s timeout → fallback unavailable', async () => {
    vi.useFakeTimers();
    try {
      generateContent.mockReturnValue(new Promise(() => {}));
      const pending = call(good);
      await vi.advanceTimersByTimeAsync(20_000);
      expect((await pending).body).toEqual({ fallback: true, reason: 'unavailable' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('our own limit: the 9th question in 10 minutes → 429 slow-down', async () => {
    generateContent.mockResolvedValue({ text: 'ok' });
    for (let i = 0; i < 8; i++) expect((await call(good, 'POST', '192.168.1.1')).status).toBe(200);
    const ninth = await call(good, 'POST', '192.168.1.1');
    expect(ninth.status).toBe(429);
    expect(ninth.body).toEqual({ reason: 'slow-down' });
  });
});
