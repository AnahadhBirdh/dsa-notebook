// What each variable of the current step means, from the section's glossary
// (src/data/lesson-context.json): shown under the variable tiles ("N · the input size").
import { createContext, useContext } from 'react';
import type { GlossaryEntry } from '../types/lesson';

export const GlossaryContext = createContext<readonly GlossaryEntry[]>([]);

export function useMeaning(name: string): string | undefined {
  const glossary = useContext(GlossaryContext);
  const key = name.trim();
  return glossary.find((g) => g.term === key)?.meaning ?? glossary.find((g) => g.term.toLowerCase() === key.toLowerCase())?.meaning;
}
