// The course sidebar (docs/UI_V2.md section 2): "Course" + how many classes, the roadmap's module
// label, one row per class with a status dot (done = filled green ✓, current = purple ring on an
// ink-soft row, not started = grey ring), "Coming next" (the roadmap's later items, greyed), and a
// green progress bar "seen / total steps". Below 760px it is a drawer opened from the header.

import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { ROADMAP_ITEMS_TAUGHT } from '../../config';
import { closeCourseDrawer, useCourseDrawer } from '../../lib/courseDrawer';
import { loadLessons } from '../../lib/loadLessons';
import { countSeen, getLessonProgress, useProgressVersion } from '../../lib/progress';
import { findRoadmap } from '../../lib/roadmap';
import { flattenSteps } from '../../lib/steps';

export function CourseSidebar({ currentLessonId }: { currentLessonId: string }) {
  const { lessons } = loadLessons();
  useProgressVersion();
  const open = useCourseDrawer();
  const { pathname } = useLocation();
  const roadmap = findRoadmap(lessons);
  const module = roadmap?.diagram.groups[0];
  const coming = module?.items.slice(ROADMAP_ITEMS_TAUGHT) ?? [];

  // the drawer closes on navigation and with Escape
  useEffect(() => closeCourseDrawer(), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeCourseDrawer();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const rows = lessons.map((lesson) => {
    const ids = flattenSteps(lesson).map((f) => f.step.id);
    const progress = getLessonProgress(lesson.id);
    const n = countSeen(progress, ids);
    const status = lesson.id === currentLessonId ? 'current' : progress.completed ? 'done' : n > 0 ? 'started' : 'new';
    return { lesson, status, seen: n, total: ids.length };
  });
  const seen = rows.reduce((sum, r) => sum + r.seen, 0);
  const total = rows.reduce((sum, r) => sum + r.total, 0);

  return (
    <>
      {open && <button type="button" className="course-scrim" aria-label="Close the course list" onClick={closeCourseDrawer} />}
      <aside id="course-sidebar" className={`course${open ? ' is-open' : ''}`} aria-label="Course">
        <div className="course__head">
          <span className="course__title">Course</span>
          <span className="course__count">
            {lessons.length} class{lessons.length === 1 ? '' : 'es'} so far
          </span>
        </div>
        {module && <p className="course__label">MODULE · {module.name.toUpperCase()}</p>}
        <ol className="course__classes">
          {rows.map(({ lesson, status }) => (
            <li key={lesson.id}>
              <Link
                to={`/lesson/${lesson.id}/1`}
                className={`course__class is-${status}`}
                aria-current={status === 'current' ? 'page' : undefined}
              >
                <span className="course__dot" aria-hidden="true">
                  {status === 'done' ? '✓' : ''}
                </span>
                <span className="course__name">
                  Class {lesson.classNumber} · {lesson.title}
                </span>
                <span className="sr-only">
                  {status === 'done' ? ' (done)' : status === 'current' ? ' (you are here)' : status === 'started' ? ' (started)' : ' (not started)'}
                </span>
              </Link>
            </li>
          ))}
        </ol>
        {coming.length > 0 && (
          <>
            <p className="course__label">COMING NEXT</p>
            <ol className="course__coming" start={ROADMAP_ITEMS_TAUGHT + 1}>
              {coming.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
            {roadmap && <p className="course__source">From the course roadmap · Class {roadmap.classNumber} · page {roadmap.page}</p>}
          </>
        )}
        <div className="course__progress">
          <div className="course__progress-text">
            <span>Progress</span>
            <span>
              {seen} / {total} steps
            </span>
          </div>
          <div className="course__bar" role="progressbar" aria-label="Steps seen in the course" aria-valuemin={0} aria-valuemax={total} aria-valuenow={seen}>
            <div className="course__bar-fill" style={{ width: `${total ? (seen / total) * 100 : 0}%` }} />
          </div>
        </div>
      </aside>
    </>
  );
}
