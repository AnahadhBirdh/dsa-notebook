// The course sidebar as a tree (docs/UI_V2_1.md section 4): class → sections → steps.
//   class row    status dot (✓ green done / purple ring current / grey ring), title, a ▸ chevron
//                that turns when open; the current class is open on load, the others closed
//   section row  title, "done/total" (mono), a 3 px bar (green when complete, purple in progress;
//                the current section's bar fills with the beats of the current step)
//   step row     a number tile (✓ green seen, number on purple current, grey not seen), the title,
//                the student's ★ ⟳ ✎ markers; the current step: aria-current="step"
// An ARIA tree (tree / treeitem / group, aria-expanded, aria-level) with ↑ ↓ → ← Enter, a roving
// tab stop, its own scroll (the current step scrolled into view), "Coming next" from the roadmap
// and the course progress. Below 760 px it is a drawer, opened from the "Steps" button on the stage.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { ROADMAP_ITEMS_TAUGHT } from '../../config';
import { closeCourseDrawer, useCourseDrawer } from '../../lib/courseDrawer';
import { loadLessons } from '../../lib/loadLessons';
import { usePlayerState } from '../../lib/playerBus';
import { countSeen, getLessonProgress, useProgressVersion } from '../../lib/progress';
import { findRoadmap } from '../../lib/roadmap';
import { flattenSteps, stepPath, type FlatStep } from '../../lib/steps';
import { MathText } from '../lesson/MathText';

interface Props {
  currentLessonId: string;
  currentStep: number;
  search: string;
  /** ★ ⟳ ✎ for a step of the current lesson (not in Review mode). */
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

export function CourseSidebar({ currentLessonId, currentStep, search, markers }: Props) {
  const { lessons } = loadLessons();
  useProgressVersion();
  const drawer = useCourseDrawer();
  const navigate = useNavigate();
  const player = usePlayerState();
  const roadmap = findRoadmap(lessons);
  const module = roadmap?.diagram.groups[0];
  const coming = module?.items.slice(ROADMAP_ITEMS_TAUGHT) ?? [];
  const tree = lessons.map((lesson) => ({ lesson, steps: flattenSteps(lesson), sections: sectionsOf(flattenSteps(lesson)) }));
  const current = tree.find((t) => t.lesson.id === currentLessonId);
  const currentSection = current?.steps.find((f) => f.number === currentStep)?.sectionIndex;

  // open rows: the current class and its current section on load (and when the step moves there)
  const [open, setOpen] = useState<Set<string>>(() => new Set([currentLessonId, `${currentLessonId}/s${currentSection ?? 0}`]));
  const [shownFor, setShownFor] = useState(`${currentLessonId}/${currentSection}`);
  if (shownFor !== `${currentLessonId}/${currentSection}`) {
    setShownFor(`${currentLessonId}/${currentSection}`);
    setOpen((o) => new Set([...o, currentLessonId, `${currentLessonId}/s${currentSection ?? 0}`]));
  }
  const toggle = (key: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  // the drawer closes on navigation and with Escape
  useEffect(() => closeCourseDrawer(), [currentLessonId, currentStep]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && closeCourseDrawer();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  // the current step in view inside the sidebar's own scroll (never the page)
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!box || !row) return;
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 3;
  }, [currentLessonId, currentStep, open]);

