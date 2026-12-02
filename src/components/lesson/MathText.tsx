// Shows "^digits" and "^(...)" as superscript, for DISPLAY only: the lesson text itself is never
// changed (CLAUDE.md rule 2). "10^8" → 10⁸, "2^(m−n)" → 2 with "m−n" raised.
// Anything else (a lone "^", "^x") is shown exactly as written.

import type { ReactNode } from 'react';

const SUPERSCRIPT = /\^(\d+|\([^()]*\))/g;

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
