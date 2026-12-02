// The shared settings every component can read with useSettings().
import { createContext, useContext } from 'react';

export interface Settings {
  /** When true, all `extra` content (and the guide layer) is hidden (class notes only). */
  notesOnly: boolean;
  setNotesOnly: (value: boolean) => void;
}

export const SettingsContext = createContext<Settings | null>(null);

export function useSettings(): Settings {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error('useSettings must be used inside <SettingsProvider>');
  return settings;
}
