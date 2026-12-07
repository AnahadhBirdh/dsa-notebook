// The one Gemini call, shared by the server (api/ask.ts, the app's key) and the browser ("Bring
// your own key", the student's key), so both use exactly the same context, system prompt,
// settings and link parser (docs/AI_ASSISTANT.md). No copies.
//
// This file does not import the Gemini SDK: the caller passes `ai.models` from `@google/genai`
// (the server imports it normally; the browser loads it only when a student uses their own key).

import { ASSISTANT_NAME } from '../config.js';
import type { Lesson } from '../types/lesson.js';
import { buildContext, enforceHint, parseLinks, systemPrompt, type AnswerLink, type AskInput } from './assistantContext.js';

export const TEMPERATURE = 0.3;
export const MAX_OUTPUT_TOKENS = 700;
export const TIMEOUT_MS = 20_000;

export interface GeminiContent {
  role: 'user' | 'model';
  parts: { text: string }[];
}

export interface GeminiRequest {
  model: string;
  contents: GeminiContent[];
  config: {
    systemInstruction: string;
    temperature: number;
    maxOutputTokens: number;
    abortSignal?: AbortSignal;
  };
}

/** The part of `new GoogleGenAI(...).models` we use. */
export interface GeminiModels {
  generateContent(request: GeminiRequest): Promise<{ text?: string | undefined }>;
}

/** Context message, then the history, then the question; the spec's system prompt and settings. */
export function geminiRequest(input: AskInput, context: string, model: string): GeminiRequest {
  return {
    model,
    contents: [
      { role: 'user', parts: [{ text: `Context for this question, from the lesson files:\n\n${context}` }] },
      ...input.history.map((turn): GeminiContent => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.text }] })),
      { role: 'user', parts: [{ text: input.question }] },
    ],
    config: {
      systemInstruction: systemPrompt(ASSISTANT_NAME, input.practice ? 'hint' : input.explain ? 'explain' : undefined, input.style),
      temperature: TEMPERATURE,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    },
  };
}

export class TimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'TimeoutError';
  }
}

/** Runs one request; gives up (and aborts it) after `timeoutMs`. Returns the trimmed answer text. */
export async function generateWithTimeout(models: GeminiModels, request: GeminiRequest, timeoutMs = TIMEOUT_MS): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);
  });
  try {
    const response = await Promise.race([
      models.generateContent({ ...request, config: { ...request.config, abortSignal: controller.signal } }),
      timeout,
    ]);
    return (response.text ?? '').trim();
  } finally {
    clearTimeout(timer);
  }
}

export interface AnsweredQuestion {
  answer: string;
  links: AnswerLink[];
}

/**
 * Builds the context for the step, asks Gemini and parses the step links. Returns null for an
 * empty answer. Throws Gemini's errors (see the helpers below).
 */
export async function answerQuestion(models: GeminiModels, lessons: readonly Lesson[], input: AskInput, model: string): Promise<AnsweredQuestion | null> {
  const context = buildContext(lessons, input.lessonId, input.stepNumber, input);
  if (context === null) throw new Error('Unknown lesson or step.');
  const raw = await generateWithTimeout(models, geminiRequest(input, context, model));
  // Hint only: never the full solution, whatever the model wrote (the app's key and the student's own)
  const answer = raw && (input.style === 'hint' || input.practice) ? enforceHint(raw) : raw;
  return answer ? { answer, links: parseLinks(answer, lessons) } : null;
}

// ---------- Errors ----------

export function errorStatus(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Quota used up (HTTP 429 / RESOURCE_EXHAUSTED). Never retried. */
export function isQuotaError(error: unknown): boolean {
  return errorStatus(error) === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message(error));
}

/** A wrong, disabled or restricted API key. */
export function isInvalidKeyError(error: unknown): boolean {
  const status = errorStatus(error);
  return status === 401 || status === 403 || /API[_ ]?KEY[_ ]?INVALID|API key not valid|API key expired|PERMISSION_DENIED/i.test(message(error));
}

/** The model id does not exist (or is not available for this key). */
export function isModelNotFoundError(error: unknown): boolean {
  return errorStatus(error) === 404 || /NOT_FOUND|is not found for API version|models\/[\w.-]+ is not found/i.test(message(error));
}
