import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { runnableCode } from '../../lib/runnableCode';
import { useLearnMode } from '../../lib/learnMode';
import { useReviewMode } from '../../lib/reviewMode';
import type { Step } from '../../types/lesson';
import { CodeBlock } from './CodeBlock';
import { ExtraLabel } from './ExtraBox';
import { MathText } from './MathText';
import { NavButtons } from './NavButtons';
import { ReviewFlag } from './ReviewFlag';
import { SourceBadge } from './SourceBadge';
import { TagChip } from './TagChip';
import { VariablesPanel } from './VariablesPanel';
import { PractiseThisChip } from '../practice/PracticeClassCard';
import { CALLOUT_LABEL, calloutsFor, splitNotes, whyFromAnswer, type CalloutKind, type ExtraItem } from '../../lib/stepText';
import { useCaveat } from '../../lib/fonts';
import type { PredictState } from '../../user/predict';
import { PredictBox } from './PredictBox';

const CALLOUT_ICON: Record<CalloutKind, string> = { picture: '◇', remember: '★', 'watch': '!', cpp: '{}', extra: 'i' };

/** One extra item as a small card: icon, "PICTURE IT · EXTRA", the text (UI v2.4 section 2.5). */
function CalloutCard({ kind, text, review }: { kind: CalloutKind; text: string; review: boolean }) {
  const label = kind === 'extra' ? 'EXTRA · NOT FROM CLASS NOTES' : `${CALLOUT_LABEL[kind]} · EXTRA`;
  return (
    <aside className={`callout2 is-${kind}${review ? ' is-review' : ''}`} aria-label={`${CALLOUT_LABEL[kind].toLowerCase()}: Extra, not from class notes`}>
      <span className="callout2__icon" aria-hidden="true">
        {CALLOUT_ICON[kind]}
      </span>
      <div className="callout2__body">
        <p className="callout2__label">{label}</p>
        <p className="callout2__text">
          <MathText text={text} />
        </p>
      </div>
    </aside>
  );
}

/** "From the notes · page N": the mentor's lines on ruled paper; app comments under it in plain text. */
function NotesCard({ notes, page }: { notes: string[]; page: number }) {
  useCaveat();
  const { paper, comments } = splitNotes(notes);
  return (
    <div className="notes2">
      <p className="panel-label">
        FROM THE NOTES <span className="panel-label__sub">page {page}</span>
      </p>
      {paper.length > 0 && (
        <div className="notes2__paper notes">
          <span className="notes2__margin" aria-hidden="true" />
          {paper.map((l, i) => (
            <p key={i} className={`notes2__line notes__line${l.mono ? ' is-mono' : ''}${i === 0 ? ' is-first' : ''}`}>
              <MathText text={l.text} />
            </p>
          ))}
        </div>
      )}
      {comments.map((c, i) => (
        <p key={i} className="notes2__comment">
          <MathText text={c} />
        </p>
      ))}
    </div>
  );
}

/** "Why": the answer items as numbered points with a bold lead, the Check box and the complexity chips. All Extra. */
function WhyBlock({ step, review }: { step: Step; review: boolean }) {
  const { points, check } = whyFromAnswer(step.answer ?? []);
  const cx = step.complexity;
  const cxExtra = cx && (cx.time.source === 'extra' || cx.space.source === 'extra');
  return (
    <section className={`why${review ? ' is-review' : ''}`} aria-label="Why: Extra, not from class notes">
      <p className="panel-label">
        WHY <span className="panel-label__extra">· EXTRA</span>
      </p>
      {points.length > 0 && (
        <ol className="why__list">
          {points.map((pt, i) => (
            <li key={i} className="why__point">
              <span className="why__n" aria-hidden="true">
                {i + 1}
              </span>
              <span className="why__text">
                {pt.lead && (
                  <strong className="why__lead">
                    <MathText text={pt.lead} />
                  </strong>
                )}{' '}
                <MathText text={pt.rest} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {check && (
        <p className="why__check">
          <span className="why__check-label">CHECK</span>
          <MathText text={check} />
        </p>
      )}
      {cx && (
        <p className="why__chips">
          <span className="cx-chip">Time {cx.time.value}</span>
          <span className="cx-chip">Space {cx.space.value}</span>
          {cxExtra && <span className="cx-chip__extra">Extra</span>}
        </p>
      )}
    </section>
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
  /** Guess first: shown in the panel (UI v2.4), the Why unlocks after a guess. */
  predict?: PredictState;
}

/**
 * The text side of a step: tag · title · notes · Extra · source · Back / Next.
 * Review mode: the source badge moves to the top and grows, the review flag (if any) is shown.
 */
export function StepPanel({ step, classNumber, prevPath, nextPath, homePath, playgroundPath, tools, answerShown = true, codeInStage = false, practiseThis = null, theory = [], stepNumber, stepCount, nextTitle, predict }: StepPanelProps) {
  const review = useReviewMode();
  const mode = useLearnMode();
  const { line: codeLine, variables } = useCodeHighlight();
  const extraOnly = step.extraOnly === true;
  const callouts = calloutsFor(step.tag, step.extra as ExtraItem[] | undefined);
  const hasPredict = Boolean(predict?.predict);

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
        <span className="step-panel__gap" />
        {tools}
      </div>
      <h2 id="step-title" className="step-panel__title">
        <MathText text={step.title} />
      </h2>
      {/* Guide layer: one line about what this step is about (not the notes) */}
      {step.intro && (
        <p className={`guide step-intro2${review ? ' is-review' : ''}`}>
          <MathText text={step.intro} />
        </p>
      )}
      </header>

      <div className="step-panel__body">
      {/* The mentor's notes: one line per item, exactly as written. */}
      {step.notes.length > 0 && <NotesCard notes={step.notes} page={step.source.page} />}

      {predict && hasPredict && (
        <div className="guess-card">
          <PredictBox state={predict} />
        </div>
      )}
      {step.answer &&
        (answerShown ? (
          <WhyBlock step={step} review={review} />
        ) : (
          <p className="why-hint">
            Pick an answer to see <strong>why</strong>, step by step. You can also watch the animation first.
          </p>
        ))}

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
            <span aria-hidden="true">✏️</span> <span>Try it: coming soon (the playground doesn&apos;t run {r.reason} yet)</span>
          </p>
        ) : (
          <Link to={playgroundPath} className="try-it">
            <span aria-hidden="true">✏️</span> <span>Try it: edit &amp; run</span>
          </Link>
        );
      })()}

      {callouts.map((c, i) => (
        <CalloutCard key={i} kind={c.kind} text={c.text} review={review} />
      ))}

      {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
      {practiseThis && <PractiseThisChip {...practiseThis} />}
      {/* Learn: "Read the theory: {title} · n min" links; Revise: small chips */}
      {mode === 'learn' &&
        theory.map((t) => (
          <Link key={t.id} to={t.path} className="theory-card">
            <span>Read the theory: {t.title}</span> <span className="theory-card__min">{t.minutes} min</span>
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
