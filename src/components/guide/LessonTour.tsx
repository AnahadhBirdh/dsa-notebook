// The lesson tour and the ? marks (src/guide/content.ts has the words). A small ? sits on each
// feature of the lesson page; clicking one opens that feature's card: what it does and how to use
// it, with the feature lit up and the rest of the page dimmed. "Take the tour" walks through all of
// them in order. Features a step does not have (no code, no scene…) are skipped. The marks show
// during the tour, or when the student presses "? Help" (then "✕ Hide help" or Esc takes them away).
// A mark sits outside a big feature's right edge, or as a badge on a small one's corner, and never on
// another mark or on the Help button.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { TOUR, type TourStop } from '../../guide/content';
import { finishTour, setMarks, useGuideState } from '../../guide/state';
import '../../styles/guide.css';

interface Box { x: number; y: number; w: number; h: number }
interface Found { stop: TourStop; el: HTMLElement; box: Box }

/** The features this step has, each with the first matching element that is on the page. */
function findStops(): Found[] {
  return TOUR.flatMap((stop) => {
    const el = [...document.querySelectorAll<HTMLElement>(stop.target)].find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden';
    });
    if (!el) return [];
    const r = el.getBoundingClientRect();
    return [{ stop, el, box: { x: r.left, y: r.top, w: r.width, h: r.height } }];
  });
}

const CARD_W = 400;
const PAD = 12;

/** Where the card goes: beside the feature if there is room, else below or above it. A big feature
 * (a notes box taller than the screen) has no free side, so the card waits in the bottom-right
 * corner instead of sitting on the words the student is reading. */
function placeCard(b: Box, vw: number, vh: number, ch: number): { left: number; top: number } | 'sheet' {
  if (vw < 720) return 'sheet';
  const w = Math.min(CARD_W, vw - 2 * PAD);
  const clampY = (y: number) => Math.max(PAD, Math.min(vh - ch - PAD, y));
  const clampX = (x: number) => Math.max(PAD, Math.min(vw - w - PAD, x));
  if (b.x + b.w + 16 + w <= vw - PAD) return { left: b.x + b.w + 16, top: clampY(b.y) };
  if (b.x - 16 - w >= PAD) return { left: b.x - 16 - w, top: clampY(b.y) };
  if (b.y + b.h + 16 + ch <= vh - PAD) return { left: clampX(b.x), top: b.y + b.h + 16 };
  if (b.y - 16 - ch >= PAD) return { left: clampX(b.x), top: b.y - 16 - ch };
  return { left: vw - w - PAD, top: Math.max(PAD, vh - ch - PAD) };
}

const MARK = 26;

/** Where each on-screen feature's ? goes, so it never covers a button or words of the feature:
 * a big feature (a box) gets its ? just outside its right edge, in the page margin; a small one
 * (a button, a bar) gets it as a badge on its top-right corner. A ? that would land on another ?
 * or on the Help button moves on (down beside a box, left on a badge); if no place is free it is
 * left out. */
function placeMarks(found: Found[], view: { w: number; h: number }, toggle: DOMRect | null): { f: Found; x: number; y: number }[] {
  const out: { f: Found; x: number; y: number }[] = [];
  const taken: { x: number; y: number; w: number; h: number }[] = toggle ? [{ x: toggle.left - 4, y: toggle.top - 4, w: toggle.width + 8, h: toggle.height + 8 }] : [];
  const hits = (x: number, y: number) => taken.some((t) => x < t.x + t.w && x + MARK > t.x && y < t.y + t.h && y + MARK > t.y);
  const inView = (x: number, y: number) => x >= 4 && y >= 4 && x + MARK <= view.w - 4 && y + MARK <= view.h - 4;
  for (const f of found) {
    const b = f.box;
    if (b.y + b.h < 40 || b.y > view.h - 20) continue;
    const tries: [number, number][] = [];
    if (b.h >= 60 && b.x + b.w + 8 + MARK <= view.w - 4) {
      const top = Math.max(8, b.y + 6);
      for (let k = 0; k < 6; k++) tries.push([b.x + b.w + 8, top + k * (MARK + 6)]);
    } else {
      const bx = b.x + b.w - MARK * 0.6;
      const by = Math.max(4, b.y - MARK * 0.4);
      for (let k = 0; k < 6; k++) tries.push([bx - k * (MARK + 6), by]);
    }
    const spot = tries.find(([x, y]) => inView(x, y) && !hits(x, y));
    if (!spot) continue;
    const [x, y] = spot;
    taken.push({ x, y, w: MARK, h: MARK });
    out.push({ f, x, y });
  }
  return out;
}

