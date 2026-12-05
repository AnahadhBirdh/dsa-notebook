import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { runnableCode } from '../../lib/runnableCode';
import { useLearnMode } from '../../lib/learnMode';
import { useReviewMode } from '../../lib/reviewMode';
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
import { PractiseThisChip } from '../practice/PracticeClassCard';

/** A theory page for this step (docs/LEARN_MODE.md "Read the theory"). */
export interface TheoryLink {
  id: string;
  title: string;
  minutes: number;
  path: string;
}

interface StepPanelProps {
  /** Theory pages for this step: a card under the title (Learn), a chip at the bottom (Revise). */
  theory?: TheoryLink[];
  step: Step;
  classNumber: number;
  prevPath: string | null;
  nextPath: string | null;
  homePath: string;
  /** Where "✏️ Try it: edit & run" opens this step's code in the playground. */
  playgroundPath?: string;
  /** The student's buttons (bookmark, review, my notes): shown under the title. */
  tools?: ReactNode;
  /** "Guess first" steps: the `answer` is shown only after the guess (or "Show answer"). */
  answerShown?: boolean;
  /** The code (and Variables) are shown in the stage under the animation, not here. */
  codeInStage?: boolean;
  /** Practice questions based on this step: "Practise this: 2 questions". */
  practiseThis?: { lessonId: string; stepId: string; count: number } | null;
}

/**
 * The text side of a step: tag · title · notes · Extra · source · Back / Next.
 * Review mode: the source badge moves to the top and grows, the review flag (if any) is shown.
 */
export function StepPanel({ step, classNumber, prevPath, nextPath, homePath, playgroundPath, tools, answerShown = true, codeInStage = false, practiseThis = null, theory = [] }: StepPanelProps) {
  const review = useReviewMode();
  const mode = useLearnMode();
  const { line: codeLine, variables } = useCodeHighlight();
  const extraOnly = step.extraOnly === true;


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
      {tools}
      {mode === 'learn' &&
        theory.map((t) => (
          <Link key={t.id} to={t.path} className="theory-card">
            <span aria-hidden="true">📖</span> Read the theory: <strong>{t.title}</strong> <span className="theory-card__min">({t.minutes} min)</span>
          </Link>
        ))}

      {/* Guide layer: what this step is about (not the notes: guide style). */}
      {step.intro && (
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

      {step.code && !codeInStage && (
        <div className="code-with-vars">
          <CodeBlock code={step.code} highlightLine={codeLine} />
          {variables && <VariablesPanel rows={variables} />}
        </div>
      )}
      {step.code && playgroundPath && (() => {
        const r = runnableCode(step);
        if (r.kind === 'template') return null;
        return r.kind === 'coming-soon' ? (
          <p className="try-it is-soon">
            <span aria-hidden="true">✏️</span> Try it: coming soon (the playground doesn't run {r.reason} yet)
          </p>
        ) : (
          <Link to={playgroundPath} className="try-it">
            <span aria-hidden="true">✏️</span> Try it: edit &amp; run
          </Link>
        );
      })()}

      {mode === 'revise' && theory.length > 0 && (
        <p className="theory-chips">
          {theory.map((t) => (
            <Link key={t.id} to={t.path} className="theory-chip">
              📖 {t.title}
            </Link>
          ))}
        </p>
      )}
      {step.extra && <ExtraBox lines={step.extra} review={review} />}
      {step.answer &&
        (answerShown ? (
          <ExtraBox title="Answer" lines={step.answer} review={review} />
        ) : (
          <p className="answer-hidden">🔒 The answer is hidden until you make your guess (or press "Show answer").</p>
        ))}

      {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
      {practiseThis && <PractiseThisChip {...practiseThis} />}
      <NavButtons prevPath={prevPath} nextPath={nextPath} homePath={homePath} />
    </section>
  );
}
