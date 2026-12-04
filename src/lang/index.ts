// Languages (docs/LANGUAGES.md): one IR, a front end per language. Everything after parsing (the
// interpreter, trace, analyzer, Explain my code, the Practice judge) works on the IR only.

import { parseC } from './c';
import { parseProgram as parseCpp } from './cpp/parser';
import type { LangId, Program } from './ir';
import { unsupported } from '../playground/errors';
import { registerProgram } from '../analysis/roles';

export type { LangId } from './ir';

export interface LangInfo {
  id: LangId;
  /** "C++", "C" */
  name: string;
  /** Can the playground run it yet? */
  available: boolean;
  /** The CodeMirror / code block language tag. */
  tag: string;
}

export const LANGS: readonly LangInfo[] = [
  { id: 'cpp', name: 'C++', available: true, tag: 'cpp' },
  { id: 'c', name: 'C', available: true, tag: 'c' },
  { id: 'python', name: 'Python', available: false, tag: 'python' },
  { id: 'java', name: 'Java', available: false, tag: 'java' },
];

export const langName = (id: LangId) => LANGS.find((l) => l.id === id)?.name ?? id;

/** A lesson's code block language ("cpp", "c++", "c") → a language id. */
export function langOfTag(tag: string | undefined | null): LangId {
  const t = (tag ?? '').toLowerCase();
  if (t === 'c') return 'c';
  if (t === 'python' || t === 'py') return 'python';
  if (t === 'java') return 'java';
  return 'cpp';
}

/** Source → IR with the language's front end (C++ when not given). */
export function parseSource(source: string, lang: LangId = 'cpp'): Program {
  let program: Program;
  switch (lang) {
    case 'c':
      program = parseC(source);
      break;
    case 'cpp':
      program = parseCpp(source);
      break;
    default:
      throw unsupported(`${langName(lang)} (coming soon)`, 1);
  }
  registerProgram(program);
  return program;
}

/**
 * What language does pasted code look like? (docs/LANGUAGES.md: suggest, never switch silently.)
 * null: can't tell (most function-only code is valid in both C and C++).
 */
export function detectLanguage(source: string): LangId | null {
  const s = source;
  if (/^\s*#\s*include\s*<(iostream|bits\/stdc\+\+\.h|vector|string|algorithm)>/m.test(s) || /\b(cout|cin)\s*(<<|>>)/.test(s) || /\busing\s+namespace\b/.test(s) || /\bstd::/.test(s)) return 'cpp';
  if (/^\s*#\s*include\s*<(stdio|stdbool|stdlib)\.h>/m.test(s) || /\b(printf|scanf)\s*\(/.test(s)) return 'c';
  if (/\bpublic\s+static\b/.test(s) || /^\s*(public\s+)?class\s+\w+/m.test(s) || /System\.out\./.test(s)) return 'java';
  if (/^\s*def\s+\w+\s*\(.*\)\s*:/m.test(s) || (/\bprint\s*\(/.test(s) && !/;\s*$/m.test(s) && !/[{}]/.test(s))) return 'python';
  return null;
}
