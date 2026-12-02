// "Bring your own key": where the key is stored, and that it never goes to /api/ask.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GEMINI_MODEL, STORAGE_KEYS } from '../config';
import type { Lesson } from '../types/lesson';
import { geminiRequest, type GeminiModels, type GeminiRequest } from './gemini';
import { buildContext } from './assistantContext';
import { loadOwnKey, removeOwnKey, saveOwnKey } from './ownKey';
import { askQuestion, askWithOwnKey, OWN_KEY_TEXT, testOwnKey } from './ownKeyClient';

const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' })).sort(
  (a, b) => a.classNumber - b.classNumber,
);

const KEY = 'AIzaSECRET-test-key-123';

/** A Storage that records every write. */
class MemoryStorage implements Storage {
  data = new Map<string, string>();
  writes: [string, string][] = [];
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  setItem(k: string, v: string) {
    this.writes.push([k, v]);
    this.data.set(k, v);
  }
}

let local: MemoryStorage;
let session: MemoryStorage;
beforeEach(() => {
  local = new MemoryStorage();
  session = new MemoryStorage();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('storage', () => {
  it('remember off → sessionStorage only, nothing written to localStorage', () => {
    expect(saveOwnKey({ key: KEY, model: DEFAULT_GEMINI_MODEL, remember: false })).toBe(true);
    expect(local.writes).toEqual([]);
    expect(local.length).toBe(0);
    expect(session.getItem(STORAGE_KEYS.ownGeminiKey)).toContain(KEY);
    expect(loadOwnKey()).toEqual({ key: KEY, model: DEFAULT_GEMINI_MODEL, remember: false });
  });

  it('remember on → localStorage, and the session copy is removed', () => {
    saveOwnKey({ key: KEY, model: 'm1', remember: false });
    saveOwnKey({ key: KEY, model: 'm2', remember: true });
    expect(session.getItem(STORAGE_KEYS.ownGeminiKey)).toBeNull();
    expect(local.getItem(STORAGE_KEYS.ownGeminiKey)).toContain(KEY);
    expect(loadOwnKey()).toEqual({ key: KEY, model: 'm2', remember: true });
  });

  it('turning remember off again removes the localStorage copy', () => {
    saveOwnKey({ key: KEY, model: 'm', remember: true });
    saveOwnKey({ key: KEY, model: 'm', remember: false });
    expect(local.getItem(STORAGE_KEYS.ownGeminiKey)).toBeNull();
  });

  it('"Remove my key" clears both storages', () => {
    local.setItem(STORAGE_KEYS.ownGeminiKey, JSON.stringify({ key: KEY, model: 'm' }));
    session.setItem(STORAGE_KEYS.ownGeminiKey, JSON.stringify({ key: KEY, model: 'm' }));
    removeOwnKey();
    expect(local.getItem(STORAGE_KEYS.ownGeminiKey)).toBeNull();
    expect(session.getItem(STORAGE_KEYS.ownGeminiKey)).toBeNull();
    expect(loadOwnKey()).toBeNull();
  });

  it('blocked storage does not crash', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(saveOwnKey({ key: KEY, model: 'm', remember: false })).toBe(false);
    expect(loadOwnKey()).toBeNull();
    expect(() => removeOwnKey()).not.toThrow();
  });

  it('an empty model falls back to the default', () => {
    saveOwnKey({ key: KEY, model: '  ', remember: false });
    expect(loadOwnKey()?.model).toBe(DEFAULT_GEMINI_MODEL);
  });
});

const body = { question: 'Explain this step simply', lessonId: 'class-01', stepNumber: 20, history: [] };

function fakeModels(reply: () => Promise<{ text?: string }>) {
  const calls: GeminiRequest[] = [];
  const models: GeminiModels = {
    generateContent: (request) => {
      calls.push(request);
      return reply();
    },
  };
  const factory = vi.fn(async (apiKey: string) => {
    expect(apiKey).toBe(KEY);
    return models;
  });
  return { calls, factory };
}

describe('the key never goes to /api/ask', () => {
  it('with an own key: Gemini is called directly, /api/ask is not called at all', async () => {
    const fetchMock = vi.fn(async () => new Response('{}'));
    const { calls, factory } = fakeModels(async () => ({ text: 'See (Class 1 · step 17).' }));
    const result = await askQuestion(body, { key: KEY, model: 'my-model', remember: false }, { lessons, makeModels: factory, fetchImpl: fetchMock });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(calls[0]?.model).toBe('my-model');
    expect(result).toEqual({
      kind: 'answer',
      answer: 'See (Class 1 · step 17).',
      links: [{ lessonId: 'class-01', stepNumber: 17, label: 'Class 1 · step 17' }],
    });
  });

  it('without an own key: /api/ask gets ids + question + history only', async () => {
    saveOwnKey({ key: KEY, model: 'm', remember: true }); // a key exists in storage, but is not used
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ answer: 'ok', links: [] })));
    await askQuestion({ ...body }, null, { lessons, fetchImpl: fetchMock as unknown as typeof fetch });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/ask');
    const sent = String(init?.body);
    expect(sent).not.toContain(KEY);
    expect(JSON.stringify(init?.headers ?? {})).not.toContain(KEY);
    expect(Object.keys(JSON.parse(sent)).sort()).toEqual(['history', 'lessonId', 'question', 'stepNumber']);
  });

  it('extra fields on the body (even a key) are not forwarded to /api/ask', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ answer: 'ok', links: [] })));
    const sneaky = { ...body, apiKey: KEY } as typeof body;
    await askQuestion(sneaky, null, { lessons, fetchImpl: fetchMock as unknown as typeof fetch });
    expect(String(fetchMock.mock.calls[0]![1]?.body)).not.toContain(KEY);
  });
});

