// Back restores where the reader was (docs/LEARN_MODE.md "Read the theory": a theory page opened
// from a step, then Back, returns to the same place on the step). Positions are kept per history
// entry in sessionStorage (always in try/catch).

import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

const KEY = 'dsa-notebook:scroll:v1';

function load(): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' ? (raw as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function ScrollMemory() {
  const location = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    const key = location.key;
    if (type === 'POP') {
      const y = load()[key];
      if (y !== undefined) {
        // the page may still be laying out: try for a moment
        let tries = 0;
        const go = () => {
          window.scrollTo(0, y);
          if (Math.abs(window.scrollY - y) > 2 && tries++ < 20) requestAnimationFrame(go);
        };
        go();
      }
    }
    return () => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ ...load(), [key]: window.scrollY }));
      } catch {
        /* private mode: no restore */
      }
    };
  }, [location.key, type]);
  return null;
}
