// "Bring your own key" calls (docs/AI_ASSISTANT.md): with a student's own key, the BROWSER calls
// Gemini directly, using the same shared code as the server (src/lib/gemini.ts: context, system
// prompt, settings, link parser). The key goes only to Google, never to /api/ask.
//
// `askQuestion` is the one entry point the Ask panel uses: own key → Gemini; no key → /api/ask.

import type { Lesson } from '../types/lesson';
import { validateAskInput, type FindPractice } from './assistantContext';
import { askAssistant, type AskRequestBody, type AskResult } from './askClient';
import { answerQuestion, isInvalidKeyError, isModelNotFoundError, isQuotaError, type GeminiModels } from './gemini';
import type { OwnKey } from './ownKey';

export const OWN_KEY_TEXT = {
  invalid: "That key didn't work. Check it in AI Studio.",
  quota: 'Your own free quota is used up for today.',
  model: 'That model id was not found. Check the model id in AI Studio.',
  works: 'Your key works.',
  network: "Couldn't reach Google. Check your connection and try again.",
} as const;

/** Makes the Gemini client for a key. Loaded on demand: most readers never need the SDK. */
export type ModelsFactory = (apiKey: string) => Promise<GeminiModels>;

export const loadGemini: ModelsFactory = async (apiKey) => {
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI({ apiKey }).models as unknown as GeminiModels;
};

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Asks Gemini with the student's key. Same results as /api/ask, plus own-key errors. */
export async function askWithOwnKey(body: AskRequestBody, own: OwnKey, lessons: readonly Lesson[], makeModels: ModelsFactory = loadGemini, findPractice?: FindPractice): Promise<AskResult> {
  const checked = validateAskInput(body, lessons, findPractice);
  if ('error' in checked) return { kind: 'invalid', message: checked.error };
  if (isOffline()) return { kind: 'fallback', reason: 'unavailable' };
  try {
    const result = await answerQuestion(await makeModels(own.key), lessons, checked.value, own.model);
    return result ? { kind: 'answer', ...result } : { kind: 'fallback', reason: 'unavailable' };
  } catch (error) {
    if (isQuotaError(error)) return { kind: 'fallback', reason: 'own-quota' };
    if (isInvalidKeyError(error)) return { kind: 'invalid', message: OWN_KEY_TEXT.invalid };
    if (isModelNotFoundError(error)) return { kind: 'invalid', message: OWN_KEY_TEXT.model };
    return { kind: 'fallback', reason: 'unavailable' };
  }
}

export interface AskDeps {
  lessons: readonly Lesson[];
  /** Practice questions (for hints). */
  findPractice?: FindPractice;
  makeModels?: ModelsFactory;
  fetchImpl?: typeof fetch;
}

/**
 * The Ask panel's one way to ask: with the student's own key straight to Google; otherwise
 * /api/ask (the app's key). The request to /api/ask is built from `body` only, never from `own`.
 */
export function askQuestion(body: AskRequestBody, own: OwnKey | null, deps: AskDeps): Promise<AskResult> {
  if (own) return askWithOwnKey(body, own, deps.lessons, deps.makeModels, deps.findPractice);
  // Built field by field: only these go to /api/ask (never the student's key).
  const request: AskRequestBody = { question: body.question, lessonId: body.lessonId, stepNumber: body.stepNumber, history: body.history };
  if (body.selection) request.selection = { text: body.selection.text, source: body.selection.source };
  if (body.code !== undefined) request.code = body.code;
  if (body.error !== undefined) request.error = body.error;
  if (body.style === 'hint' || body.style === 'quiz') request.style = body.style;
  if (body.mode === 'hint') {
    request.mode = 'hint';
    request.practiceId = body.practiceId;
    if (body.verdict !== undefined) request.verdict = body.verdict;
  }
  if (body.mode === 'explain') {
    request.mode = 'explain';
    request.facts = body.facts;
  }
  return askAssistant(request, deps.fetchImpl);
}

/** "Test key": one tiny request with this key and model. */
export async function testOwnKey(key: string, model: string, makeModels: ModelsFactory = loadGemini): Promise<{ ok: boolean; message: string }> {
  if (isOffline()) return { ok: false, message: OWN_KEY_TEXT.network };
  try {
    const models = await makeModels(key.trim());
    await models.generateContent({
      model: model.trim(),
      contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
      config: { systemInstruction: 'You are a connection test.', temperature: 0, maxOutputTokens: 20 },
    });
    return { ok: true, message: OWN_KEY_TEXT.works };
  } catch (error) {
    if (isQuotaError(error)) return { ok: false, message: OWN_KEY_TEXT.quota };
    if (isInvalidKeyError(error)) return { ok: false, message: OWN_KEY_TEXT.invalid };
    if (isModelNotFoundError(error)) return { ok: false, message: OWN_KEY_TEXT.model };
    // A key in the wrong format makes Google answer 400 "API key not valid" (caught above);
    // anything else here is most likely the network.
    return { ok: false, message: OWN_KEY_TEXT.network };
  }
}
