// The "stage" of a step with code: the diagram card and, right under it, the code + Variables
// (CodeDock), sized to the space left in the window so the highlighted line, the Variables, the
// narration and the controls are all on screen together. The diagram card shrinks first (its
// picture scrolls inside it; its narration + controls stay at its bottom).
//   desktop ≥ 1100 px   sticky on the left
//   768–1099 px         sticky only when its natural height fits in 85% of the window
import { useLayoutEffect, useRef, type ReactNode } from 'react';

const TABLET = '(min-width: 768px) and (max-width: 1099px)';
/** Never smaller than this (very short windows: the page scrolls instead). */
const MIN_HEIGHT = 360;

export function LessonStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const header = document.querySelector('.app-header')?.getBoundingClientRect().height ?? 0;
      // where the stage starts when the page is at the top (or where it sticks, if lower)
      const top = Math.max(el.getBoundingClientRect().top + window.scrollY, header + 16);
      const avail = Math.max(MIN_HEIGHT, Math.floor(window.innerHeight - Math.min(top, window.innerHeight) - 12));
      el.style.setProperty('--stage-avail', `${avail}px`);
      // tablet: sticky only when the whole stage (uncut) fits in 85% of the window
      const natural = [...el.children].reduce((sum, c) => sum + (c as HTMLElement).scrollHeight, 0) + 12;
      el.classList.toggle('is-sticky', window.matchMedia(TABLET).matches && natural <= window.innerHeight * 0.85);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });
  return (
    <div ref={ref} className="lesson-stage">
      {children}
    </div>
  );
}
