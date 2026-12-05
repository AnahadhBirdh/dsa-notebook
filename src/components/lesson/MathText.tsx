// Maths in content text, for DISPLAY only: the lesson text itself is never changed (CLAUDE.md
// rule 2). Always ONE inline <span class="math-text"> holding text and inline <sup>/<sub>, so a
// flex or grid parent sees a single child and "2^N" never falls apart (docs/UI_V2_4.md section 1).
//   "10^8" → 10⁸   "a^(m−n)" → a with "m−n" raised   "a^m" → aᵐ
//   "x_1" / "a_i" → subscript   "log2" → log₂   "sqrt(N)" → √(N)
// Anything else (a lone "^", "^xy" followed by more letters, "is_prime") is shown exactly as written.

import type { ReactNode } from 'react';

// ^ digits | ^(group) | ^ONE letter;  _ digits | _ONE letter (after a letter or digit);  log2;  sqrt(
const TOKEN = /\^(\d+|\([^()]*\)|[A-Za-z](?![A-Za-z]))|(?<=[A-Za-z0-9)])_(\d+|[A-Za-z](?![A-Za-z0-9_]))|\blog2(?![\d])|\bsqrt(?=\()/g;

export function mathParts(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index;
    if (start > last) parts.push(text.slice(last, start));
    if (m[1] !== undefined) {
      // "^(m−n)": the brackets only group the exponent, so they are not shown.
      const shown = m[1].startsWith('(') ? m[1].slice(1, -1) : m[1];
      parts.push(
        <sup key={start} className="math-sup">
          {shown}
        </sup>,
      );
    } else if (m[2] !== undefined) {
      parts.push(
        <sub key={start} className="math-sub">
          {m[2]}
        </sub>,
      );
    } else if (m[0] === 'log2') {
      parts.push(
        <span key={start}>
          log<sub className="math-sub">2</sub>
        </span>,
      );
    } else parts.push('√');
    last = start + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function MathText({ text, className }: { text: string; className?: string }) {
  return <span className={className ? `math-text ${className}` : 'math-text'}>{mathParts(text)}</span>;
}
