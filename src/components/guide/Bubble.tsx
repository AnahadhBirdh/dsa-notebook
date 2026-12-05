// The dialog bubble and its pointer line (docs/UI_V2_1.md sections 1–2, LEARN_MODE.md "The dialog
// bubble"). The bubble lives in the narration lane: to the right of the scene when the stage is
// wide enough, else under it, followed by the result card, figure tiles and (code steps) the code
// panel. It NEVER overlaps the scene and never slides.
//
// The pointer line: ONE absolute SVG inside the stage body (`host`, the element holding the scene
// and the lane), in stage-local coordinates (element rect − host rect: both move together when the
// page scrolls, so scrolling never changes the path). It is recomputed only when something really
// moves: a new beat, a ResizeObserver on host / scene / lane / bubble, fonts ready, a transition or
// animation ending in the host, the scene or lane scrolling inside the stage, and once after the
// beat's motion settles (600 ms). Never on the page's scroll, never in a continuous loop. Coordinates are rounded to 0.5 px; a new anchor fades
// its line in (150 ms). The route avoids text boxes (lib/pointerPath.ts).

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useReviewMode } from '../../lib/reviewMode';
import { GuideText } from './GuideText';
import { findAnchor } from '../../lib/bubbleAnchor';
import { half, pointerRoute, type Box, type Pt } from '../../lib/pointerPath';

export interface BubbleProps {
  /** The picture (scene) the bubble must never cover. */
  stage: RefObject<HTMLElement | null>;
  /** The stage body holding the scene and the lane: the pointer overlay's coordinate system. */
  host: RefObject<HTMLElement | null>;
  /** Speaker label: "Loop i", "Line 4", "The CPU". */
  who: string;
  text: string;
  opening?: string;
  flashKey?: string | number;
  live?: boolean;
  /** A scene's anchor id (`data-anchor="cpu"` inside the stage). */
  anchorId?: string | null;
  /** No anchor for this frame (an intro frame). */
  noAnchor?: boolean;
  /** Replaces the text (a checkpoint question with its buttons). */
  children?: ReactNode;
  /** Beat dots: the current beat (0-based) of how many. */
  beat?: { index: number; count: number };
}

interface Line {
  d: string;
  dot: Pt;
  /** changes when the anchor element changes (the line fades in again) */
  key: number;
}

/** Text boxes in the scene the line must not cross (SVG texts and chips, HTML text lines), host-local. */
function textBoxes(scene: HTMLElement, hr: DOMRect, anchor: Element): Box[] {
  const out: Box[] = [];
  const add = (r: DOMRect) => {
    if (r.width >= 2 && r.height >= 2) out.push({ left: r.left - hr.left, top: r.top - hr.top, right: r.right - hr.left, bottom: r.bottom - hr.top });
  };
  const mine = (el: Element) => el === anchor || anchor.contains(el) || el.contains(anchor);
  scene.querySelectorAll('text, .iso-chip__pill').forEach((el) => {
    if (!mine(el)) add(el.getBoundingClientRect());
  });
  const walker = document.createTreeWalker(scene, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (!parent || parent.closest('svg') || !(n.textContent ?? '').trim() || mine(parent)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) add(r);
  }
  return out;
}

