// The stage card (docs/UI_V2.md section 3, UI_V2_2.md section 4).
// Within one step the card never gets shorter than it has been (a diagram remounting
//   or a shorter bubble would shrink the page for a moment and make the browser move the scroll
//   position); its min-height follows the tallest height seen and starts over on a new step.
import { useEffect, useRef, type ReactNode } from 'react';

export function StageCard({ stepKey, children }: { stepKey: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.minHeight = '';
    let tallest = 0;
    let pending = 0;
    const update = () => {
      pending = 0;
      el.style.removeProperty('--body-max');
      const h = el.offsetHeight;
      if (h > tallest) {
        tallest = h;
        el.style.minHeight = `${h}px`;
      }
    };
    const soon = () => {
      if (!pending) pending = requestAnimationFrame(update);
    };
    update();
    const ro = new ResizeObserver(soon);
    ro.observe(el);
    window.addEventListener('resize', soon);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', soon);
      cancelAnimationFrame(pending);
    };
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
