// The notebook's open / closed state (docs/UI_V2_5.md section 3):
//   - N (not while typing) or the tab toggles it; Esc or ✕ closes it
//   - the reader's choice is remembered for the session (sessionStorage)
//   - steps without code: it is docked open in the side column (nothing to toggle)
//   - the first time a reader ever sees the tab, it glows once with "The mentor's notes are here"
import { useCallback, useEffect, useRef, useState } from 'react';

const OPEN_KEY = 'dsa-notebook:notebook-open:v1';
const TIP_KEY = 'dsa-notebook:notebook-tip:v1';

function readOpen(): boolean {
  try {
    return sessionStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeOpen(open: boolean) {
  try {
    sessionStorage.setItem(OPEN_KEY, open ? '1' : '0');
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
}

function tipSeen(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === '1';
  } catch {
    return true;
  }
}

export interface NotebookState {
  open: boolean;
  toggle: () => void;
  close: () => void;
  glow: boolean;
}

export function useNotebookState(stepKey: string, docked: boolean): NotebookState {
  const [open, setOpenState] = useState(readOpen);
  const setOpen = useCallback((v: boolean) => {
    setOpenState(v);
    writeOpen(v);
  }, []);
  const toggle = useCallback(() => {
    if (!docked) setOpen(!readOpen());
  }, [docked, setOpen]);
  const close = useCallback(() => setOpen(false), [setOpen]);

  // where focus was before the notebook opened (it goes back there on close)
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (docked) return;
    if (open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#notebook .notebook__close')?.focus({ preventScroll: true }));
    } else if (opener.current) {
      const back = opener.current;
      opener.current = null;
      if (back.isConnected) back.focus({ preventScroll: true });
    }
  }, [open, docked]);

  // N toggles, Esc closes (not while typing, not when a dialog such as the question is open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      // n: the notebook (Shift + N is My notes, LessonPage)
      if (e.key === 'n' && !e.shiftKey) {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && readOpen() && !docked) {
        if (document.querySelector('[role="dialog"][aria-modal="true"], .map-card')) return;
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, close, docked]);

  // the tab's one-time glow (after a short delay, for 6 s)
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (tipSeen()) return;
    const start = window.setTimeout(() => setGlow(true), 800);
    const stop = window.setTimeout(() => {
      setGlow(false);
      try {
        localStorage.setItem(TIP_KEY, '1');
      } catch {
        /* storage blocked: it may glow again next time */
      }
    }, 6800);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
    };
  }, []);
  void stepKey;
  return { open: open && !docked, toggle, close, glow: glow && !open };
}
