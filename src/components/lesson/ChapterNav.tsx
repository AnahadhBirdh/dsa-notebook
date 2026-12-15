// UI v3 (docs/UI_V3.md): where the student is, and where Next goes.
//   ChapterBar   under the header: "← Class 3", "Chapter 1 · How to compare 2 algorithms", one dot
//                per step of this chapter (✓ seen, the number on the current one; each a link),
//                "Step 4 of 4". Phones: a thin progress line instead of the dots.
//   ChapterFoot  the end of the column: ← the previous step, Next (inside the chapter), Next chapter
//                (on a chapter's last step, with "Last step of Chapter 1." above), Finish Class N on
//                the last step of the class.
import { Link, useNavigate } from 'react-router';
import type { Chapter, ChapterPlace } from '../../lib/chapters';
import { classPath } from '../../lib/chapters';
import type { FlatStep } from '../../lib/steps';
import { stepPath } from '../../lib/steps';
import { MathText } from './MathText';

interface Marks {
  bookmarked: boolean;
  review: boolean;
  notes: boolean;
}

export function ChapterBar({ lessonId, classNumber, place, steps, current, seen, markers, search }: {
  lessonId: string;
  classNumber: number;
  place: ChapterPlace;
  steps: FlatStep[];
  current: number;
  seen: (stepId: string) => boolean;
  markers?: (stepId: string) => Marks;
  search: string;
}) {
  const { chapter, stepInChapter, stepsInChapter } = place;
  const mine = steps.slice(chapter.firstStep - 1, chapter.lastStep);
  return (
    <nav className="v3-bar" aria-label="Chapter">
      <div className="v3-bar__in">
        <Link className="v3-bar__class" to={classPath(lessonId, search)}>
          <span aria-hidden="true">← </span>Class {classNumber}
        </Link>
        <p className="v3-bar__chapter" data-overflow-ok="" title={`${chapter.label} · ${chapter.title}`}>
          <b>{chapter.label}</b>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">: </span>
          <MathText text={chapter.title} />
        </p>
        <ol className="v3-dots" aria-label={`Steps of ${chapter.label}`}>
          {mine.map((f, k) => {
            const isNow = f.number === current;
            const done = seen(f.step.id);
            const m = markers?.(f.step.id);
            const marks = m ? `${m.bookmarked ? '★' : ''}${m.review ? '⟳' : ''}${m.notes ? '✎' : ''}` : '';
            return (
              <li key={f.step.id}>
                <Link
                  to={stepPath(lessonId, f.number, search)}
                  className={`v3-dot${isNow ? ' is-current' : done ? ' is-done' : ''}`}
                  aria-current={isNow ? 'step' : undefined}
                  aria-label={`Step ${k + 1}: ${f.step.title}${done && !isNow ? ' (seen)' : ''}${marks ? ` ${marks}` : ''}`}
                  title={f.step.title}
                >
                  <span aria-hidden="true">{isNow ? k + 1 : done ? '✓' : ''}</span>
                  {marks && (
                    <span className="v3-dot__mark" aria-hidden="true">
                      {marks.slice(0, 1)}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        <span className="v3-bar__count">
          Step {stepInChapter} of {stepsInChapter}
        </span>
        <span className="v3-bar__line" aria-hidden="true">
          <span style={{ width: `${(stepInChapter / stepsInChapter) * 100}%` }} />
        </span>
      </div>
    </nav>
  );
}

const nameOf = (c: Chapter) => (c.isIntro ? 'Intro' : `${c.label}: ${c.title}`);

export function ChapterFoot({ lessonId, classNumber, place, chapters, steps, current, search, onFinish }: {
  lessonId: string;
  classNumber: number;
  place: ChapterPlace;
  chapters: Chapter[];
  steps: FlatStep[];
  current: number;
  search: string;
  onFinish: () => void;
}) {
  const navigate = useNavigate();
  const { chapter } = place;
  const prev = steps[current - 2];
  const next = steps[current];
  const lastOfChapter = current === chapter.lastStep;
  const nextChapter = lastOfChapter ? chapters.find((c) => c.firstStep === chapter.lastStep + 1) : undefined;
  const prevChapter = prev && current === chapter.firstStep ? chapters.find((c) => c.lastStep === prev.number) : undefined;

  return (
    <div className="v3-foot-wrap">
      {lastOfChapter && (
        <p className="v3-foot__done">
          <b>Last step of {chapter.isIntro ? 'the Intro' : chapter.label}.</b>{' '}
          {nextChapter ? <>Next comes {nextChapter.isIntro ? 'the Intro' : nextChapter.label}, or go back to the </> : <>That is the whole class. Go back to the </>}
          <Link to={classPath(lessonId, search)}>Class {classNumber} page</Link>
          {nextChapter ? ' to pick another chapter.' : '.'}
        </p>
      )}
      <nav className="v3-foot" aria-label="Steps">
        {prev ? (
          <Link className="v3-foot__back" to={stepPath(lessonId, prev.number, search)}>
            <span className="v3-foot__small">← {prevChapter ? (prevChapter.isIntro ? 'Intro' : prevChapter.label) : `Step ${prev.number - chapter.firstStep + 1}`}</span>
            <span className="v3-foot__title" data-overflow-ok="" title={prev.step.title}>
              <MathText text={prev.step.title} />
            </span>
          </Link>
        ) : (
          <Link className="v3-foot__back" to={classPath(lessonId, search)}>
            <span className="v3-foot__small">← Class {classNumber}</span>
            <span className="v3-foot__title">The class page</span>
          </Link>
        )}
        {next ? (
          <button type="button" className="v3-foot__next" onClick={() => navigate(stepPath(lessonId, next.number, search))}>
            <span className="v3-foot__text">
              <span className="v3-foot__small">{nextChapter ? 'Next chapter' : `Next · Step ${next.number - chapter.firstStep + 1}`}</span>
              <span className="v3-foot__title" data-overflow-ok="" title={nextChapter ? nameOf(nextChapter) : next.step.title}>
                <MathText text={nextChapter ? nameOf(nextChapter) : next.step.title} />
              </span>
            </span>
            <span className="v3-foot__arrow" aria-hidden="true">
              →
            </span>
          </button>
        ) : (
          <button type="button" className="v3-foot__next is-finish" onClick={onFinish}>
            <span className="v3-foot__text">
              <span className="v3-foot__small">Done</span>
              <span className="v3-foot__title">Finish Class {classNumber}</span>
            </span>
            <span className="v3-foot__arrow" aria-hidden="true">
              ✓
            </span>
          </button>
        )}
      </nav>
    </div>
  );
}
