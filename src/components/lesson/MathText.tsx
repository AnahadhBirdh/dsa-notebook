// Shows "^digits", "^(...)" and "^" + a single letter as superscript, for DISPLAY only: the
// lesson text itself is never changed (CLAUDE.md rule 2).
//   "10^8" → 10⁸   "a^(m−n)" → a with "m−n" raised   "a^m" → aᵐ
// Anything else (a lone "^", "^xy" followed by more letters) is shown exactly as written.

import type { ReactNode } from 'react';

// digits | a bracketed group | ONE letter (not followed by another letter, so "^max" stays as is)
const SUPERSCRIPT = /\^(\d+|\([^()]*\)|[A-Za-z](?![A-Za-z]))/g;

export function MathText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(SUPERSCRIPT)) {
    const start = match.index;
    const exponent = match[1] ?? '';
    if (start > last) parts.push(text.slice(last, start));
    // "^(m−n)": the brackets only group the exponent, so they are not shown.
    const shown = exponent.startsWith('(') ? exponent.slice(1, -1) : exponent;
    parts.push(
      <sup key={start} className="math-sup">
        {shown}
      </sup>,
    );
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
