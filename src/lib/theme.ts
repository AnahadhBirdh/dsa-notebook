// The colour theme (docs/UI_V2_2.md section 1): light "paper" is the default; "night" is the
// optional dark theme. Remembered in localStorage (dsa-notebook:theme:v1) and set on <html> as
// data-theme; index.html applies it before the page draws, so there is no flash.
import { useSyncExternalStore } from 'react';
import { readStorage, writeStorage } from './storage';

export type Theme = 'light' | 'night';
export const THEME_KEY = 'dsa-notebook:theme:v1';

const listeners = new Set<() => void>();
const current = (): Theme => (document.documentElement.dataset.theme === 'night' ? 'night' : 'light');

export function setTheme(theme: Theme) {
  if (theme === 'night') document.documentElement.dataset.theme = 'night';
  else delete document.documentElement.dataset.theme;
  writeStorage(THEME_KEY, theme);
  listeners.forEach((l) => l());
}

/** Applies the remembered theme (index.html does it too, before React starts). */
export function applyStoredTheme() {
  if (readStorage(THEME_KEY) === 'night') document.documentElement.dataset.theme = 'night';
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    current,
    () => 'light',
  );
}
