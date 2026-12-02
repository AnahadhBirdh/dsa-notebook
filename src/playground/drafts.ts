// Playground drafts: the student's edited code, saved per lesson step (or one scratch draft for the
// standalone page) in localStorage. Always wrapped in try/catch (src/lib/storage.ts).

import { readStorage } from '../lib/storage';

const PREFIX = 'dsa-notebook:playground-draft:';

export const draftKey = (lessonId: string | null, stepNumber: number | null) =>
  lessonId && stepNumber ? `${PREFIX}${lessonId}:${stepNumber}` : `${PREFIX}scratch`;

export function loadDraft(key: string): string | null {
  return readStorage(key);
}

export function saveDraft(key: string, code: string): void {
  try {
    window.localStorage.setItem(key, code);
  } catch {
    // not remembered: fine
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** The standalone playground's starting code (a playground example, not from the notes). */
export const TEMPLATE = `// Your own experiment: change the code, then press Run.
int fun(int N){
    int c = 0;
    for(int i=1; i<=N; i++){
        c++;
    }
    return c;
}
`;
