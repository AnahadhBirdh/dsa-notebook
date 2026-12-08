// The course map rail (docs/UI_V2_2.md section 2): replaces the course sidebar. A slim index-tab
// rail like a ring binder's divider tabs: MAP, one tab per class (done: ✓ badge and a green edge;
// the current class's tab sticks out in purple with its progress ring, which moves with the beats),
// "press M". MAP, a tab or M opens the MAP CARD, a floating card that overlays the page (it never
// pushes the lesson): the class, its progress, its sections (done / total) with the current
// section open; a step opens that step and closes the card. ✕, Esc, M or a click outside close it;
// focus stays inside while it is open and returns to the tab that opened it.
// Phones (< 760px): a bottom bar "MAP · Class 6 · Step 8 / 18" and the card as a bottom sheet.
//
// The scroll bug (feedback 1): nothing here ever scrolls the page or the rail. The only automatic
// scrolling is the card's own list, set by scrollTop when it opens, so the current step is visible.

import helpText from '../../data/help-text.json';
import { Help } from './Help';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { loadLessons } from '../../lib/loadLessons';
import { usePlayerState } from '../../lib/playerBus';
import { countSeen, getLessonProgress, useProgressVersion } from '../../lib/progress';
import { flattenSteps, stepPath, type FlatStep } from '../../lib/steps';
import { MathText } from '../lesson/MathText';
import { takeOpenMapFlag } from '../../lib/openMap';

interface Props {
  currentLessonId: string;
  currentStep: number;
  search: string;
  /** ★ ⟳ ✎ for a step of the current class (not in Review mode). */
  markers?: (stepId: string) => { bookmarked: boolean; review: boolean; notes: boolean };
}

interface Section {
  key: string;
  title: string;
  steps: FlatStep[];
}

const sectionsOf = (steps: FlatStep[]): Section[] => {
  const out: Section[] = [];
  for (const f of steps) {
    const last = out.at(-1);
    if (last && last.steps[0]?.sectionIndex === f.sectionIndex) last.steps.push(f);
    else out.push({ key: `s${f.sectionIndex}`, title: f.section.title, steps: [f] });
  }
  return out;
};

const classLabel = (n: number) => String(n);

