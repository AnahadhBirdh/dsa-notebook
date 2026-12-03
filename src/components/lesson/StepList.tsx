// The step list: every step by NAME (its title), grouped by section, the current one highlighted.
//   StepList   desktop: a vertical list beside / under the diagram; it scrolls inside its own box
//              to keep the current step in view (the page does not jump).
//   StepPicker phones: a "Step 9 of 24 · Example 3 ▾" button that opens the same list.
// ← → keys keep working (LessonPage).

import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { FlatStep } from '../../lib/steps';
import { MathText } from './MathText';

interface StepListProps {
  steps: FlatStep[];
  current: number;
  pathFor: (stepNumber: number) => string;
  /** Called after a step is picked (the phone dropdown closes). */
  onPick?: () => void;
  /** The student's markers for a step: ★ bookmarked, ⟳ in review, ✎ has notes. */
  markers?: (stepId: string) => { bookmarked: boolean; review: boolean; notes: boolean };
}

interface Group {
  title: string;
  steps: FlatStep[];
}

function groupBySection(steps: FlatStep[]): Group[] {
  const groups: Group[] = [];
  for (const flat of steps) {
    const last = groups[groups.length - 1];
    if (last && last.steps[0]?.sectionIndex === flat.sectionIndex) last.steps.push(flat);
    else groups.push({ title: flat.section.title, steps: [flat] });
  }
  return groups;
}

export function StepList({ steps, current, pathFor, onPick, markers }: StepListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLAnchorElement>(null);

  // Keep the current step in view inside the list (not by scrolling the page).
  useEffect(() => {
    const list = listRef.current;
    const item = currentRef.current;
    if (!list || !item) return;
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 2 + item.offsetHeight / 2;
    }
  }, [current]);

  return (
    <nav className="step-list" aria-label="Steps in this lesson" ref={listRef}>
      {groupBySection(steps).map((group) => (
        <div key={group.steps[0]?.number} className="step-list__group">
          <p className="step-list__section">{group.title}</p>
          <ol className="step-list__steps">
            {group.steps.map((flat) => {
              const isCurrent = flat.number === current;
              const isExtra = flat.step.extraOnly === true;
              return (
                <li key={flat.number}>
                  <Link
                    ref={isCurrent ? currentRef : undefined}
                    to={pathFor(flat.number)}
                    className={`step-list__item${isCurrent ? ' is-current' : ''}${flat.number < current ? ' is-before' : ''}${isExtra ? ' is-extra' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={onPick}
                  >
                    <span className="step-list__num">{flat.number}</span>
                    <span className="step-list__title">
                      <MathText text={flat.step.title} />
                    </span>
                    {isExtra && <span className="step-list__extra">Extra</span>}
                    {markers && <StepMarkers m={markers(flat.step.id)} />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </nav>
  );
}

/** Phones: "Step 9 of 24 · Example 3 ▾", opening the step list. */
export function StepPicker(props: StepListProps & { total: number }) {
  const { steps, current, total } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const title = steps.find((f) => f.number === current)?.step.title ?? '';

  // Close on navigation, Escape, or a tap outside.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div className="step-picker" ref={wrapRef}>
      <button type="button" className="step-picker__button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        <span>
          Step {current} of {total} · <MathText text={title} />
        </span>
        <span className="step-picker__chevron" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div id={panelId} className="step-picker__panel">
          <StepList {...props} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

function StepMarkers({ m }: { m: { bookmarked: boolean; review: boolean; notes: boolean } }) {
  if (!m.bookmarked && !m.review && !m.notes) return null;
  const said = [m.bookmarked && 'bookmarked', m.review && 'in review', m.notes && 'has your notes'].filter(Boolean).join(', ');
  return (
    <span className="step-list__marks" title={said}>
      <span aria-hidden="true">
        {m.bookmarked && '★'}
        {m.review && '⟳'}
        {m.notes && '✎'}
      </span>
      <span className="sr-only"> ({said})</span>
    </span>
  );
}
