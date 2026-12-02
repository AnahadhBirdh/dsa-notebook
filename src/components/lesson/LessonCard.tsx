import { Link, useLocation } from 'react-router';
import { countSeen, useLessonProgress } from '../../lib/progress';
import { isReviewSearch } from '../../lib/reviewMode';
import type { Lesson } from '../../types/lesson';

/** One lesson in the home page list: title, step count, progress (and review flags in Review mode). */
export function LessonCard({ lesson }: { lesson: Lesson }) {
  const { search } = useLocation();
  const review = isReviewSearch(search);
  const progress = useLessonProgress(lesson.id);
  const steps = lesson.sections.flatMap((section) => section.steps);
  const seen = countSeen(progress, steps.map((step) => step.id));
  const flags = steps.filter((step) => step.reviewFlag !== undefined).length;
  const percent = Math.round((seen / steps.length) * 100);

  return (
    <Link to={`/lesson/${lesson.id}/1${search}`} className="lesson-card">
      <span className="lesson-card__title">
        Class {lesson.classNumber} · {lesson.title}
      </span>
      <span className="lesson-card__meta">
        {progress.completed ? (
          <span className="lesson-card__done">
            <span aria-hidden="true">✓</span> Completed
          </span>
        ) : seen > 0 ? (
          `${seen} of ${steps.length} steps seen`
        ) : (
          `${steps.length} steps`
        )}
        {review && flags > 0 && (
          <span className="lesson-card__flags">
            <span aria-hidden="true">⚑</span> {flags} review flag{flags === 1 ? '' : 's'}
          </span>
        )}
      </span>
      {seen > 0 && (
        <span className="lesson-card__bar" aria-hidden="true">
          <span className={progress.completed ? 'is-complete' : undefined} style={{ width: `${percent}%` }} />
        </span>
      )}
    </Link>
  );
}
