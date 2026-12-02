import { useCodeHighlight } from '../../lib/codeHighlight';
import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import type { Step } from '../../types/lesson';
import { GuideIcon } from '../guide/GuideIcon';
import { CodeBlock } from './CodeBlock';
import { ExtraBox, ExtraLabel } from './ExtraBox';
import { MathText } from './MathText';
import { NavButtons } from './NavButtons';
import { ReviewFlag } from './ReviewFlag';
import { SourceBadge } from './SourceBadge';
import { TagChip } from './TagChip';
import { VariablesPanel } from './VariablesPanel';

interface StepPanelProps {
  step: Step;
  classNumber: number;
  prevPath: string | null;
  nextPath: string | null;
  homePath: string;
  /** Whole-Extra step while Notes only is on: show a notice instead of the content. */
  hidden?: boolean;
}

/**
 * The text side of a step: tag · title · notes · Extra · source · Back / Next.
 * Review mode: the source badge moves to the top and grows, the review flag (if any) is shown.
 */
export function StepPanel({ step, classNumber, prevPath, nextPath, homePath, hidden = false }: StepPanelProps) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  const { line: codeLine, variables } = useCodeHighlight();
  const extraOnly = step.extraOnly === true;

  if (hidden) {
    return (
      <section className="step-panel" aria-labelledby="step-title">
        <h2 id="step-title" className="step-panel__title">
          Extra step hidden
        </h2>
        <p className="step-hidden-note">
          This whole step is Extra (not from the class notes), and Notes only is on.
        </p>
        <NavButtons prevPath={prevPath} nextPath={nextPath} homePath={homePath} />
      </section>
    );
  }

  return (
    <section
      className={`step-panel${extraOnly ? ' is-extra-only' : ''}${extraOnly && review ? ' is-review' : ''}`}
      aria-labelledby="step-title"
    >
      {/* The whole step is added content: labeled as such, before anything else. */}
      {extraOnly && <ExtraLabel />}
      {review && <SourceBadge classNumber={classNumber} source={step.source} prominent />}
      {review && step.reviewFlag && <ReviewFlag text={step.reviewFlag} />}

      <TagChip tag={step.tag} />
      <h2 id="step-title" className="step-panel__title">
        <MathText text={step.title} />
      </h2>

      {/* Guide layer: what this step is about. Not the notes: hidden in Notes only mode. */}
      {step.intro && !notesOnly && (
        <p className={`guide step-intro${review ? ' is-review' : ''}`}>
          <span className="guide__label">
            <GuideIcon />
            In this step
          </span>
          <span className="step-intro__text">
            <MathText text={step.intro} />
          </span>
        </p>
      )}

      {/* The mentor's notes: one line per string, rendered exactly as written. */}
      {step.notes.length > 0 && (
        <div className="notes">
          {step.notes.map((line, i) => (
            <p key={i} className="notes__line">
              <MathText text={line} />
            </p>
          ))}
        </div>
      )}

      {step.code && (
        <div className="code-with-vars">
          <CodeBlock code={step.code} highlightLine={codeLine} />
          {variables && <VariablesPanel rows={variables} />}
        </div>
      )}

      {!notesOnly && step.extra && <ExtraBox lines={step.extra} review={review} />}

      {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
      <NavButtons prevPath={prevPath} nextPath={nextPath} homePath={homePath} />
    </section>
  );
}