export function Bubble({ stage, host, who, text, opening, flashKey, live = true, anchorId, noAnchor = false, children, beat }: BubbleProps) {
  const review = useReviewMode();
  const bubble = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<Line | null>(null);
  const [found, setFound] = useState(false);
  const outlined = useRef<HTMLElement | null>(null);
  const anchorKey = useRef<{ el: Element | null; key: number }>({ el: null, key: 0 });

  // the latest measuring function (reads refs; effects call it through measureRef)
  const measureRef = useRef<() => void>(() => undefined);
  const measureNow = () => {
    const s = stage.current;
    const h = host.current;
    const b = bubble.current;
    const tail = b?.querySelector<HTMLElement>('.bubble__tail') ?? null;
    if (!s || !h || !b || !tail) return;
    const anchor = noAnchor ? null : findAnchor(s, anchorId);
    if (outlined.current && outlined.current !== anchor) outlined.current.classList.remove('bubble-anchor');
    if (anchor) anchor.classList.add('bubble-anchor');
    outlined.current = anchor;
    const ok = anchor !== null && anchor.getClientRects().length > 0;
    setFound(ok);
    if (!anchor || !ok) {
      setLine(null);
      return;
    }
    const hr = h.getBoundingClientRect();
    const local = (r: DOMRect): Box => ({ left: r.left - hr.left, top: r.top - hr.top, right: r.right - hr.left, bottom: r.bottom - hr.top });
    const t = tail.getBoundingClientRect();
    const side = h.classList.contains('has-side-lane');
    const start: Pt = [half((t.left + t.right) / 2 - hr.left), half((t.top + t.bottom) / 2 - hr.top)];
    const points = pointerRoute(start, local(anchor.getBoundingClientRect()), local(s.getBoundingClientRect()), side, textBoxes(s, hr, anchor));
    if (anchorKey.current.el !== anchor) anchorKey.current = { el: anchor, key: anchorKey.current.key + 1 };
    const d = `M${points.map(([x, y]) => `${x} ${y}`).join(' L')}`;
    const dot = points.at(-1) as Pt;
    setLine((prev) => (prev && prev.d === d && prev.key === anchorKey.current.key ? prev : { d, dot, key: anchorKey.current.key }));
  };
  useLayoutEffect(() => {
    measureRef.current = measureNow;
  });

  // a new beat: measure now, and once more when its motion has settled (transitions ≤ 600 ms)
  useLayoutEffect(() => {
    measureRef.current();
    // once on the next frame (on mount the stage body's ref is attached only after this effect)
    const first = requestAnimationFrame(() => measureRef.current());
    const settle = window.setTimeout(() => measureRef.current(), 650);
    return () => {
      cancelAnimationFrame(first);
      window.clearTimeout(settle);
    };
  }, [flashKey, text, anchorId, noAnchor]);

  // something really moved: sizes, fonts, a transition or animation ending (one measure per frame)
  useEffect(() => {
    const h = host.current;
    const s = stage.current;
    if (!h) return;
    let pending = 0;
    const soon = () => {
      if (!pending)
        pending = requestAnimationFrame(() => {
          pending = 0;
          measureRef.current();
        });
    };
    const ro = new ResizeObserver(soon);
    for (const el of [h, s, h.querySelector('.bubble-lane'), bubble.current]) if (el) ro.observe(el);
    h.addEventListener('transitionend', soon);
    h.addEventListener('animationend', soon);
    // the scene and the lane scroll inside the stage when it fits the screen: that moves the
    // anchor or the tail relative to the stage (the page's own scroll never does)
    const inner = [s, h.querySelector('.bubble-lane')].filter((x): x is HTMLElement => x instanceof HTMLElement);
    for (const el of inner) el.addEventListener('scroll', soon, { passive: true });
    void document.fonts?.ready.then(soon);
    return () => {
      ro.disconnect();
      h.removeEventListener('transitionend', soon);
      h.removeEventListener('animationend', soon);
      for (const el of inner) el.removeEventListener('scroll', soon);
      cancelAnimationFrame(pending);
    };
  }, [host, stage]);
  useEffect(
    () => () => {
      outlined.current?.classList.remove('bubble-anchor');
    },
    [],
  );

  const lines = text.split('\n').filter((x) => x.trim() !== '');
  const dots = beat && beat.count > 1 && beat.count <= 12;
  return (
    <>
      <div ref={bubble} className={`bubble guide narration${review ? ' is-review' : ''}`} data-anchor-found={found ? 'yes' : 'no'}>
        <span className="bubble__tail" aria-hidden="true" />
        <div className="bubble__head">
          <span className="bubble__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" strokeWidth="2.4">
              <path d="M4 5h16v11H9l-5 4z" />
            </svg>
          </span>
          <p className="bubble__who">{who}</p>
          {beat && beat.count > 1 && (
            <span className="bubble__beats">
              <span className="sr-only">
                Beat {beat.index + 1} of {beat.count}
              </span>
              {dots ? (
                Array.from({ length: beat.count }, (_, k) => <span key={k} aria-hidden="true" className={`bubble__dot${k === beat.index ? ' is-now' : k < beat.index ? ' is-done' : ''}`} />)
              ) : (
                <span aria-hidden="true">{`${beat.index + 1}/${beat.count}`}</span>
              )}
            </span>
          )}
        </div>
        {children ?? (
          <div aria-live={live ? 'polite' : 'off'}>
            {opening && (
              <p className="narration__opening">
                <svg className="narration__play" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                  <path d="M3 2l7 4-7 4z" fill="currentColor" />
                </svg>
                <GuideText text={opening} />
              </p>
            )}
            {lines.map((l, i) => (
              <p key={`${flashKey}-${i}`} className="narration__line">
                <GuideText text={l} flashKey={flashKey} />
              </p>
            ))}
          </div>
        )}
      </div>
      {line &&
        host.current &&
        createPortal(
          <svg className="bubble-pointer" aria-hidden="true">
            <g key={line.key} className="bubble-pointer__line">
              <path d={line.d} />
              <circle className="bubble-pointer__dot" cx={line.dot[0]} cy={line.dot[1]} r={4.5} />
            </g>
          </svg>,
          host.current,
        )}
    </>
  );
}
