// The "stage" of a step with code: the diagram and the code + Variables (CodeDock) together.
// Desktop (≥ 1100 px) draws them as one card, side by side. Its height is never forced: the card
// is sticky only when its whole natural height fits in the window below the header. That is
// decided by a ResizeObserver on the card (so a new frame that makes it taller is noticed), window
// resize and the fonts finishing loading; never on scroll.
import { useEffect, useRef, type ReactNode } from 'react';

const DESKTOP = '(min-width: 1100px)';
const GAP = 12;

export function LessonStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const check = () => {
      if (!alive) return;
      const header = document.querySelector('.app-header')?.getBoundingClientRect().height ?? 0;
      const fits = window.matchMedia(DESKTOP).matches && el.offsetHeight <= window.innerHeight - header - 2 * GAP;
      el.classList.toggle('is-sticky', fits);
    };
    check();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    observer?.observe(el);
    window.addEventListener('resize', check);
    void document.fonts?.ready.then(check);
    return () => {
      alive = false;
      observer?.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);
  return (
    <div ref={ref} className="lesson-stage">
      {children}
    </div>
  );
}
