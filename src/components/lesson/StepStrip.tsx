// The step strip under the stage (docs/UI_V2.md section 4): the current section's name, "n of m
// done", the ← → hint; a segmented progress bar (one segment per step: done = green, current =
// purple filling with the beats, later = empty); then one card per step of the section plus a
// faded "NEXT SECTION" card. Too many to fit: the row scrolls sideways (snap), current kept in view.

import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { usePlayerState } from '../../lib/playerBus';
import type { FlatStep } from '../../lib/steps';
import { MathText } from './MathText';

interface StepStripProps {
  steps: FlatStep[];
  current: number;
  seen: ReadonlySet<string>;
  pathFor: (n: number) => string;
}

export function StepStrip({ steps, current, seen, pathFor }: StepStripProps) {
  const here = steps.find((f) => f.number === current);
  const player = usePlayerState();
  const row = useRef<HTMLOListElement>(null);
  const currentCard = useRef<HTMLAnchorElement>(null);

  // keep the current card in view inside the row (never scrolls the page)
  useEffect(() => {
    const r = row.current;
    const c = currentCard.current;
    if (!r || !c) return;
    const left = c.offsetLeft - r.offsetLeft;
    if (left < r.scrollLeft || left + c.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = left - 8;
  }, [current]);

  if (!here) return null;
  const section = steps.filter((f) => f.sectionIndex === here.sectionIndex);
  const nextSection = steps.find((f) => f.sectionIndex > here.sectionIndex);
  const done = section.filter((f) => f.number !== current && seen.has(f.step.id)).length;
  const beats = player && player.count > 1 ? (player.frame + 1) / player.count : 1;

  return (
    <section className="strip" aria-label="Steps in this section">
      <div className="strip__head">
        <h2 className="strip__title">
          <MathText text={here.section.title} />
        </h2>
        <span className="strip__done">
          {done} of {section.length} done
        </span>
        <span className="strip__spacer" />
        <span className="strip__keys" aria-hidden="true">
          <kbd>←</kbd>
          <kbd>→</kbd> move between steps
        </span>
      </div>
      <div className="strip__bar" aria-hidden="true">
        {section.map((f) => {
          const isCurrent = f.number === current;
          const pct = isCurrent ? Math.round(beats * 100) : seen.has(f.step.id) ? 100 : 0;
          return (
            <span key={f.number} className={`strip__seg${isCurrent ? ' is-current' : ''}`}>
              <span className="strip__seg-fill" style={{ width: `${pct}%` }} />
            </span>
          );
        })}
      </div>
      <ol ref={row} className="strip__cards">
        {section.map((f) => {
          const isCurrent = f.number === current;
          const isSeen = !isCurrent && seen.has(f.step.id);
          return (
            <li key={f.number}>
              <Link
                ref={isCurrent ? currentCard : undefined}
                to={pathFor(f.number)}
                className={`strip__card${isCurrent ? ' is-current' : isSeen ? ' is-seen' : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="strip__card-top">
                  <span className="strip__num">{isSeen ? '✓' : f.number}</span>
                  <span className="strip__tag">{isCurrent ? 'YOU ARE HERE' : isSeen ? 'SEEN' : 'TO DO'}</span>
                </span>
                <span className="strip__name">
                  <span className="sr-only">Step {f.number}: </span>
                  <MathText text={f.step.title} />
                </span>
              </Link>
            </li>
          );
        })}
        {nextSection && (
          <li>
            <Link to={pathFor(nextSection.number)} className="strip__card is-next">
              <span className="strip__card-top">
                <span className="strip__num">{nextSection.number}</span>
                <span className="strip__tag">NEXT SECTION</span>
              </span>
              <span className="strip__name">
                <MathText text={nextSection.section.title} />
              </span>
            </Link>
          </li>
        )}
      </ol>
    </section>
  );
}
