import { Link } from 'react-router';
import type { FlatStep } from '../../lib/steps';

interface StepTimelineProps {
  steps: FlatStep[];
  current: number;
  /** Builds the link for a step number (keeps ?review=1 etc.). */
  pathFor: (stepNumber: number) => string;
}

interface SectionGroup {
  title: string;
  steps: FlatStep[];
}

function groupBySection(steps: FlatStep[]): SectionGroup[] {
  const groups: SectionGroup[] = [];
  for (const flat of steps) {
    const last = groups[groups.length - 1];
    if (last && last.steps[0]?.sectionIndex === flat.sectionIndex) last.steps.push(flat);
    else groups.push({ title: flat.section.title, steps: [flat] });
  }
  return groups;
}

/** All steps as numbered dots, grouped under their section titles. Click one to jump to it. */
export function StepTimeline({ steps, current, pathFor }: StepTimelineProps) {
  return (
    <nav className="timeline" aria-label="Steps in this lesson">
      {groupBySection(steps).map((group) => (
        <div key={group.steps[0]?.number} className="timeline__group">
          <p className="timeline__section">{group.title}</p>
          <ol className="timeline__steps">
            {group.steps.map((flat) => {
              const isCurrent = flat.number === current;
              return (
                <li key={flat.number}>
                  <Link
                    to={pathFor(flat.number)}
                    className={`timeline__dot${isCurrent ? ' is-current' : ''}${flat.number < current ? ' is-before' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={`Step ${flat.number}: ${flat.step.title}`}
                    title={flat.step.title}
                  >
                    {flat.number}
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
