// The lesson tour and the ? marks (src/guide/content.ts has the words). A small ? sits on each
// feature of the lesson page; clicking one opens that feature's card: what it does and how to use
// it, with the feature lit up and the rest of the page dimmed. "Take the tour" walks through all of
// them in order. Features a step does not have (no code, no scene…) are skipped. The marks show
// until the tour is finished or skipped, then only when the student turns them on (the ? button).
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

/** Where the card goes: beside the feature if there is room, else below or above, else on top. */
function placeCard(b: Box, vw: number, vh: number, ch: number): { left: number; top: number } | 'sheet' {
  if (vw < 720) return 'sheet';
  const w = Math.min(CARD_W, vw - 2 * PAD);
  const clampY = (y: number) => Math.max(PAD, Math.min(vh - ch - PAD, y));
  const clampX = (x: number) => Math.max(PAD, Math.min(vw - w - PAD, x));
  if (b.x + b.w + 16 + w <= vw - PAD) return { left: b.x + b.w + 16, top: clampY(b.y) };
  if (b.x - 16 - w >= PAD) return { left: b.x - 16 - w, top: clampY(b.y) };
  if (b.y + b.h + 16 + ch <= vh - PAD) return { left: clampX(b.x), top: b.y + b.h + 16 };
  if (b.y - 16 - ch >= PAD) return { left: clampX(b.x), top: b.y - 16 - ch };
  return { left: clampX(b.x + b.w / 2 - w / 2), top: clampY(b.y + b.h / 2 - ch / 2) };
}

export function LessonTour({ stepKey }: { stepKey: string }) {
  const { marksOn } = useGuideState();
  const location = useLocation();
  const navigate = useNavigate();
  const [found, setFound] = useState<Found[]>([]);
  const [open, setOpen] = useState<{ id: string; tour: boolean } | null>(null);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [cardH, setCardH] = useState(260);
  const card = useRef<HTMLElement>(null);
  const titleId = useId();

  // "?tour=1" in the address (from the welcome card or the Guide page) starts the tour
  const wantsTour = new URLSearchParams(location.search).get('tour') === '1';
  useEffect(() => {
    if (!wantsTour) return;
    const t = setTimeout(() => {
      const first = findStops()[0];
      if (first) setOpen({ id: first.stop.id, tour: true });
      const params = new URLSearchParams(location.search);
      params.delete('tour');
      const q = params.toString();
      navigate({ pathname: location.pathname, search: q ? `?${q}` : '' }, { replace: true });
    }, 700);
    return () => clearTimeout(t);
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

  const go = (k: number) => {
    const f = found[k];
    if (f) setOpen({ id: f.stop.id, tour: true });
  };

  const showMarks = marksOn || open !== null;
  const place = current ? placeCard(current.box, view.w, view.h, cardH) : null;

  return (
    <>
      <button
        type="button"
        className={`guide-toggle${marksOn ? ' is-on' : ''}`}
        aria-pressed={marksOn}
        title={marksOn ? 'Hide the ? marks' : 'Show a ? on each feature of this page'}
        onClick={() => setMarks(!marksOn)}
      >
        <span aria-hidden="true">?</span>
        <span className="sr-only">Help marks on each feature</span>
      </button>
      {createPortal(
        <div className="guide-layer">
          {current && <div className="guide-dim" aria-hidden="true" onClick={() => close(false)} />}
          {current && (
            <div className="guide-spot" aria-hidden="true" style={{ left: current.box.x - 4, top: current.box.y - 4, width: current.box.w + 8, height: current.box.h + 8 }} />
          )}
          {showMarks && found.map((f) => {
            const x = Math.min(view.w - 34, Math.max(4, f.box.x + f.box.w - 18));
            const y = Math.max(4, f.box.y - 12);
            if (f.box.y + f.box.h < 0 || f.box.y > view.h) return null;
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