/** The M key toggles the map (not while typing). */
function useMKey(toggle: () => void) {
  const ref = useRef(toggle);
  useLayoutEffect(() => {
    ref.current = toggle;
  });
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.key !== 'm' && e.key !== 'M') || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      e.preventDefault();
      ref.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function CourseRail({ currentLessonId, currentStep, search, markers }: Props) {
  const { lessons } = loadLessons();
  useProgressVersion();
  const navigate = useNavigate();
  const player = usePlayerState();
  const beats = player && player.count > 1 ? (player.frame + 1) / player.count : 1;
  // the map card: which class it shows (null = closed), and the element that opened it
  const [shown, setShown] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const open = (lessonId: string, from: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null);
    setShown(lessonId);
  };
  const close = () => {
    setShown(null);
    const back = opener.current;
    opener.current = null;
    // focus returns without scrolling anything
    requestAnimationFrame(() => back?.focus({ preventScroll: true }));
  };
  useMKey(() => (shown ? close() : open(currentLessonId, rail.current?.querySelector<HTMLElement>('.rail-tab.is-current') ?? null)));
  // "Press M anywhere": arriving from another page with the flag set opens the map once
  useEffect(() => {
    if (takeOpenMapFlag()) open(currentLessonId, rail.current?.querySelector<HTMLElement>('.rail-tab.is-current') ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  // the current tab in view inside the rail when the rail scrolls (never the page)
  useLayoutEffect(() => {
    const r = rail.current;
    const tab = r?.querySelector<HTMLElement>('.rail-tab.is-current');
    if (!r || !tab || r.scrollHeight <= r.clientHeight) return;
    const top = tab.offsetTop - r.offsetTop;
    if (top < r.scrollTop || top + tab.offsetHeight > r.scrollTop + r.clientHeight) r.scrollTop = top - r.clientHeight / 2;
  }, [currentLessonId]);

  const rows = lessons.map((lesson) => {
    const steps = flattenSteps(lesson);
    const progress = getLessonProgress(lesson.id);
    const seen = countSeen(progress, steps.map((f) => f.step.id));
    const current = lesson.id === currentLessonId;
    // the current class's ring: seen steps (not counting this one) + this step's beats
    const here = current ? seen - (progress.seen.includes(steps.find((f) => f.number === currentStep)?.step.id ?? '') ? 1 : 0) + beats : seen;
    return { lesson, steps, seen, total: steps.length, done: progress.completed && !current, current, ring: steps.length ? Math.min(1, here / steps.length) : 0 };
  });
  const currentRow = rows.find((r) => r.current);

  return (
    <>
      <nav className="rail" aria-label="Course map" data-overflow-ok>
        <div ref={rail} className="rail__scroll">
          <button type="button" className={`rail-map${shown ? ' is-open' : ''}`} aria-expanded={shown !== null} aria-controls="map-card" aria-label="Course map" onClick={(e) => (shown ? close() : open(currentLessonId, e.currentTarget))}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" strokeWidth="2" aria-hidden="true">
              <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
              <path d="M9 4v14M15 6v14" />
            </svg>
            <span>MAP</span>
          </button><Help label="Map" text={helpText.features.map} />
          <span className="rail__rule" aria-hidden="true" />
          {rows.map((r) => (
            <button
              key={r.lesson.id}
              type="button"
              className={`rail-tab${r.current ? ' is-current' : r.done ? ' is-done' : ''}${shown === r.lesson.id ? ' is-shown' : ''}`}
              aria-label={`Class ${r.lesson.classNumber}: ${r.lesson.title}${r.current ? ' (this class)' : r.done ? ' (done)' : ''}`}
              aria-expanded={shown === r.lesson.id}
              aria-controls="map-card"
              onClick={(e) => (shown === r.lesson.id ? close() : open(r.lesson.id, e.currentTarget))}
            >
              <span className="rail-tab__n">{classLabel(r.lesson.classNumber)}</span>
              {r.current && (
                <svg className="rail-tab__ring" viewBox="0 0 36 36" width="18" height="18" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" className="rail-tab__ring-bg" />
                  <circle cx="18" cy="18" r="14" className="rail-tab__ring-fill" strokeDasharray={`${(r.ring * 88).toFixed(1)} 88`} transform="rotate(-90 18 18)" />
                </svg>
              )}
              {r.done && (
                <span className="rail-tab__done" aria-hidden="true">
                  ✓
                </span>
              )}
              <span className="rail-tab__tip" aria-hidden="true">
                Class {r.lesson.classNumber} · {r.lesson.title}
              </span>
            </button>
          ))}
          <p className="rail__hint">
            press <kbd>M</kbd>
          </p>
        </div>
        {shown && <MapCard key="card" lessonId={shown} rows={rows} currentLessonId={currentLessonId} currentStep={currentStep} beats={beats} markers={markers} onClose={close} onOpenStep={(lessonId, n) => {
          setShown(null);
          opener.current = null;
          navigate(stepPath(lessonId, n, search));
        }} />}
      </nav>
      {/* phones: the rail is a bottom bar */}
      <button type="button" className="map-bar" aria-expanded={shown !== null} aria-controls="map-card" onClick={(e) => (shown ? close() : open(currentLessonId, e.currentTarget))}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
        </svg>
        <span className="map-bar__map">MAP</span>
        <span className="map-bar__where">
          Class {currentRow?.lesson.classNumber} · Step {currentStep} / {currentRow?.total}
        </span>
      </button>
    </>
  );
}

interface CardProps {
  lessonId: string;
  rows: { lesson: { id: string; classNumber: number; title: string }; steps: FlatStep[]; seen: number; total: number }[];
  currentLessonId: string;
  currentStep: number;
  beats: number;
  markers?: Props['markers'];
  onClose: () => void;
  onOpenStep: (lessonId: string, n: number) => void;
}

function MapCard({ lessonId, rows, currentLessonId, currentStep, beats, markers, onClose, onOpenStep }: CardProps) {
  const card = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const row = rows.find((r) => r.lesson.id === lessonId) ?? rows[0];
  const sections = row ? sectionsOf(row.steps) : [];
  const isCurrentClass = lessonId === currentLessonId;
  const curSection = isCurrentClass ? row?.steps.find((f) => f.number === currentStep)?.sectionIndex : undefined;
  // open sections: the current one (or the first, for another class); switching classes resets it
  const [openSecs, setOpenSecs] = useState<{ lesson: string; keys: Set<string> }>({ lesson: lessonId, keys: new Set([`s${curSection ?? 0}`]) });
  const keys = openSecs.lesson === lessonId ? openSecs.keys : new Set([`s${curSection ?? 0}`]);
  const toggleSec = (k: string) => {
    const n = new Set(keys);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    setOpenSecs({ lesson: lessonId, keys: n });
  };
  const seenIds = new Set(getLessonProgress(lessonId).seen);

  // focus into the card on open; its own list shows the current step (scrollTop: never the page)
  useLayoutEffect(() => {
    const c = card.current;
    const l = list.current;
    if (!c || !l) return;
    const cur = l.querySelector<HTMLElement>('[aria-current="step"]');
    if (cur) {
      const top = cur.offsetTop - l.offsetTop;
      if (top < l.scrollTop || top + cur.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = Math.max(0, top - l.clientHeight / 3);
    }
    (cur ?? c.querySelector<HTMLElement>('.map-card__close'))?.focus({ preventScroll: true });
  }, [lessonId]);

  // Esc closes; a click outside the card (and its rail) closes
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && !card.current?.contains(t) && !t.closest('.rail, .map-bar')) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  // focus trap and the arrow keys in the list (↑ ↓ move between section and step rows)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const c = card.current;
    if (!c) return;
    const items = [...c.querySelectorAll<HTMLElement>('button, a[href]')].filter((x) => x.offsetParent !== null);
    if (e.key === 'Tab') {
      if (!items.length) return;
      const first = items[0] as HTMLElement;
      const last = items.at(-1) as HTMLElement;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const rowsInList = [...(list.current?.querySelectorAll<HTMLElement>('.map-sec__row, .map-step') ?? [])];
      const i = rowsInList.indexOf(document.activeElement as HTMLElement);
      const next = rowsInList[i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) {
        e.preventDefault();
        next.focus({ preventScroll: true });
        // keep it in view inside the card's own list (never the page)
        const l = list.current;
        if (l) {
          const top = next.offsetTop - l.offsetTop;
          if (top < l.scrollTop) l.scrollTop = top;
          else if (top + next.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = top + next.offsetHeight - l.clientHeight;
        }
      }
    }
  };

  const pct = row && row.total ? ((isCurrentClass ? Math.max(0, row.seen - 1) + beats : row.seen) / row.total) * 100 : 0;
  return (
    <div id="map-card" ref={card} className="map-card" role="dialog" aria-modal="true" aria-labelledby="map-card-title" onKeyDown={onKeyDown}>
      <div key={lessonId} className="map-card__body">
        <div className="map-card__head">
          <div className="map-card__titles">
            <p className="map-card__eyebrow">CLASS {row?.lesson.classNumber}</p>
            <h2 id="map-card-title" className="map-card__title">
              {row?.lesson.title}
            </h2>
          </div>
          <button type="button" className="map-card__close" aria-label="Close course map" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="map-card__progress">
          <span className="map-card__bar">
            <span className="map-card__bar-fill" style={{ width: `${Math.min(100, pct)}%` }} />
          </span>
          <span className="map-card__count">
            {row?.seen} / {row?.total} steps
          </span>
        </div>
        <div ref={list} className="map-card__list">
          {sections.map((sec) => {
            const isOpen = keys.has(sec.key);
            const done = sec.steps.filter((f) => seenIds.has(f.step.id)).length;
            const here = isCurrentClass && sec.steps.some((f) => f.number === currentStep);
            return (
              <div key={sec.key} className={`map-sec${here ? ' is-here' : ''}`}>
                <button type="button" className="map-sec__row" aria-expanded={isOpen} onClick={() => toggleSec(sec.key)}>
                  <span className="map-sec__title">
                    <MathText text={sec.title} />
                  </span>
                  <span className={`map-sec__count${done === sec.steps.length ? ' is-done' : ''}`}>
                    {done}/{sec.steps.length}
                  </span>
                </button>
                {isOpen && (
                  <div className="map-sec__steps">
                    {sec.steps.map((f) => {
                      const cur = isCurrentClass && f.number === currentStep;
                      const seen = !cur && seenIds.has(f.step.id);
                      const m = isCurrentClass ? markers?.(f.step.id) : undefined;
                      const said = m ? [m.bookmarked && 'bookmarked', m.review && 'in review', m.notes && 'has your notes'].filter(Boolean).join(', ') : '';
                      return (
                        <a
                          key={f.number}
                          href={`#${stepPath(lessonId, f.number)}`}
                          className={`map-step${cur ? ' is-current' : seen ? ' is-seen' : ''}`}
                          aria-current={cur ? 'step' : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenStep(lessonId, f.number);
                          }}
                        >
                          <span className="map-step__num" aria-hidden="true">
                            {seen ? '✓' : f.number}
                          </span>
                          <span className="map-step__title">
                            <span className="sr-only">Step {f.number}: </span>
                            <MathText text={f.step.title} />
                            {f.step.extraOnly && <span className="map-step__extra"> · Extra</span>}
                          </span>
                          {said && (
                            <span className="map-step__marks" title={said}>
                              <span aria-hidden="true">
                                {m?.bookmarked && '★'}
                                {m?.review && '⟳'}
                                {m?.notes && '✎'}
                              </span>
                              <span className="sr-only"> ({said})</span>
                            </span>
                          )}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="map-card__foot">Opening a step closes this map. Your page does not move.</p>
      </div>
    </div>
  );
}
