import { createContext } from 'react';
import type { GlossaryEntry } from '../types/lesson';

export const GlossaryContext = createContext<GlossaryEntry[]>([]);
