// UI v2.5 (docs/UI_V2_5.md): the whole lesson on one screen. The lesson page draws the side
// column (Code, Variables) and the notebook itself; a diagram inside that page must not draw its
// own code or Variables under the scene card. Elsewhere (the practice drawer) diagrams keep the
// older layout.
import { createContext, useContext } from 'react';

export const V25PageContext = createContext(false);

/** Is this diagram inside the v2.5 lesson page? */
export function useV25Page(): boolean {
  return useContext(V25PageContext);
}

/** Where NestedStage puts its Variables (the side column's Variables card). */
export const VARS_SLOT = 'v25-vars-slot';

/** Where a Learn checkpoint pops up (over the scene card). */
export const POP_SLOT = 'v25-pop-slot';

/** "cpp" → "C++" for the Code card's header. */
export function languageName(lang: string): string {
  const names: Record<string, string> = { cpp: 'C++', 'c++': 'C++', c: 'C', java: 'Java', python: 'Python', py: 'Python', js: 'JavaScript', javascript: 'JavaScript', pseudo: 'Pseudocode' };
  return names[lang.toLowerCase()] ?? lang;
}

/** "8 <= 16" → ✓, "17 <= 16" → ✗; anything else: no mark. */
export function testMark(value: string | null): string {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*(<=|>=|<|>|==|!=|≤|≥)\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value ?? '');
  if (!m) return '';
  const a = Number(m[1]);
  const b = Number(m[3]);
  const ok = { '<=': a <= b, '≤': a <= b, '>=': a >= b, '≥': a >= b, '<': a < b, '>': a > b, '==': a === b, '!=': a !== b }[m[2] as '<='];
  return ok ? ' ✓' : ' ✗';
}

/** Where a pop-up over the scene starts: just under the scene card's bubble bar (it may wrap to two
 * lines on a narrow stage), in px from the top of the card. */
export function popupTop(): number {
  const wrap = document.querySelector('.v25-cardwrap');
  const bar = wrap?.querySelector('.v24-bar, .v24-bubble');
  if (!wrap || !bar) return 60;
  return Math.round(bar.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top);
}