describe('own key uses the same request as the server', () => {
  it('same context, system prompt and settings (shared code)', async () => {
    const { calls, factory } = fakeModels(async () => ({ text: 'ok' }));
    await askWithOwnKey(body, { key: KEY, model: 'm', remember: false }, lessons, factory);
    const expected = geminiRequest(body, buildContext(lessons, 'class-01', 20)!, 'm');
    const { abortSignal, ...config } = calls[0]!.config;
    expect(abortSignal).toBeInstanceOf(AbortSignal);
    expect({ ...calls[0], config }).toEqual(expected);
    expect(config.temperature).toBe(0.3);
    expect(config.maxOutputTokens).toBe(700);
  });

  it('errors: invalid key, own quota, unknown model, other', async () => {
    const own = { key: KEY, model: 'm', remember: false };
    const failWith = (status: number, message: string) => fakeModels(async () => Promise.reject(Object.assign(new Error(message), { status }))).factory;
    expect(await askWithOwnKey(body, own, lessons, failWith(400, 'API key not valid. Please pass a valid API key.'))).toEqual({ kind: 'invalid', message: OWN_KEY_TEXT.invalid });
    expect(await askWithOwnKey(body, own, lessons, failWith(429, 'RESOURCE_EXHAUSTED'))).toEqual({ kind: 'fallback', reason: 'own-quota' });
    expect(await askWithOwnKey(body, own, lessons, failWith(404, 'models/x is not found'))).toEqual({ kind: 'invalid', message: OWN_KEY_TEXT.model });
    expect(await askWithOwnKey(body, own, lessons, failWith(503, 'overloaded'))).toEqual({ kind: 'fallback', reason: 'unavailable' });
  });

  it('bad input is rejected before calling Gemini', async () => {
    const { factory } = fakeModels(async () => ({ text: 'ok' }));
    const result = await askWithOwnKey({ ...body, question: 'x'.repeat(501) }, { key: KEY, model: 'm', remember: false }, lessons, factory);
    expect(result.kind).toBe('invalid');
    expect(factory).not.toHaveBeenCalled();
  });

  it('"Test key"', async () => {
    expect(await testOwnKey(KEY, 'm', fakeModels(async () => ({ text: 'OK' })).factory)).toEqual({ ok: true, message: OWN_KEY_TEXT.works });
    const bad = fakeModels(async () => Promise.reject(Object.assign(new Error('API key not valid'), { status: 400 }))).factory;
    expect(await testOwnKey(KEY, 'm', bad)).toEqual({ ok: false, message: OWN_KEY_TEXT.invalid });
  });
});
