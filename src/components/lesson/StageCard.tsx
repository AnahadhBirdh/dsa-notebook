// The stage card (docs/UI_V2.md section 3). Within one step it never gets shorter than it has been:
// a diagram that remounts (a "guess first" answer, a new run) or a shorter bubble would otherwise
// shrink the page for a moment and make the browser move the scroll position. Its min-height follows
// the tallest height seen (raised as soon as it grows) and starts over on a new step.
// On laptops and desktops (FIT) with the lane beside the scene, the card has exactly the screen's
// height instead (stage-v2.css), so the playback controls are always on screen; there it keeps no
// min-height of its own.
import { useEffect, useRef, type ReactNode } from 'react';

/** The stage fits the screen (keep in step with stage-v2.css). */
export const FIT = '(min-width: 760px) and (min-height: 560px)';

export function StageCard({ stepKey, children }: { stepKey: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.minHeight = '';
    let tallest = 0;
    const grow = () => {
      if (window.matchMedia(FIT).matches && el.querySelector('.anim__body.has-side-lane')) {
        el.style.minHeight = '';
        tallest = 0;
        return;
      }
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

/**
 * The step column never gets shorter within a step either (its Variables panel changes height from
 * beat to beat; at the bottom of the page that would make the browser move the scroll position).
 */
export function StepColumn({ stepKey, children }: { stepKey: string; children: ReactNode }) {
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
    <aside ref={ref} className="step-col" aria-label="Step">
      {children}
    </aside>
  );
}
