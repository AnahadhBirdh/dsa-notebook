// The floating "Ask Satya AI" button (bottom-right on lesson pages).
// It must never cover the Back / Next buttons: on every scroll / resize / layout change it measures
// the step navigation and, if they would overlap, lifts itself to sit just above it.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ASSISTANT_NAME, ASSISTANT_TAGLINE } from '../../config';
import { SparkIcon } from './SparkIcon';

const EDGE = 16; // px from the screen edges
const GAP = 12; // px above the navigation when lifted

interface AskButtonProps {
  hidden: boolean;
  onClick: () => void;
}

export const AskButton = forwardRef<HTMLButtonElement, AskButtonProps>(function AskButton({ hidden, onClick }, ref) {
  const button = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => button.current as HTMLButtonElement);

  useEffect(() => {
    let frame = 0;
    const place = () => {
      frame = 0;
      const el = button.current;
      if (!el || el.hidden) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let bottom = EDGE;
      for (const nav of document.querySelectorAll('.nav-buttons')) {
        const r = nav.getBoundingClientRect();
        const left = vw - EDGE - w;
        const top = vh - EDGE - h;
        const overlaps = r.right > left && r.left < vw - EDGE && r.bottom > top && r.top < vh - EDGE;
        if (overlaps) bottom = Math.max(bottom, vh - r.top + GAP);
      }
      // Never push it off the top of the screen.
      if (bottom + h > vh - EDGE) bottom = EDGE;
      el.style.bottom = `${bottom}px`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
    };
  }, [hidden]);

  return (
    <button
      ref={button}
      type="button"
      className="ask-fab"
      hidden={hidden}
      onClick={onClick}
      aria-keyshortcuts="/"
      title="Ask a doubt about this step (shortcut: /)"
    >
      <SparkIcon />
      <span className="ask-fab__text">
        <span className="ask-fab__name">Ask {ASSISTANT_NAME}</span>
        <span className="ask-fab__tagline">{ASSISTANT_TAGLINE}</span>
      </span>
    </button>
  );
});
