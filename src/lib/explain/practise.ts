// "Explain my code", Practise this (docs/EXPLAIN_MY_CODE.md 7): practice questions whose `skills`
// match the patterns found.

import { loadPractice } from '../practice/load';
import type { Explanation } from './explain';

/** Up to 3 practice questions whose `skills` match the patterns found (most specific pattern first). */
export function practiceFor(explanation: Explanation, exclude: string | null = null) {
  const bank = loadPractice();
  const out: { id: string; title: string }[] = [];
  // the most specific patterns first (later in the table: a search before "a loop from 0 to N")
  for (const p of [...explanation.patterns].reverse()) {
    for (const skill of p.info.skills) {
      for (const q of bank.questions) {
        if (out.length >= 3) return out;
        if (q.id !== exclude && q.skills.includes(skill) && !out.some((x) => x.id === q.id)) out.push({ id: q.id, title: q.title });
      }
    }
  }
  return out;
}