export function LessonTour({ stepKey }: { stepKey: string }) {
  const { marksOn } = useGuideState();
  const location = useLocation();
  const navigate = useNavigate();
  const [found, setFound] = useState<Found[]>([]);
  const [open, setOpen] = useState<{ id: string; tour: boolean } | null>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  // where the Help button is (measured with the features): no mark may sit on it
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [toggleBox, setToggleBox] = useState<DOMRect | null>(null);
  const [cardH, setCardH] = useState(260);
  const card = useRef<HTMLElement>(null);
  const titleId = useId();

  // "?tour=1" in the address (from the welcome card or the Guide page) starts the tour
  const wantsTour = new URLSearchParams(location.search).get('tour') === '1';
  // It starts once the page has settled: some features appear a moment after the step draws (the
  // "Change the numbers" box works out its controls after 900 ms), and a tour that counted before
  // them would say "1 of 14" and then grow to 15. So: at least 1.2 s, and the same stops found three
  // checks in a row (at most 4 s).
  useEffect(() => {
    if (!wantsTour) return;
    const started = Date.now();
    const counts: number[] = [];
    const t = setInterval(() => {
      counts.push(findStops().length);
      const last = counts.slice(-3);
      const settled = last.length === 3 && last.every((n) => n === last[0]) && (last[0] ?? 0) > 0;
      const waited = Date.now() - started;
      if (!((waited >= 1200 && settled) || waited >= 4000)) return;
      clearInterval(t);
      const first = findStops()[0];
      if (first) setOpen({ id: first.stop.id, tour: true });
      const params = new URLSearchParams(location.search);
      params.delete('tour');
      const q = params.toString();
      navigate({ pathname: location.pathname, search: q ? `?${q}` : '' }, { replace: true });
    }, 250);
    return () => clearInterval(t);
  }, [wantsTour, location.pathname, location.search, navigate]);

  // the feature cards close when the step changes
  const [lastStep, setLastStep] = useState(stepKey);
  if (lastStep !== stepKey) {
    setLastStep(stepKey);
    if (open && !open.tour) setOpen(null);
  }

  // measure the features (the page moves: animations, scrolling, the notebook opening…)
  const active = marksOn || open !== null;
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setFound(findStops());
        setView({ w: window.innerWidth, h: window.innerHeight });
        setToggleBox(toggleRef.current?.getBoundingClientRect() ?? null);
      });
    };
    measure();
    const tick = setInterval(measure, 500);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(tick);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [active, stepKey]);

  const index = open ? found.findIndex((f) => f.stop.id === open.id) : -1;
  const current = index >= 0 ? found[index] : null;

  // bring the lit feature on screen and put the keyboard on the card
  const shownId = current?.stop.id;
  useEffect(() => {
    if (!shownId) return;
    const f = findStops().find((x) => x.stop.id === shownId);
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    // on phones the card is a sheet over the bottom half, so the feature goes to the top
    const sheet = window.innerWidth < 720;
    if (f && sheet && (f.box.y < 60 || f.box.y > window.innerHeight * 0.35)) f.el.scrollIntoView({ block: 'start', behavior });
    else if (f && !sheet && (f.box.y < 70 || f.box.y + Math.min(f.box.h, 200) > window.innerHeight)) f.el.scrollIntoView({ block: 'center', behavior });
    card.current?.focus({ preventScroll: true });
  }, [shownId]);
  // the card's height decides where it fits; it changes with each feature's text
  const hasCard = current !== null;
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    setCardH(el.offsetHeight);
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasCard]);

  const close = useCallback((done: boolean) => {
    if (open?.tour || done) finishTour();
    setOpen(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, close]);

  // a single feature's card closes when the student scrolls on (wheel, finger, keys): it was
  // about the spot they were looking at. The tour keeps its card and follows the feature.
  useEffect(() => {
    if (!open || open.tour) return;
    const leave = () => setOpen(null);
    const onKey = (e: KeyboardEvent) => {
      if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', ' ', 'Home', 'End'].includes(e.key) && !card.current?.contains(e.target as Node)) leave();
    };
    window.addEventListener('wheel', leave, { passive: true });
    window.addEventListener('touchmove', leave, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', leave);
      window.removeEventListener('touchmove', leave);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (k: number) => {
    const f = found[k];
    if (f) setOpen({ id: f.stop.id, tour: true });
  };

  // Esc with the marks on (and no card open) hides them
  useEffect(() => {
    if (!marksOn || open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setMarks(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [marksOn, open]);

  const showMarks = marksOn || open !== null;
  const marks = showMarks ? placeMarks(found, view, toggleBox) : [];
  const place = current ? placeCard(current.box, view.w, view.h, cardH) : null;

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className={`guide-toggle${marksOn ? ' is-on' : ''}`}
        aria-pressed={marksOn}
        title={marksOn ? 'Hide the ? marks (Esc)' : 'Show a ? on each feature of this page'}
        onClick={() => setMarks(!marksOn)}
      >
        <span aria-hidden="true">{marksOn ? '✕' : '?'}</span>
        <span>{marksOn ? 'Hide help' : 'Help'}</span>
      </button>
      {createPortal(
        <div className="guide-layer">
          {current && <div className="guide-dim" aria-hidden="true" onClick={() => close(false)} />}
          {current && (
            <div className="guide-spot" aria-hidden="true" style={{ left: current.box.x - 4, top: current.box.y - 4, width: current.box.w + 8, height: current.box.h + 8 }} />
          )}
          {marks.map(({ f, x, y }) => {
            const on = current?.stop.id === f.stop.id;
            return (
              <button
                key={f.stop.id}
                type="button"
                className={`guide-mark${on ? ' is-on' : ''}`}
                style={{ left: x, top: y }}
                aria-label={`About: ${f.stop.title}`}
                aria-pressed={on}
                onClick={() => setOpen({ id: f.stop.id, tour: open?.tour ?? false })}
              >
                ?
              </button>
            );
          })}
          {current && place && (
            <section
              ref={card}
              className={`guide-card${place === 'sheet' ? ' is-sheet' : ''}`}
              style={place === 'sheet' ? undefined : { left: place.left, top: place.top, width: Math.min(CARD_W, view.w - 2 * PAD) }}
              role="dialog"
              aria-labelledby={titleId}
              tabIndex={-1}
            >
              <p className="guide-card__eyebrow">{open?.tour ? `Lesson tour · ${index + 1} of ${found.length}` : 'About this feature'}</p>
              <h2 className="guide-card__title" id={titleId}>{current.stop.title}</h2>
              <p className="guide-card__text"><b>What it does:</b> {current.stop.does}</p>
              <p className="guide-card__text is-use"><b>How to use it:</b> {current.stop.use}</p>
              {current.stop.key && <p className="guide-card__key">Shortcut: <kbd>{current.stop.key}</kbd></p>}
              {open?.tour && (
                <div className="guide-card__dots" aria-hidden="true">
                  {found.map((f, k) => <span key={f.stop.id} className={k === index ? 'is-now' : k < index ? 'is-done' : undefined} />)}
                </div>
              )}
              <div className="guide-card__actions">
                {open?.tour ? (
                  <>
                    <button type="button" className="guide-card__skip" onClick={() => close(true)}>Skip tour</button>
                    <span className="guide-card__gap" />
                    <button type="button" className="guide-btn" onClick={() => go(index - 1)} disabled={index === 0}>Back</button>
                    {index < found.length - 1
                      ? <button type="button" className="guide-btn is-primary" onClick={() => go(index + 1)}>Next</button>
                      : <button type="button" className="guide-btn is-primary" onClick={() => close(true)}>Done</button>}
                  </>
                ) : (
                  <>
                    <button type="button" className="guide-card__skip" onClick={() => setOpen({ id: current.stop.id, tour: true })}>Tour from here</button>
                    <span className="guide-card__gap" />
                    <button type="button" className="guide-btn is-primary" onClick={() => close(false)}>Got it</button>
                  </>
                )}
              </div>
            </section>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
