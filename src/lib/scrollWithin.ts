// Keeps a highlighted code line visible by scrolling the PANEL it sits in, never the page
// (the animation above it must not move away). Instant when the reader prefers reduced motion.

function scrollableParent(el: HTMLElement, stop: HTMLElement | null): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const style = getComputedStyle(p);
    const scrolls = /(auto|scroll)/.test(style.overflowY) && p.scrollHeight > p.clientHeight + 1;
    if (scrolls) return p;
    if (p === stop) return null;
  }
  return null;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * Scrolls the nearest scrollable box around `el` (up to `stop`) so `el` is in view, centred when it
 * was out of view. The page itself never scrolls.
 */
export function scrollWithin(el: HTMLElement, stop: HTMLElement | null = null, alwaysCentre = false, instant = false): void {
  const box = scrollableParent(el, stop);
  if (!box) return;
  const boxRect = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const top = r.top - boxRect.top + box.scrollTop;
  const visible = r.top >= boxRect.top && r.bottom <= boxRect.bottom;
  if (visible && !alwaysCentre) return;
  const target = Math.max(0, top - (box.clientHeight - r.height) / 2);
  box.scrollTo({ top: target, behavior: instant || reduced() ? 'auto' : 'smooth' });
}
