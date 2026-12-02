// POST /api/ask: the AI assistant's backend (docs/AI_ASSISTANT.md). A Vercel serverless function
// (Node runtime). It is the ONLY place that knows the Gemini API key:
//   GEMINI_API_KEY, GEMINI_MODEL   server environment variables (Vercel settings / .env.local)
// The key is never sent to the browser and never logged.
//
//   405 anything but POST · 400 invalid input · 429 { reason: "slow-down" } (our own per-IP limit)
//   200 { answer, links }  or  200 { fallback: true, reason: "quota" | "unavailable" }
//
// The lesson context is built HERE from src/lessons/*.json: the browser sends only ids.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { ASSISTANT_NAME } from '../src/config.js';
import {
  buildContext,
  parseLinks,
  RateLimiter,
  systemPrompt,
  validateAskInput,
  type AskInput,
} from '../src/lib/assistantContext.js';
import type { Lesson } from '../src/types/lesson';

export const TIMEOUT_MS = 20_000;
export const TEMPERATURE = 0.3;
export const MAX_OUTPUT_TOKENS = 700;

// ---------- Minimal request / response shapes (Vercel's Node helpers) ----------

export interface AskRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface AskResponse {
  status(code: number): AskResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

// ---------- Lessons (read once per function instance) ----------

let lessonCache: Lesson[] | undefined;

/** Reads every lesson file. They were validated at build time (`npm run check:lessons`). */
export function loadServerLessons(): Lesson[] {
  if (lessonCache) return lessonCache;
  const dir = join(process.cwd(), 'src', 'lessons');
  lessonCache = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Lesson)
    .sort((a, b) => a.classNumber - b.classNumber);
  return lessonCache;
}

// ---------- Gemini ----------

const limiter = new RateLimiter();

class TimeoutError extends Error {}

/** Quota exhausted (HTTP 429 / RESOURCE_EXHAUSTED): no retry, the app shows the notes search. */
export function isQuotaError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const message = error instanceof Error ? error.message : String(error);
  return status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message);
}

async function askGemini(input: AskInput, context: string, apiKey: string, model: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError('timeout'));
    }, TIMEOUT_MS);
  });
  try {
    const request = ai.models.generateContent({
      model,
      contents: [
        { role: 'user', parts: [{ text: `Context for this question, from the lesson files:\n\n${context}` }] },
        ...input.history.map((turn) => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.text }] })),
        { role: 'user', parts: [{ text: input.question }] },
      ],
      config: {
        systemInstruction: systemPrompt(ASSISTANT_NAME),
        temperature: TEMPERATURE,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        abortSignal: controller.signal,
      },
    });
    const response = await Promise.race([request, timeout]);
    return (response.text ?? '').trim();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Handler ----------

function clientIp(req: AskRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  const real = req.headers['x-real-ip'];
  return first || (Array.isArray(real) ? real[0] : real) || req.socket?.remoteAddress || 'unknown';
}

function parseBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

export default async function handler(req: AskRequest, res: AskResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Use POST.' });
    return;
  }

  const lessons = loadServerLessons();
  const checked = validateAskInput(parseBody(req.body), lessons);
  if (!checked.ok) {
    res.status(400).json({ error: checked.error });
    return;
  }
  const input = checked.value;

  if (!limiter.allow(clientIp(req))) {
    res.status(429).json({ reason: 'slow-down' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
    console.error('ask: GEMINI_API_KEY or GEMINI_MODEL is not set');
    res.status(200).json({ fallback: true, reason: 'unavailable' });
    return;
  }

  const context = buildContext(lessons, input.lessonId, input.stepNumber);
  if (context === null) {
    res.status(400).json({ error: 'Unknown lesson or step.' });
    return;
  }

  try {
    const answer = await askGemini(input, context, apiKey, model);
    if (!answer) {
      res.status(200).json({ fallback: true, reason: 'unavailable' });
      return;
    }
    res.status(200).json({ answer, links: parseLinks(answer, lessons) });
  } catch (error) {
    const quota = isQuotaError(error);
    // Log only the kind of failure: never the key, the question or the context.
    const status = (error as { status?: unknown } | null)?.status;
    console.error(`ask: Gemini ${quota ? 'quota' : error instanceof TimeoutError ? 'timeout' : 'error'}${typeof status === 'number' ? ` (HTTP ${status})` : ''}`);
    res.status(200).json({ fallback: true, reason: quota ? 'quota' : 'unavailable' });
  }
}
