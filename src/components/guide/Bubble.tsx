// The dialog bubble (docs/LEARN_MODE.md "The dialog bubble"): the narration of every animated
// diagram and scene. It NEVER overlaps the picture: it lives in its own lane (to the right of the
// picture when there is room for both, else a strip under it) and points at its anchor with a dashed
// pointer line ending in a dot. The anchor gets a purple outline; in the side lane the bubble slides
// to line up with it. A frame without an anchor: the bubble in the lane, no line.
//
// The anchor is the element the frame changes: marked `data-bubble-anchor` by the diagram (or the
// scene's anchor id), else the picture's current mark; on code steps the changed variable in the
// Variables panel, else the highlighted line of the code panel.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useReviewMode } from '../../lib/reviewMode';
import { GuideText } from './GuideText';
import { findAnchor } from '../../lib/bubbleAnchor';

export interface BubbleProps {
  /** The picture the bubble must never cover. */
  stage: RefObject<HTMLElement | null>;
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
  /** Under the bubble in the lane: a result card, figure tiles (docs/UI_V2.md section 3). */
  extras?: ReactNode;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

interface Geometry {
  /** The pointer line, in viewport coordinates. */
  line: { points: [number, number][]; top: number } | null;
  /** Side lane: how far down the lane the bubble sits (px). */
  offset: number;
  /** The frame's anchor exists and is laid out (even when the line is hidden by scrolling). */
  found: boolean;
}

export function Bubble({ stage, who, text, opening, flashKey, live = true, anchorId, noAnchor = false, children, beat, extras }: BubbleProps) {
  const review = useReviewMode();
  const bubble = useRef<HTMLDivElement>(null);
  const lane = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<Geometry>({ line: null, offset: 0, found: false });
  const geoRef = useRef<Geometry>({ line: null, offset: 0, found: false });
  const outlined = useRef<HTMLElement | null>(null);

  // the latest measuring function (it reads refs, so it is not memoized; effects call it through measureRef)
  const measureRef = useRef<() => void>(() => undefined);
  const measure = () => measureRef.current();
  const measureNow = () => {
    const s = stage.current;
    const b = bubble.current;
    const l = lane.current;
    const tail = b?.querySelector<HTMLElement>('.bubble__tail') ?? null;
    if (!s || !b || !l || !tail) return;
    const anchor = noAnchor ? null : findAnchor(s, anchorId);
    if (outlined.current && outlined.current !== anchor) outlined.current.classList.remove('bubble-anchor');
    if (anchor) anchor.classList.add('bubble-anchor');
    outlined.current = anchor;
    const side = l.classList.contains('is-side');
    const laneRect = l.getBoundingClientRect();
    let offset = 0;
    // a lane with a result card under the bubble: the bubble stays put (it must never cover the card)
    if (anchor && side && !l.querySelector('.lane-extras')) {
      const a = anchor.getBoundingClientRect();
      const want = a.top + a.height / 2 - laneRect.top - b.offsetHeight / 2;
      offset = Math.max(0, Math.min(want, laneRect.height - b.offsetHeight));
    }
    if (!anchor || anchor.getClientRects().length === 0) {
      if (geoRef.current.line !== null || geoRef.current.offset !== offset || geoRef.current.found) {
        geoRef.current = { line: null, offset, found: false };
        setGeo(geoRef.current);
      }
      return;
    }
    const a = anchor.getBoundingClientRect();
    // the sticky header covers the top of the page: the line is drawn only below it, and not at all
    // when the anchor has scrolled under it (or off the screen)
    const top = Math.max(0, document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0);
    if (a.bottom < top + 4 || a.top > window.innerHeight) {
      if (geoRef.current.line !== null || geoRef.current.offset !== offset || !geoRef.current.found) {
        geoRef.current = { line: null, offset, found: true };
        setGeo(geoRef.current);
      }
      return;
    }
    // the tail where it is going (the bubble's slide is a transform): the line starts at its centre
    const shift = side ? offset - geoRef.current.offset : 0;
    const tr = tail.getBoundingClientRect();
    const tx = (tr.left + tr.right) / 2;
    const ty = (tr.top + tr.bottom) / 2 + shift;
    const st = s.getBoundingClientRect();
    const ax = (a.left + a.right) / 2;
    const ay = (a.top + a.bottom) / 2;
    let points: [number, number][];
    if (ax >= st.left && ax <= st.right && ay >= st.top && ay <= st.bottom) {
      // inside the picture: an elbow that never runs through text: along the gutter beside the
      // picture (side lane: the gap between picture and lane; under it: just left of the picture),
      // then along the gap just above the anchor, ending on the anchor's top edge
      const above = a.top - 5;
      const gx = side ? (st.right + tx) / 2 : Math.min(st.left - 6, tx - 6);
      points = [[tx, ty], [gx, ty], [gx, above], [ax, above], [ax, a.top]];
    } else {
      // outside the picture (the code panel, the Variables): straight to its nearest edge
      const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
      points = [[tx, ty], [clamp(tx, a.left, a.right), clamp(ty, a.top, a.bottom)]];
    }
    const line = { points, top };
    const next = { line, offset, found: true };
    if (JSON.stringify(geoRef.current) !== JSON.stringify(next)) {
      geoRef.current = next;
      setGeo(next);
    }
  };
  useLayoutEffect(() => {
    measureRef.current = measureNow;
  });

  // which lane: beside the picture when the diagram area is wide enough for both, else under it
  useLayoutEffect(() => {
    const l = lane.current;
    const host = l?.parentElement;
    if (!l || !host) return;
    // LEARN_MODE.md: beside the picture on screens ≥ 900px when the diagram has room for both
    const decide = () => {
      const side = window.innerWidth >= 900 && host.clientWidth >= 600;
      l.classList.toggle('is-side', side);
      host.classList.toggle('has-side-lane', side);
    };
    decide();
    const ro = new ResizeObserver(() => {
      decide();
      measure();
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  // re-measure on every frame, while the picture moves (≈ its 600 ms transitions), and on scroll
  useEffect(() => {
    measure();
    let raf = 0;
    const until = performance.now() + (reduced() ? 0 : 700);
    const tick = () => {
      measure();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onScroll = () => measure();
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
  }, [flashKey, text, anchorId, noAnchor]);
  // the layout can move after a frame (a code run finishing, a panel growing, fonts): follow it
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    let pending = 0;
    const soon = () => {
      if (!pending) pending = requestAnimationFrame(() => {
        pending = 0;
        measure();
      });
    };
    const ro = new ResizeObserver(soon);
    ro.observe(st);
    ro.observe(document.body);
    const mo = new MutationObserver(soon);
    mo.observe(st.closest('.lesson-stage') ?? st, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    const timer = window.setInterval(measure, 250);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.clearInterval(timer);
      cancelAnimationFrame(pending);
    };
  }, [stage]);
  useEffect(
    () => () => {
      outlined.current?.classList.remove('bubble-anchor');
    },
    [],
  );

  const lines = text.split('\n').filter((x) => x.trim() !== '');
  const dots = beat && beat.count > 1 && beat.count <= 12;
  return (
    <div ref={lane} className="bubble-lane">
      <div
        ref={bubble}
        className={`bubble guide narration${review ? ' is-review' : ''}`}
        style={{ transform: `translateY(${geo.offset}px)`, transition: reduced() ? 'none' : 'transform 250ms ease' }}
        data-anchor-found={geo.found ? 'yes' : 'no'}
      >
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
              {dots
                ? Array.from({ length: beat.count }, (_, k) => <span key={k} aria-hidden="true" className={`bubble__dot${k === beat.index ? ' is-now' : k < beat.index ? ' is-done' : ''}`} />)
                : <span aria-hidden="true">{`${beat.index + 1}/${beat.count}`}</span>}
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
            {lines.map((line, i) => (
              <p key={`${flashKey}-${i}`} className="narration__line">
                <GuideText text={line} flashKey={flashKey} />
              </p>
            ))}
          </div>
        )}
      </div>
      {extras && <div className="lane-extras">{extras}</div>}
      {geo.line &&
        createPortal(
          <svg className="bubble-pointer" aria-hidden="true" width="100%" height="100%" style={{ clipPath: `inset(${geo.line.top}px 0 0 0)` }}>
            <polyline points={geo.line.points.map(([x, y]) => `${x},${y}`).join(' ')} />
            <circle className="bubble-pointer__dot" cx={geo.line.points.at(-1)?.[0]} cy={geo.line.points.at(-1)?.[1]} r={4.5} />
          </svg>,
          document.body,
        )}
    </div>
  );
}
