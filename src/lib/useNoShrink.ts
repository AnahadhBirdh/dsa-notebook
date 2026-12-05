import { useEffect, type RefObject } from 'react';

/**
 * The same for any element (the lesson page as a whole): within one step it never gets shorter, so
 * a moment's shrink inside one layout (a diagram remounting after "Show answer") can never make the
 * browser move the scroll position when the reader is at the bottom of the page.
 */
export function useNoShrink(ref: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.minHeight = '';
    let tallest = 0;
    const grow = () => {
      const h = el.offsetHeight;
      if (h > tallest) {
        tallest = h;
        el.style.minHeight = `${h}px`;
      }
    };
    grow();
    const ro = new ResizeObserver(grow);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, key]);
}
