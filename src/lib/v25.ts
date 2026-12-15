// UI v2.5 (docs/UI_V2_5.md): the whole lesson on one screen. The lesson page draws the side
// column (Code, Variables) and the notebook itself; a diagram inside that page must not draw its
// own code or Variables under the scene card. Elsewhere (the practice drawer) diagrams keep the
// older layout.
import { createContext, useContext } from 'react';

/** One more KEY line for every scene inside it (the Playground: "picked by the code's shape: nested loops"). */
export const SceneKeyExtraContext = createContext<string | null>(null);

export const V25PageContext = createContext(false);

/**
 * UI v3 (docs/UI_V3.md): on the lesson page nothing plays by itself; the student presses Play.
 * Only the lesson page sets it, so the home page's demo and the Playground keep their own rules.
 */
export const StartPausedContext = createContext(false);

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
/**
 * The tested-now value, short: "height[0] = 5, height[9] = 6, 5 < 6 → true" → "5 < 6" (the
 * comparison with the numbers, which testMark marks ✓ / ✗). Anything else stays as it is.
 */
export function shortTested(value: string | null): string | null {
  if (value === null) return null;
  const m = /^(.*?)\s*→\s*(true|false)$/.exec(value);
  if (!m) return value;
  const last = (m[1] ?? '').split(/,\s*/).at(-1) ?? '';
  return testMark(last) ? last : value;
}

export function testMark(value: string | null): string {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*(<=|>=|<|>|==|!=|≤|≥)\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value ?? '');
  if (!m) return '';
  const a = Number(m[1]);
  const b = Number(m[3]);
  const ok = { '<=': a <= b, '≤': a <= b, '>=': a >= b, '≥': a >= b, '<': a < b, '>': a > b, '==': a === b, '!=': a !== b }[m[2] as '<='];
  return ok ? ' ✓' : ' ✗';
}

/** Where a pop-up over the scene goes: exactly over the scene area (under the bubble bar, above
 * the counter tiles), in px from the top and bottom of the scene card (Part 28 item 1). */
export function popupBox(): { top: number; bottom: number } {
  const wrap = document.querySelector('.v25-cardwrap');
  const scene = wrap?.querySelector('.v24-scene');
  if (!wrap || !scene) return { top: 60, bottom: 0 };
  const w = wrap.getBoundingClientRect();
  const s = scene.getBoundingClientRect();
  return { top: Math.round(s.top - w.top), bottom: Math.max(0, Math.round(w.bottom - s.bottom)) };
}
