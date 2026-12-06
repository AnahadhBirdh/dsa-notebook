import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useLearnMode } from '../../lib/learnMode';
import { useReviewMode } from '../../lib/reviewMode';
import type { Step } from '../../types/lesson';
import { ExtraLabel } from './ExtraBox';
import { MathText } from './MathText';
import { ReviewFlag } from './ReviewFlag';
import { SourceBadge } from './SourceBadge';
import { TagChip } from './TagChip';
import { PractiseThisChip } from '../practice/PracticeClassCard';
import { CALLOUT_LABEL, calloutsFor, splitNotes, whyFromAnswer, type CalloutKind, type ExtraItem } from '../../lib/stepText';
import { useCaveat } from '../../lib/fonts';
import type { PredictState } from '../../user/predict';

const CALLOUT_ICON: Record<CalloutKind, string> = { picture: '◇', remember: '★', 'watch': '!', cpp: '{}', extra: 'i' };

/** One extra item as a small card: icon, "PICTURE IT · EXTRA", the text (UI v2.4 section 2.5). */
export function CalloutCard({ kind, text, review }: { kind: CalloutKind; text: string; review: boolean }) {
  const label = kind === 'extra' ? 'EXTRA · NOT FROM CLASS NOTES' : `${CALLOUT_LABEL[kind]} · EXTRA`;
  return (
    <aside className={`callout2 is-${kind}${review ? ' is-review' : ''}`} aria-label={`${CALLOUT_LABEL[kind].toLowerCase()}: Extra, not from class notes`}>
      <span className="callout2__icon" aria-hidden="true">
        {CALLOUT_ICON[kind]}
      </span>
      <div className="callout2__body">
        <p className="callout2__label">{label}</p>
        <p className="callout2__text">
          <MathText text={text} bold />
        </p>
      </div>
    </aside>
  );
}

/** "From the notes · page N": the mentor's lines on ruled paper; app comments under it in plain text. */
export function NotesCard({ notes, page, note }: { notes: string[]; page: number; note?: string }) {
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
  const extra = cx.time.source === 'extra' || cx.space.source === 'extra';
  return (
    <p className="why__chips" aria-label="Complexity">
      <span className="cx-chip">Time {cx.time.value}</span>
      <span className="cx-chip">Space {cx.space.value}</span>
      {extra && <span className="cx-chip__extra">Extra</span>}
    </p>
  );
}

/** "Why": the answer items as numbered points with a bold lead and the Check box. All Extra. */
export function WhyBlock({ step, review }: { step: Step; review: boolean }) {
  const { points, check, note } = whyFromAnswer(step.answer ?? []);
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
}

/**
 * The notebook (docs/UI_V2_5.md section 3): replaces the old step panel. The step header (STEP n / m,
 * tag, the student's tools, ✕), then From the notes (the mentor's lines, exactly as written), Why
 * (after the question is answered), the callouts by kind, the complexity chips, the links.
 * Review mode: the source badge on top and big, the review flag shown.
 */
export function Notebook({ step, classNumber, stepNumber, stepCount, tools, predict, practiseThis = null, theory = [], docked, onClose, after }: NotebookProps) {
  const review = useReviewMode();
  const mode = useLearnMode();
  const extraOnly = step.extraOnly === true;
  const callouts = calloutsFor(step.tag, step.extra as ExtraItem[] | undefined);
  const answered = predict.answered;

  return (
    <section
      id="notebook"
      className={`notebook${docked ? ' is-docked' : ' is-over'}${extraOnly ? ' is-extra-only' : ''}${extraOnly && review ? ' is-review' : ''}`}
      aria-label="Notebook: notes, why and tips"
      {...(docked ? {} : { role: 'dialog', 'aria-modal': false })}
    >
      <header className="notebook__head">
        <span className="notebook__count">
          STEP {stepNumber} / {stepCount}
        </span>
        <TagChip tag={step.tag} />
        <span className="notebook__gap" />
        {tools}
        {!docked && (
          <button type="button" className="notebook__close" aria-label="Close the notebook" onClick={onClose}>
            ✕
          </button>
        )}
      </header>

      <div className="notebook__body">
        {extraOnly && <ExtraLabel />}
        {review && <SourceBadge classNumber={classNumber} source={step.source} prominent />}
        {review && step.reviewFlag && <ReviewFlag text={step.reviewFlag} />}
        {/* The mentor's notes: one line per item, exactly as written; a whole-Extra step says so instead */}
        {extraOnly ? (
          <p className="extra-only-card">This whole step is Extra, not from the class notes.</p>
        ) : (
          step.notes.length > 0 && <NotesCard notes={step.notes} page={step.source.page} note={step.source.note} />
        )}

        {step.answer &&
          (answered ? (
            <WhyBlock step={step} review={review} />
          ) : (
            <p className="why-hint">
              Answer the question (the <strong>? Question</strong> chip above the scene) to see <strong>why</strong>, step by step.
            </p>
          ))}

        {callouts.map((c, i) => (
          <CalloutCard key={i} kind={c.kind} text={c.text} review={review} />
        ))}
        {answered && <ComplexityChips step={step} />}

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
        {after}
      </div>
    </section>
  );
}

/** The slim tab on the right edge: book icon, NOTEBOOK · NOTES · WHY · TIPS, the N key. */
export function NotebookTab({ open, docked, onToggle, glow }: { open: boolean; docked: boolean; onToggle: () => void; glow: boolean }) {
  return (
    <div className={`nb-tab${open ? ' is-open' : ''}${docked ? ' is-docked' : ''}${glow ? ' is-glow' : ''}`}>
      <button
        type="button"
        className="nb-tab__btn"
        aria-expanded={open}
        aria-controls="notebook"
        aria-label={docked ? 'Notebook (open beside the scene)' : open ? 'Close the notebook (N)' : 'Open the notebook: notes, why, tips (N)'}
        onClick={onToggle}
      >
        <svg className="nb-tab__icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
        <span className="nb-tab__label" aria-hidden="true">
          NOTEBOOK · NOTES · WHY · TIPS
        </span>
        <kbd className="nb-tab__key" aria-hidden="true">
          N
        </kbd>
      </button>
      {glow && (
        <span className="nb-tab__tip" role="status">
          The mentor&apos;s notes are here
        </span>
      )}
    </div>
  );
}
