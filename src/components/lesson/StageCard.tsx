// The stage card (docs/UI_V2.md section 3). Within one step it never gets shorter than it has been:
// a diagram that remounts (a "guess first" answer, a new run) or a shorter bubble would otherwise
// shrink the page for a moment and make the browser move the scroll position. Its min-height follows
// the tallest height seen (raised as soon as it grows) and starts over on a new step.
import { useEffect, useRef, type ReactNode } from 'react';

export function StageCard({ stepKey, children }: { stepKey: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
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
  }, [stepKey]);
  return (
    <section ref={ref} className="stage-card" aria-labelledby="lesson-h1">
      {children}
    </section>
  );
}
