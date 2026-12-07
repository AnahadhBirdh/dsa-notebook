// A tiny message line to the Ask panel: anything on the page (a selection in a code panel, the
// playground's "Ask about my code / this error" buttons) can open the panel with something attached.

import type { AskAbout } from './AskAssistant';
import type { Attachment } from './chatStore';

export interface AskRequest {
  attachment: Attachment;
  /** The question to put in the box (editable), e.g. "Explain this part:". */
  question: string;
  /** Send at once (the playground buttons), if the privacy notice was already accepted. */
  send?: boolean;
  /** Ask about something else than the page (My Notes → Quiz me about the note's linked step). */
  about?: AskAbout;
  /** The helper's mode for this question (docs/PAGES_V2_5.md section 5). */
  mode?: AskMode;
}

/** Explain (the default), Hint only (never the full solution), Quiz me (3 questions). */
export type AskMode = 'explain' | 'hint' | 'quiz';

const bus = new EventTarget();

export function openAsk(request: AskRequest): void {
  bus.dispatchEvent(new CustomEvent<AskRequest>('ask', { detail: request }));
}

export function onAsk(listener: (request: AskRequest) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<AskRequest>).detail);
  bus.addEventListener('ask', handler);
  return () => bus.removeEventListener('ask', handler);
}
