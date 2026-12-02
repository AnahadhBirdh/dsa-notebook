// The Ask panel's conversation, kept per lesson IN MEMORY only (gone on reload; never stored or
// sent anywhere except the last few turns with the next question).

import { ASK_LIMITS } from '../../config';
import type { AnswerLink, AskExtras, HistoryTurn } from '../../lib/assistantContext';
import type { FallbackReason } from '../../lib/askClient';
import { loadLessons } from '../../lib/loadLessons';
import { buildSearchIndex, type SearchDoc } from '../../lib/search';

/** Where a question was asked (shown as "Context: …" in Review mode). */
export interface AskedAbout {
  lessonId: string;
  stepNumber: number;
  /** "Class 1 · step 20", or "Playground". */
  label: string;
}

/** What the question is about besides the step: a selection, the student's code, an error. */
export type Attachment = AskExtras;

export type ChatItem =
  | { id: number; kind: 'user'; text: string; about: AskedAbout; attachment?: Attachment }
  | { id: number; kind: 'answer'; text: string; links: AnswerLink[]; about: AskedAbout }
  | { id: number; kind: 'fallback'; reason: FallbackReason; query: string; about: AskedAbout }
  | { id: number; kind: 'notice'; text: string }
  /** `userId`: the question's bubble, replaced when the reader presses "Try again". */
  | { id: number; kind: 'error'; retry: { question: string; about: AskedAbout; userId: number; attachment?: Attachment } };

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
