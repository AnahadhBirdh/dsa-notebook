// The shared settings (theme + Notes only) every component can read with useSettings().
import { createContext, useContext } from 'react';

export type Theme = 'light' | 'dark';

export interface Settings {
  /** The theme currently shown. */
  theme: Theme;
  toggleTheme: () => void;
  /** When true, all `extra` content is hidden (class notes only). */
  notesOnly: boolean;
  setNotesOnly: (value: boolean) => void;
}

export const SettingsContext = createContext<Settings | null>(null);

export function useSettings(): Settings {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error('useSettings must be used inside <SettingsProvider>');
  return settings;
}
