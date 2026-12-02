// The Ask panel's conversation, kept per lesson IN MEMORY only (gone on reload; never stored or
// sent anywhere except the last few turns with the next question).

import { ASK_LIMITS } from '../../config';
import type { AnswerLink, HistoryTurn } from '../../lib/assistantContext';
import type { FallbackReason } from '../../lib/askClient';
import { loadLessons } from '../../lib/loadLessons';
import { buildSearchIndex, type SearchDoc } from '../../lib/search';

/** The step a question was asked on (shown as "Context: …" in Review mode). */
export interface AskedAbout {
  classNumber: number;
  stepNumber: number;
}

export type ChatItem =
  | { id: number; kind: 'user'; text: string; about: AskedAbout }
  | { id: number; kind: 'answer'; text: string; links: AnswerLink[]; about: AskedAbout }
  | { id: number; kind: 'fallback'; reason: FallbackReason; query: string; about: AskedAbout }
  | { id: number; kind: 'notice'; text: string }
  /** `userId`: the question's bubble, replaced when the reader presses "Try again". */
  | { id: number; kind: 'error'; retry: { question: string; about: AskedAbout; userId: number } };

const conversations = new Map<string, ChatItem[]>();
let lastId = 0;

export const nextItemId = () => ++lastId;

export function getConversation(lessonId: string): ChatItem[] {
  return conversations.get(lessonId) ?? [];
}

export function setConversation(lessonId: string, items: ChatItem[]): void {
  conversations.set(lessonId, items);
}

/** The last turns sent with a new question: questions and answers only, each cut to the limit. */
export function historyFor(items: readonly ChatItem[]): HistoryTurn[] {
  return items
    .filter((item): item is Extract<ChatItem, { kind: 'user' | 'answer' }> => item.kind === 'user' || item.kind === 'answer')
    .slice(-ASK_LIMITS.historyTurns)
    .map((item) => ({ role: item.kind === 'user' ? 'user' : 'assistant', text: item.text.slice(0, ASK_LIMITS.historyTurnChars) }));
}

let index: SearchDoc[] | undefined;

/** The notes search index over every valid lesson (built once). */
export function getSearchIndex(): SearchDoc[] {
  index ??= buildSearchIndex(loadLessons().lessons);
  return index;
}
