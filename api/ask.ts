// POST /api/ask: the AI assistant's backend (docs/AI_ASSISTANT.md). A Vercel serverless function
// (Node runtime). It is the ONLY place that knows the app's Gemini API key:
//   GEMINI_API_KEY, GEMINI_MODEL   server environment variables (Vercel settings / .env.local)
// The key is never sent to the browser and never logged.
//
//   405 anything but POST · 400 invalid input · 429 { reason: "slow-down" } (our own per-IP limit)
//   200 { answer, links }  or  200 { fallback: true, reason: "quota" | "unavailable" }
//
// The lesson context is built HERE from src/lessons/*.json: the browser sends only ids.
// The Gemini call itself (context, system prompt, settings, links) is shared with the browser's
// "Bring your own key" mode: src/lib/gemini.ts.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { practiceFinder, RateLimiter, validateAskInput, type FindPractice } from '../src/lib/assistantContext.js';
import { answerQuestion, errorStatus, isQuotaError, TimeoutError, type GeminiModels } from '../src/lib/gemini.js';
import type { Lesson } from '../src/types/lesson.js';

export { MAX_OUTPUT_TOKENS, TEMPERATURE, TIMEOUT_MS } from '../src/lib/gemini.js';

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

let practiceCache: FindPractice | undefined;

/** The practice question bank (for "Ask Notebook AI for a hint"): read once per function instance. */
export function loadServerPractice(lessons: Lesson[]): FindPractice {
  if (practiceCache) return practiceCache;
  const dir = join(process.cwd(), 'src', 'practice');
  let files: Parameters<typeof practiceFinder>[0];
  try {
    files = readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Parameters<typeof practiceFinder>[0][number]);
  } catch {
    files = [];
  }
  practiceCache = practiceFinder(files, lessons);
  return practiceCache;
}

// ---------- Handler ----------

const limiter = new RateLimiter();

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
  const checked = validateAskInput(parseBody(req.body), lessons, loadServerPractice(lessons));
  if ('error' in checked) {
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

  try {
    const models = new GoogleGenAI({ apiKey }).models as unknown as GeminiModels;
    const result = await answerQuestion(models, lessons, input, model);
    if (!result) {
      res.status(200).json({ fallback: true, reason: 'unavailable' });
      return;
    }
    res.status(200).json(result);
  } catch (error) {
    const quota = isQuotaError(error);
    // Log only the kind of failure: never the key, the question or the context.
    const status = errorStatus(error);
    console.error(`ask: Gemini ${quota ? 'quota' : error instanceof TimeoutError ? 'timeout' : 'error'}${status !== undefined ? ` (HTTP ${status})` : ''}`);
    res.status(200).json({ fallback: true, reason: quota ? 'quota' : 'unavailable' });
  }
}
