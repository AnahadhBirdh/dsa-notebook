// The language the student writes in (docs/LANGUAGES.md "Choosing the language"): remembered in
// localStorage `dsa-notebook:lang:v1` (try/catch), shared by the Playground, Explain my code and
// Practice. A change in one tab or page reaches the others.

import { useCallback, useSyncExternalStore } from 'react';
import { STORAGE_KEYS } from '../config';
import { LANGS, type LangId } from '../lang';
import { readStorage, writeStorage } from './storage';

const listeners = new Set<() => void>();

export function loadLang(): LangId {
  try {
    const data = JSON.parse(readStorage(STORAGE_KEYS.lang) ?? 'null') as { version?: number; lang?: string } | null;
    const lang = data?.version === 1 ? data.lang : undefined;
    return LANGS.some((l) => l.id === lang && l.available) ? (lang as LangId) : 'cpp';
  } catch {
    return 'cpp';
  }
}

export function saveLang(lang: LangId): void {
  writeStorage(STORAGE_KEYS.lang, JSON.stringify({ version: 1, lang }));
  listeners.forEach((f) => f());
}

function subscribe(f: () => void): () => void {
  listeners.add(f);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEYS.lang) f();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(f);
    window.removeEventListener('storage', onStorage);
  };
}

/** The remembered language and a setter. */
export function useLangPref(): [LangId, (lang: LangId) => void] {
  const lang = useSyncExternalStore(subscribe, loadLang, () => 'cpp' as LangId);
  const set = useCallback((l: LangId) => saveLang(l), []);
  return [lang, set];
}

/** Does the code read input (so the Input box is shown)? */
export const readsInput = (code: string) => /\bscanf\s*\(|\bcin\s*>>|\bgetchar\s*\(|\binput\s*\(|\bScanner\b/.test(code);