  // keyboard: ↑ ↓ move between visible rows, → opens / goes in, ← closes / goes to the parent,
  // Enter or Space opens a step or toggles a row (the focused row is the tree's only tab stop)
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const rows = [...(e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"] > .tree-row'))].filter((r) => r.offsetParent !== null);
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const row = rows[at] as HTMLElement;
    const item = row.parentElement as HTMLElement;
    const key = item.dataset.key ?? '';
    const expanded = item.getAttribute('aria-expanded');
    const go = (r: HTMLElement | undefined) => {
      if (!r) return;
      e.preventDefault();
      setFocusKey((r.parentElement as HTMLElement).dataset.key ?? null);
      r.focus();
    };
    if (e.key === 'ArrowDown') go(rows[at + 1]);
    else if (e.key === 'ArrowUp') go(rows[at - 1]);
    else if (e.key === 'Home') go(rows[0]);
    else if (e.key === 'End') go(rows.at(-1));
    else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (expanded === 'false') toggle(key);
      else if (expanded === 'true') go(rows[at + 1]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (expanded === 'true') toggle(key);
      else go(item.parentElement?.closest<HTMLElement>('[role="treeitem"]')?.querySelector<HTMLElement>(':scope > .tree-row') ?? undefined);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      row.click();
    }
  };
  const tabbable = (key: string, isCurrent: boolean) => (focusKey ? focusKey === key : isCurrent) ? 0 : -1;

  const rows = tree.map(({ lesson, steps, sections }) => {
    const progress = getLessonProgress(lesson.id);
    const ids = steps.map((f) => f.step.id);
    const n = countSeen(progress, ids);
    return { lesson, steps, sections, progress, seen: n, total: ids.length, status: lesson.id === currentLessonId ? 'current' : progress.completed ? 'done' : n > 0 ? 'started' : 'new' };
  });
  const seenAll = rows.reduce((a, r) => a + r.seen, 0);
  const totalAll = rows.reduce((a, r) => a + r.total, 0);
  const beats = player && player.count > 1 ? (player.frame + 1) / player.count : 1;

  return (
    <>
      {drawer && <button type="button" className="course-scrim" aria-label="Close the steps list" onClick={closeCourseDrawer} />}
      <aside id="course-sidebar" className={`course${drawer ? ' is-open' : ''}`} aria-label="Course">
        <div ref={scroller} className="course__scroll">
          <div className="course__head">
            <span className="course__title">Course</span>
            <span className="course__count">
              {lessons.length} class{lessons.length === 1 ? '' : 'es'} so far
            </span>
          </div>
          {module && <p className="course__label">MODULE · {module.name.toUpperCase()}</p>}
          <ul className="tree" role="tree" aria-label="Classes, sections and steps" onKeyDown={onKeyDown}>
            {rows.map(({ lesson, sections, seen, status }) => {
              const lk = lesson.id;
              const isOpen = open.has(lk);
              return (
                <li key={lk} role="treeitem" aria-level={1} aria-expanded={isOpen} data-key={lk} className="tree-class">
                  <button type="button" className={`tree-row course__class is-${status}`} tabIndex={tabbable(lk, false)} onClick={() => toggle(lk)} onFocus={() => setFocusKey(lk)}>
                    <span className="course__dot" aria-hidden="true">
                      {status === 'done' ? '✓' : ''}
                    </span>
                    <span className="course__name">
                      Class {lesson.classNumber} · {lesson.title}
                    </span>
                    <span className="sr-only">{status === 'done' ? ' (done)' : status === 'current' ? ' (this class)' : status === 'started' ? ` (${seen} steps seen)` : ' (not started)'}</span>
                    <TreeChevron />
                  </button>
                  <Fold open={isOpen}>
                    <ul role="group" className="tree-sections">
                      {sections.map((sec) => {
                          const sk = `${lk}/${sec.key}`;
                          const secOpen = open.has(sk);
                          const done = sec.steps.filter((f) => getLessonProgress(lk).seen.includes(f.step.id) && !(lk === currentLessonId && f.number === currentStep)).length;
                          const here = lk === currentLessonId && sec.steps.some((f) => f.number === currentStep);
                          const pct = ((done + (here ? beats : 0)) / sec.steps.length) * 100;
                          const complete = done === sec.steps.length;
                          return (
                            <li key={sk} role="treeitem" aria-level={2} aria-expanded={secOpen} data-key={sk} className="tree-section">
                              <button type="button" className={`tree-row tree-section__row${here ? ' is-here' : ''}`} tabIndex={tabbable(sk, false)} onClick={() => toggle(sk)} onFocus={() => setFocusKey(sk)}>
                                <span className="tree-section__title">
                                  <MathText text={sec.title} />
                                </span>
                                <span className={`tree-section__count${complete ? ' is-done' : ''}`}>
                                  {done}/{sec.steps.length}
                                </span>
                                <TreeChevron />
                              </button>
                              <span className="tree-bar" aria-hidden="true">
                                <span className={`tree-bar__fill${complete ? ' is-done' : ''}`} style={{ width: `${Math.min(100, pct)}%` }} />
                              </span>
                              <Fold open={secOpen}>
                                <ul role="group" className="tree-steps">
                                  {sec.steps.map((f) => {
                                      const isCurrent = lk === currentLessonId && f.number === currentStep;
                                      const isSeen = !isCurrent && getLessonProgress(lk).seen.includes(f.step.id);
                                      const m = lk === currentLessonId ? markers?.(f.step.id) : undefined;
                                      const key = `${lk}/${f.number}`;
                                      return (
                                        <li key={key} role="treeitem" aria-level={3} data-key={key} aria-selected={isCurrent}>
                                          <Link
                                            to={stepPath(lk, f.number, search)}
                                            className={`tree-row tree-step${isCurrent ? ' is-current' : isSeen ? ' is-seen' : ''}`}
                                            aria-current={isCurrent ? 'step' : undefined}
                                            tabIndex={tabbable(key, isCurrent)}
                                            onFocus={() => setFocusKey(key)}
                                            onClick={(e) => {
                                              e.preventDefault();
                                              navigate(stepPath(lk, f.number, search));
                                            }}
                                          >
                                            <span className="tree-step__num" aria-hidden="true">
                                              {isSeen ? '✓' : f.number}
                                            </span>
                                            <span className="tree-step__title">
                                              <span className="sr-only">Step {f.number}: </span>
                                              <MathText text={f.step.title} />
                                              {f.step.extraOnly && <span className="tree-step__extra"> · Extra</span>}
                                            </span>
                                            {m && (m.bookmarked || m.review || m.notes) && (
                                              <span className="tree-step__marks" title={[m.bookmarked && 'bookmarked', m.review && 'in review', m.notes && 'has your notes'].filter(Boolean).join(', ')}>
                                                <span aria-hidden="true">
                                                  {m.bookmarked && '★'}
                                                  {m.review && '⟳'}
                                                  {m.notes && '✎'}
                                                </span>
                                                <span className="sr-only">
                                                  {' '}
                                                  ({[m.bookmarked && 'bookmarked', m.review && 'in review', m.notes && 'has your notes'].filter(Boolean).join(', ')})
                                                </span>
                                              </span>
                                            )}
                                          </Link>
                                        </li>
                                      );
                                    })}
                                </ul>
                              </Fold>
                            </li>
                          );
                        })}
                    </ul>
                  </Fold>
                </li>
              );
            })}
          </ul>
          {coming.length > 0 && (
            <>
              <p className="course__label">COMING NEXT</p>
              <ol className="course__coming" start={ROADMAP_ITEMS_TAUGHT + 1}>
                {coming.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
              {roadmap && <p className="course__source">From the course roadmap · Class {roadmap.classNumber} · page {roadmap.page}</p>}
            </>
          )}
          <div className="course__progress">
            <div className="course__progress-text">
              <span>Progress</span>
              <span>
                {seenAll} / {totalAll} steps
              </span>
            </div>
            <div className="course__bar" role="progressbar" aria-label="Steps seen in the course" aria-valuemin={0} aria-valuemax={totalAll} aria-valuenow={seenAll}>
              <div className="course__bar-fill" style={{ width: `${totalAll ? (seenAll / totalAll) * 100 : 0}%` }} />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

/** An open / closed part of the tree: its height animates (CSS); closed, it is inert. */
function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.toggleAttribute('inert', !open);
  }, [open]);
  return (
    <div ref={ref} className={`tree-fold${open ? ' is-open' : ''}`}>
      {children}
    </div>
  );
}

function TreeChevron() {
  return (
    <svg className="tree-chevron" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
