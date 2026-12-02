// Holds the theme and Notes only settings, saves them in localStorage, and shares them
// through SettingsContext.
//
// Theme rule: until the reader clicks the toggle, follow the system (light/dark) setting,
// and keep following it if it changes. After a click, the reader's choice is saved and wins.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEYS } from '../../config';
import { readStorage, writeStorage } from '../storage';
import { SettingsContext, type Settings, type Theme } from './settingsContext';

const darkQuery = '(prefers-color-scheme: dark)';

function systemTheme(): Theme {
  return window.matchMedia(darkQuery).matches ? 'dark' : 'light';
}

function savedTheme(): Theme | null {
  const value = readStorage(STORAGE_KEYS.theme);
  return value === 'light' || value === 'dark' ? value : null;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  // The reader's explicit choice (null = no choice yet, follow the system).
  const [chosenTheme, setChosenTheme] = useState<Theme | null>(savedTheme);
  const [system, setSystem] = useState<Theme>(systemTheme);
  const [notesOnly, setNotesOnlyState] = useState<boolean>(
    () => readStorage(STORAGE_KEYS.notesOnly) === 'true',
  );

  const theme = chosenTheme ?? system;

  // Follow changes of the system setting.
  useEffect(() => {
    const query = window.matchMedia(darkQuery);
    const onChange = () => setSystem(query.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Apply the theme to <html data-theme="..."> so tokens.css switches colors.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setChosenTheme(next);
    writeStorage(STORAGE_KEYS.theme, next);
  }, [theme]);

  const setNotesOnly = useCallback((value: boolean) => {
    setNotesOnlyState(value);
    writeStorage(STORAGE_KEYS.notesOnly, String(value));
  }, []);

  const value = useMemo<Settings>(
    () => ({ theme, toggleTheme, notesOnly, setNotesOnly }),
    [theme, toggleTheme, notesOnly, setNotesOnly],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
