// The Ask panel's call to POST /api/ask (docs/AI_ASSISTANT.md). It turns every outcome into one
// of a few results the panel knows how to show:
//   answer     the AI's answer + the step links the server checked
//   fallback   the AI can't answer (quota used up, unavailable, the device is offline, or no
//              backend, e.g. plain `npm run dev`): the panel shows "Search the notes" instead
//   slow-down  our own rate limit (HTTP 429)
//   invalid    the server rejected the input (HTTP 400)
//   error      the request itself failed (network): shown with "Try again"
// One request, no automatic retries.

import type { AnswerLink, AskExtras, HistoryTurn } from './assistantContext.js';

export interface AskRequestBody extends Omit<AskExtras, 'practice' | 'explain'> {
  /** hint: a hint on a practice question (the server looks the question up by its id).
   * explain: "Explain my code" in plain words, from the facts the app computed. */
  mode?: 'hint' | 'explain';
  /** The panel's chat mode: Hint only / Quiz me (none: Explain). */
  style?: 'hint' | 'quiz';
  practiceId?: string;
  verdict?: string;
  facts?: string;
  question: string;
  lessonId: string;
  stepNumber: number;
  history: HistoryTurn[];
}

/** quota = the shared (app) key's quota; own-quota = the student's own key's quota. */
export type FallbackReason = 'quota' | 'unavailable' | 'own-quota';

export type AskResult =
  | { kind: 'answer'; answer: string; links: AnswerLink[] }
  | { kind: 'fallback'; reason: FallbackReason }
  | { kind: 'slow-down' }
  | { kind: 'invalid'; message: string }
  | { kind: 'error' };

/** A little longer than the server's own 20 s Gemini timeout. */
const CLIENT_TIMEOUT_MS = 30_000;

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isLink(x: unknown): x is AnswerLink {
  return isRecord(x) && typeof x.lessonId === 'string' && typeof x.stepNumber === 'number' && typeof x.label === 'string';
}

export async function askAssistant(body: AskRequestBody, fetchImpl: typeof fetch = fetch): Promise<AskResult> {
  if (isOffline()) return { kind: 'fallback', reason: 'unavailable' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    // Offline → the notes search; a timeout → the AI is unavailable; otherwise let them retry.
    if (isOffline() || controller.signal.aborted) return { kind: 'fallback', reason: 'unavailable' };
    return { kind: 'error' };
  } finally {
    clearTimeout(timer);
  }

  const data: unknown = await response.json().catch(() => null);

  if (response.status === 429) return { kind: 'slow-down' };
  if (response.status === 400) {
    const message = isRecord(data) && typeof data.error === 'string' ? data.error : 'That question could not be sent.';
    return { kind: 'invalid', message };
  }
  if (response.ok && isRecord(data)) {
    if (typeof data.answer === 'string' && data.answer.trim() !== '') {
      const links = Array.isArray(data.links) ? data.links.filter(isLink) : [];
      return { kind: 'answer', answer: data.answer, links };
    }
    if (data.fallback === true) return { kind: 'fallback', reason: data.reason === 'quota' ? 'quota' : 'unavailable' };
  }
  // 404 (no backend), 5xx, or an unexpected reply: the AI can't answer right now.
  return { kind: 'fallback', reason: 'unavailable' };
}
