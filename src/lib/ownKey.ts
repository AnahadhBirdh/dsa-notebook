// "Bring your own key" storage (docs/AI_ASSISTANT.md): a student's own Gemini API key, kept ONLY in
// this browser, never sent to our server.
//
//   Remember OFF (default)  sessionStorage: gone when the tab is closed
//   Remember ON             localStorage: stays on this device until "Remove my key"
//
// Saving in one place removes it from the other, so there is only ever one copy. "Remove my key"
// clears both. Every access is wrapped in try/catch (storage can be blocked or full).

import { DEFAULT_GEMINI_MODEL, STORAGE_KEYS } from '../config';

export interface OwnKey {
  key: string;
  model: string;
  /** true = localStorage (this device), false = sessionStorage (this tab only). */
  remember: boolean;
}

type Area = 'localStorage' | 'sessionStorage';

function area(name: Area): Storage | null {
  try {
    return globalThis[name] ?? null;
  } catch {
    return null; // e.g. blocked cookies throw on access
  }
}

function read(name: Area): { key: string; model: string } | null {
  try {
    const raw = area(name)?.getItem(STORAGE_KEYS.ownGeminiKey);
    if (!raw) return null;
    const data = JSON.parse(raw) as { key?: unknown; model?: unknown };
    if (typeof data.key !== 'string' || data.key.trim() === '') return null;
    const model = typeof data.model === 'string' && data.model.trim() !== '' ? data.model.trim() : DEFAULT_GEMINI_MODEL;
    return { key: data.key.trim(), model };
  } catch {
    return null;
  }
}

function remove(name: Area): void {
  try {
    area(name)?.removeItem(STORAGE_KEYS.ownGeminiKey);
  } catch {
    // ignore
  }
}

/** The student's key, if one is saved (this tab first, then this device). */
export function loadOwnKey(): OwnKey | null {
  const session = read('sessionStorage');
  if (session) return { ...session, remember: false };
  const local = read('localStorage');
  return local ? { ...local, remember: true } : null;
}

/** Saves the key in ONE place (see the top of the file). Returns false if the browser refused. */
export function saveOwnKey(own: OwnKey): boolean {
  const value = JSON.stringify({ key: own.key.trim(), model: own.model.trim() || DEFAULT_GEMINI_MODEL });
  const target: Area = own.remember ? 'localStorage' : 'sessionStorage';
  remove(own.remember ? 'sessionStorage' : 'localStorage');
  try {
    const storage = area(target);
    if (!storage) return false;
    storage.setItem(STORAGE_KEYS.ownGeminiKey, value);
    return true;
  } catch {
    return false;
  }
}

/** "Remove my key": deletes it from both places. */
export function removeOwnKey(): void {
  remove('sessionStorage');
  remove('localStorage');
}
