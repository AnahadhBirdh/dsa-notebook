// Holds the Notes only setting, saves it in localStorage, and shares it through SettingsContext.
// (The app has one look, the light notebook theme: there is no dark mode.)
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEYS } from '../../config';
import { readStorage, writeStorage } from '../storage';
import { SettingsContext, type Settings } from './settingsContext';

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [notesOnly, setNotesOnlyState] = useState<boolean>(() => readStorage(STORAGE_KEYS.notesOnly) === 'true');

  const setNotesOnly = useCallback((value: boolean) => {
    setNotesOnlyState(value);
    writeStorage(STORAGE_KEYS.notesOnly, String(value));
  }, []);

  const value = useMemo<Settings>(() => ({ notesOnly, setNotesOnly }), [notesOnly, setNotesOnly]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
