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
import { splitCallouts, type Callout } from '../../lib/callouts';

const CALLOUT_NAME = { picture: 'Picture it', notice: 'Notice', careful: 'Careful' } as const;

/** Picture it (green, bulb) · Notice (purple) · Careful (red, !): extra lines, still labelled Extra. */
function CalloutBox({ callout, review }: { callout: Callout; review: boolean }) {
  return (
    <aside className={`callout is-${callout.kind}${review ? ' is-review' : ''}`} aria-label={`${CALLOUT_NAME[callout.kind]}: Extra, not from class notes`}>
      <span className="callout__icon" aria-hidden="true">
        {callout.kind === 'picture' ? (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z" />
          </svg>
        ) : callout.kind === 'careful' ? (
          '!'
        ) : (
          'i'
        )}
      </span>
      <div>
        <p className="callout__label">
          {CALLOUT_NAME[callout.kind].toUpperCase()} <span className="callout__extra">· Extra — not from class notes</span>
        </p>
        <p className="callout__text">
          <MathText text={callout.text} />
        </p>
      </div>
    </aside>
  );
}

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
  /** "STEP 8 / 18" */
  stepNumber?: number;
  stepCount?: number;
  /** The next step's title, for "Next: {title} →". */
  nextTitle?: string;
}

/**
 * The text side of a step: tag · title · notes · Extra · source · Back / Next.
 * Review mode: the source badge moves to the top and grows, the review flag (if any) is shown.
 */
export function StepPanel({ step, classNumber, prevPath, nextPath, homePath, playgroundPath, tools, answerShown = true, codeInStage = false, practiseThis = null, theory = [], stepNumber, stepCount, nextTitle }: StepPanelProps) {
  const review = useReviewMode();
  const mode = useLearnMode();
  const { line: codeLine, variables } = useCodeHighlight();
  const extraOnly = step.extraOnly === true;
  const { callouts, rest: extraLines } = splitCallouts(step.tag, step.extra);

  return (
    <section
      className={`step-panel${extraOnly ? ' is-extra-only' : ''}${extraOnly && review ? ' is-review' : ''}`}
      aria-labelledby="step-title"
    >
      {/* UI v2.2 section 3: a fixed header, a body that scrolls, a fixed footer with Next */}
      <header className="step-panel__header">
      {/* The whole step is added content: labeled as such, before anything else. */}
      {extraOnly && <ExtraLabel />}
      {review && <SourceBadge classNumber={classNumber} source={step.source} prominent />}
      {review && step.reviewFlag && <ReviewFlag text={step.reviewFlag} />}

      <div className="step-panel__top">
        {stepNumber !== undefined && stepCount !== undefined && (
          <span className="step-panel__count">
            STEP {stepNumber} / {stepCount}
          </span>
        )}
        <TagChip tag={step.tag} />
      </div>
      <h2 id="step-title" className="step-panel__title">
        <MathText text={step.title} />
      </h2>
      {tools}
      </header>

      <div className="step-panel__body">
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

      {callouts.map((c, i) => (
        <CalloutBox key={i} callout={c} review={review} />
      ))}
      {extraLines.length > 0 && <ExtraBox lines={extraLines} review={review} />}
      {step.answer &&
        (answerShown ? (
          <ExtraBox title="Answer" lines={step.answer} review={review} />
        ) : (
          <p className="answer-hidden">🔒 The answer is hidden until you make your guess (or press "Show answer").</p>
        ))}

      {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
      {practiseThis && <PractiseThisChip {...practiseThis} />}
      {/* Learn: "Read the theory: {title} · n min" links; Revise: small chips */}
      {mode === 'learn' &&
        theory.map((t) => (
          <Link key={t.id} to={t.path} className="theory-card">
            Read the theory: {t.title} <span className="theory-card__min">{t.minutes} min</span>
          </Link>
        ))}
      {mode === 'revise' && theory.length > 0 && (
        <p className="theory-chips">
          {theory.map((t) => (
            <Link key={t.id} to={t.path} className="theory-chip">
              📖 {t.title}
            </Link>
          ))}
        </p>
      )}
      </div>

      <footer className="step-panel__footer">
        <p className="step-panel__upnext" aria-hidden="true">
          <span>{nextPath ? 'Up next' : 'Last step of this class'}</span>
          {nextPath && (
            <span>
              <kbd>Shift</kbd> + <kbd>→</kbd>
            </span>
          )}
        </p>
        <NavButtons prevPath={prevPath} nextPath={nextPath} homePath={homePath} nextTitle={nextTitle} finishLabel={`Finish Class ${classNumber}`} />
      </footer>
    </section>
  );
}
