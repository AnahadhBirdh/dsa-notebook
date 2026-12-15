import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useReviewMode } from '../../lib/reviewMode';
import type { Step } from '../../types/lesson';
import { MathText } from './MathText';
import { ReviewFlag } from './ReviewFlag';
import { SourceBadge } from './SourceBadge';
import { TagChip } from './TagChip';
import { PractiseThisChip } from '../practice/PracticeClassCard';
import { calloutsFor, splitNotes, whyFromAnswer, type ExtraItem } from '../../lib/stepText';
import { useCaveat } from '../../lib/fonts';
import type { PredictState } from '../../user/predict';


export function CalloutCard({ text }: { text: string }) {
  return <p className="notes2__comment"><MathText text={text} /></p>;
}

/** "From the notes · page N": the mentor's lines on ruled paper; app comments under it in plain text. */
export function NotesCard({ notes, page, note }: { notes: string[]; page: number; note?: string }) {
  useCaveat();
  const { paper, comments } = splitNotes(notes);
  return (
    <div className="notes2">
      <p className="panel-label">
        <span className="panel-label__sub">page {page}</span>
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
      {[...comments, ...(note ? [note] : [])].map((c, i) => (
        <p key={i} className="notes2__comment">
          <MathText text={c} />
        </p>
      ))}
    </div>
  );
}

/** Time / Space chips from the step's `complexity` (a small Extra label when we wrote them). */
export function ComplexityChips({ step }: { step: Step }) {
  const cx = step.complexity;
  if (!cx) return null;
  return (
    <p className="why__chips" aria-label="Complexity">
      <span className="cx-chip">Time {cx.time.value}</span>
      <span className="cx-chip">Space {cx.space.value}</span>
      {cx.time.basis && <span>{cx.time.basis}</span>}
      {cx.space.basis && <span>{cx.space.basis}</span>}
    </p>
  );
}

/** "Why": the answer items as numbered points with a bold lead and the Check box. All Extra. */
export function WhyBlock({ step, review }: { step: Step; review: boolean }) {
  const { points, check, note } = whyFromAnswer(step.answer ?? []);
  return (
    <section className={`why${review ? ' is-review' : ''}`} aria-label="Why">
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
                    <MathText text={pt.lead} bold />
                  </strong>
                )}{' '}
                <MathText text={pt.rest} bold />
              </span>
            </li>
          ))}
        </ol>
      )}
      {check && (
        <p className="why__check">
          <span className="why__check-label">CHECK</span>
          <MathText text={check} bold />
        </p>
      )}
      {note && (
        <p className="why__note">
          <MathText text={note} bold />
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

interface NotebookProps {
  step: Step;
  classNumber: number;
  stepNumber: number;
  stepCount: number;
  /** The student's buttons (bookmark, review, my notes). */
  tools?: ReactNode;
  predict: PredictState;
  practiseThis?: { lessonId: string; stepId: string; count: number } | null;
  theory?: TheoryLink[];
  /** Steps without code: shown open in the side column (no ✕). */
  docked: boolean;
  onClose: () => void;
  /** The last step of a class: the class's practice card. */
  after?: ReactNode;
  /** UI v3: open on the page as Block 1 "Read and understand" (no step count, no ✕). The
   *  question's Why shows in the Guess first card instead. */
  inline?: boolean;
}

/**
 * The notebook (docs/UI_V2_5.md section 3): replaces the old step panel. The step header (STEP n / m,
 * tag, the student's tools, ✕), then From the notes (the mentor's lines, exactly as written), Why
 * (after the question is answered), the callouts by kind, the complexity chips, the links.
 * Review mode: the source badge on top and big, the review flag shown.
 */
export function Notebook({ step, classNumber, stepNumber, stepCount, tools, predict, practiseThis = null, theory = [], docked, onClose, after, inline = false }: NotebookProps) {
  const review = useReviewMode();
  const extraOnly = step.extraOnly === true;
  const callouts = calloutsFor(step.tag, step.extra as ExtraItem[] | undefined);
  const answered = predict.answered;
  // inline (UI v3): a step with a Guess first question shows its Why in that card
  const whyHere = !inline || predict.predict === null;

  return (
    <section
      id="notebook"
      className={`notebook${inline ? ' is-inline' : docked ? ' is-docked' : ' is-over'}${extraOnly ? ' is-extra-only' : ''}${extraOnly && review ? ' is-review' : ''}`}
      aria-label={inline ? 'Read and understand: the notes, explained' : 'Notebook: notes, why and tips'}
      {...(docked || inline ? {} : { role: 'dialog', 'aria-modal': false })}
    >
      <header className="notebook__head">
        {!inline && (
          <span className="notebook__count">
            STEP {stepNumber} / {stepCount}
          </span>
        )}
        <TagChip tag={step.tag} />
        <span className="notebook__gap" />
        {tools}
        {!docked && !inline && (
          <button type="button" className="notebook__close" aria-label="Close the notebook" onClick={onClose}>
            ✕
          </button>
        )}
      </header>

      <div className="notebook__body">
        {review && <SourceBadge classNumber={classNumber} source={step.source} prominent />}
        {review && step.reviewFlag && <ReviewFlag text={step.reviewFlag} />}
        {/* The mentor's notes: one line per item, exactly as written; a whole-Extra step says so instead */}
        <h2 className="panel-label">Explanation</h2>
        {step.notes.length > 0 && <NotesCard notes={step.notes} page={step.source.page} note={step.source.note} />}

        {step.answer && whyHere &&
          (answered ? (
            <WhyBlock step={step} review={review} />
          ) : (
            <p className="why-hint">
              Answer the question (<strong>Guess first</strong>, under the notes) to see <strong>why</strong>, step by step.
            </p>
          ))}

        {callouts.map((c, i) => (
          <CalloutCard key={i} text={c.text} />
        ))}
        {answered && <ComplexityChips step={step} />}

        {!review && <SourceBadge classNumber={classNumber} source={step.source} />}
        {practiseThis && <PractiseThisChip {...practiseThis} />}
        {theory.map((t) => (
          <Link key={t.id} to={t.path} className="theory-card">
            <span>Read the theory: {t.title}</span> <span className="theory-card__min">{t.minutes} min</span>
          </Link>
        ))}
        {after}
      </div>
    </section>
  );
}

