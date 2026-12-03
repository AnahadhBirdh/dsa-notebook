// Practice code questions in other languages (docs/LANGUAGES.md "Choosing the language"): the same
// question, tests and expected answers; a starter and a reference per language. C comes from
// tests/practice-c.json (each C reference was compiled with gcc and passes all the question's tests).

import practiceC from '../../../tests/practice-c.json';
import type { LangId } from '../../lang';
import type { CodeSpec } from '../../types/practice';

const C_VERSIONS = new Map((practiceC as { questions: { id: string; starter: string; reference: string }[] }).questions.map((q) => [q.id, q]));

/** The question's code spec in a language (null: no version in that language yet). */
export function codeSpecFor(id: string, spec: CodeSpec, lang: LangId): CodeSpec | null {
  if (lang === 'cpp') return spec;
  if (lang === 'c') {
    const c = C_VERSIONS.get(id);
    return c ? { ...spec, lang: 'c', starter: c.starter, reference: c.reference } : null;
  }
  return null;
}

/** Languages a question can be answered in. */
export const languagesFor = (id: string): LangId[] => (C_VERSIONS.has(id) ? ['cpp', 'c'] : ['cpp']);
