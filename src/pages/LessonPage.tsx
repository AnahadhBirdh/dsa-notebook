// #/lesson/:lessonId/:stepNumber — one step of a lesson.
//
// 1. Find the lesson by id. Unknown id → NotFound. Id of an invalid file → a clear error page.
// 2. Flatten its sections into one numbered step list (src/lib/steps.ts).
// 3. Bad step number (0, 99, "abc"...) → redirect to step 1 (replace, so Back skips the bad URL).
// 4. Draw the step. ← / → keys move between steps; a hidden live region announces the new step.

import { useEffect, useMemo } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { DiagramPlaceholder } from '../components/diagrams/DiagramPlaceholder';
import { StepPanel } from '../components/lesson/StepPanel';
import { StepTimeline } from '../components/lesson/StepTimeline';
import { APP_NAME } from '../config';
import { loadLessons } from '../lib/loadLessons';
import { flattenSteps, parseStepNumber, stepPath } from '../lib/steps';
import type { Lesson } from '../types/lesson';
import { InvalidLessonPage } from './InvalidLessonPage';
import { NotFound } from './NotFound';

export function LessonPage() {
  const { lessonId = '', stepNumber } = useParams();
  const { lessons, invalid } = loadLessons();

  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) {
    const broken = invalid.find((file) => file.fileId === lessonId);
    return broken ? <InvalidLessonPage file={broken} /> : <NotFound />;
  }
  // `key` makes React start fresh when switching to another lesson.
  return <LessonView key={lesson.id} lesson={lesson} rawStepNumber={stepNumber} />;
}

interface LessonViewProps {
  lesson: Lesson;
  rawStepNumber: string | undefined;
}

function LessonView({ lesson, rawStepNumber }: LessonViewProps) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const steps = useMemo(() => flattenSteps(lesson), [lesson]);
  const current = parseStepNumber(rawStepNumber, steps.length);
  const flat = current === null ? undefined : steps[current - 1];

  const prevPath = current !== null && current > 1 ? stepPath(lesson.id, current - 1, search) : null;
  const nextPath =
    current !== null && current < steps.length ? stepPath(lesson.id, current + 1, search) : null;

  // ← / → keyboard navigation (ignored while typing in a field or with modifier keys held).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft' && prevPath) {
        event.preventDefault();
        navigate(prevPath);
      } else if (event.key === 'ArrowRight' && nextPath) {
        event.preventDefault();
        navigate(nextPath);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prevPath, nextPath, navigate]);

  // Browser tab title.
  useEffect(() => {
    if (flat) document.title = `${flat.step.title} · Class ${lesson.classNumber} · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [flat, lesson.classNumber]);

  if (!flat || current === null) {
    return <Navigate to={stepPath(lesson.id, 1, search)} replace />;
  }

  return (
    <div className="lesson-page">
      <header className="lesson-head">
        <Link to="/" className="lesson-head__back">
          <span aria-hidden="true">←</span> All lessons
        </Link>
        <h1 className="lesson-head__title">
          Class {lesson.classNumber} · {lesson.title}
        </h1>
        <p className="lesson-head__progress">
          Step {current} of {steps.length} · {flat.section.title}
        </p>
      </header>

      <div className="lesson-layout">
        <section className="diagram-panel" aria-label="Diagram">
          <DiagramPlaceholder diagram={flat.step.diagram} />
        </section>

        <StepPanel
          step={flat.step}
          classNumber={lesson.classNumber}
          prevPath={prevPath}
          nextPath={nextPath}
        />

        <div className="lesson-layout__timeline">
          <StepTimeline
            steps={steps}
            current={current}
            pathFor={(n) => stepPath(lesson.id, n, search)}
          />
          <p className="keys-hint" aria-hidden="true">
            Tip: use the <kbd>←</kbd> <kbd>→</kbd> keys to move between steps.
          </p>
        </div>
      </div>

      {/* Screen readers announce this whenever the step changes. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Step {current} of {steps.length}: {flat.step.title}
      </div>
    </div>
  );
}
