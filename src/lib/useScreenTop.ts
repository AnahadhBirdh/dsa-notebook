// One-screen pages (UI v2.5, pages v2.5): the page is exactly one screen high under the header and
// any banner above it; this keeps --v25-top (px from the top of the document) up to date.
import { useLayoutEffect, type RefObject } from 'react';

export function useScreenTop(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => el.style.setProperty('--v25-top', `${Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY))}px`);
    set();
    const ro = new ResizeObserver(set);
    const header = document.querySelector('.app-header');
    if (header) ro.observe(header);
    window.addEventListener('resize', set);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', set);
    };
  }, [ref]);
}
