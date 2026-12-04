// How an output question's code runs (docs/PRACTICE.md): a whole program runs `main`; C code
// (printf, <stdio.h>) runs as C (Class 6.5's output questions are C programs).

import { detectLanguage, type LangId } from '../../lang';

export function outputRunOptions(code: string): { lang: LangId; entry?: string } {
  const lang = detectLanguage(code) ?? 'cpp';
  return /\bint\s+main\s*\(/.test(code) ? { lang, entry: 'main' } : { lang };
}
