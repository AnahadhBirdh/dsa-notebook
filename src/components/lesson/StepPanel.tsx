import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import type { Step } from '../../types/lesson';
import { CodeBlock } from './CodeBlock';
import { ExtraBox } from './ExtraBox';
import { NavButtons } from './NavButtons';
import { ReviewFlag } from './ReviewFlag';
import { SourceBadge } from './SourceBadge';
import { TagChip } from './TagChip';

interface StepPanelProps {
  step: Step;
  classNumber: number;
  prevPath: string | null;
  nextPath: string | null;
  homePath: string;
}

/**
 * The text side of a step: tag · title · notes · Extra · source · Back / Next.
 * Review mode: the source badge moves to the top and grows, the review flag (if any) is shown.
 */
export function StepPanel({ step, classNumber, prevPath, nextPath, homePath }: StepPanelProps) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();

  return (
    <section className="step-panel" aria-labelledby="step-title">
      {review && <SourceBadge classNumber={classNumber} source={step.source} prominent />}
      {review && step.reviewFlag && <ReviewFlag text={step.reviewFlag} />}

      <TagChip tag={step.tag} />
      <h2 id="step-title" className="step-panel__title">
        {step.title}
      </h2>

      {/* The mentor's notes: one line per string, rendered exactly as written. */}
      <div className="notes">
        {step.notes.map((line, i) => (
          <p key={i} className="notes__line">
            {line}
          </p>
        ))}
      </div>

      {step.code && <CodeBlock code={step.code} />}

      {!notesOnly && step.extra && <ExtraBox lines={step.extra} review={review} />}

      {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
      <NavButtons prevPath={prevPath} nextPath={nextPath} homePath={homePath} />
    </section>
  );
}
