// What the AI helper is about, on every page (docs/PAGES_V2_5.md sections 0 and 5). The helper is
// one panel for the whole app (AppShell); a page says what a question from it is about with
// useProvideAskAbout. A page that says nothing gets the general course context.
import { useEffect, useSyncExternalStore } from 'react';
import type { AskAbout } from '../components/assistant/AskAssistant';
import type { Attachment } from '../components/assistant/chatStore';
import { APP_LESSON } from './assistantContext';

export interface AskPage {
  about: AskAbout;
  /** Attached to every question (the playground: the student's code). */
  attachment?: () => Attachment;
}

export const GENERAL_ABOUT: AskAbout = { lessonId: APP_LESSON, stepNumber: 0, label: 'The course', chip: 'About: the course', conversation: 'app' };

let current: { owner: number; page: AskPage } | null = null;
let next = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => current?.page ?? null;

export function useAskPage(): AskPage | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** A page says what the helper is about while it is shown. */
export function useProvideAskAbout(page: AskPage | null) {
  useEffect(() => {
    if (!page) return;
    const owner = next++;
    current = { owner, page };
    emit();
    return () => {
      if (current?.owner === owner) {
        current = null;
        emit();
      }
    };
  }, [page]);
}
