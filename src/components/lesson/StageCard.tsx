// The stage card (docs/UI_V2.md section 3, UI_V2_2.md section 4).
// · Laptops and desktops (FIT) with the lane beside the scene: the card's height follows its content
//   (min 420 px) up to the window height; the scene and the lane get at most --body-max (the room
//   left under the card's head and above its controls) and scroll inside themselves beyond that,
//   so the controls are always on screen.
// · Otherwise: within one step the card never gets shorter than it has been (a diagram remounting
//   or a shorter bubble would shrink the page for a moment and make the browser move the scroll
//   position); its min-height follows the tallest height seen and starts over on a new step.
import { useEffect, useRef, type ReactNode } from 'react';

/** Laptops and desktops (keep in step with stage-v2.css / v22.css). */
export const FIT = '(min-width: 760px) and (min-height: 560px)';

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
      const body = el.querySelector<HTMLElement>('.anim__body.has-side-lane');
      if (window.matchMedia(FIT).matches && body) {
        el.style.minHeight = '';
        tallest = 0;
        // the room for the scene and the lane: the window under the header, minus the card's own
        // head and controls (what is not the body), minus the page's padding
        const header = document.querySelector('.app-header')?.getBoundingClientRect().height ?? 64;
        const rest = el.offsetHeight - body.offsetHeight;
        const max = Math.max(320, Math.floor(window.innerHeight - header - 40 - rest));
        if (el.style.getPropertyValue('--body-max') !== `${max}px`) el.style.setProperty('--body-max', `${max}px`);
        return;
      }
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
