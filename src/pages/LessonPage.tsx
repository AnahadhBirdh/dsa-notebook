// #/lesson/:lessonId/:stepNumber — one step of a lesson.
//
// 1. Find the lesson by id. Unknown id → NotFound. Id of an invalid file → a clear error page.
// 2. Flatten its sections into one numbered step list (src/lib/steps.ts).
// 3. Bad step number (0, 99, "abc"...) → redirect to step 1 (replace, so Back skips the bad URL).
// 4. Draw the step. ← / → keys move between steps; a hidden live region announces the new step.
// 5. Mark the step as seen (progress); on the last step, show the practice questions.
// 6. Notes only mode: `extraOnly` steps are skipped by Back / Next / ← → and hidden in the timeline.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { DiagramPanel } from '../components/lesson/DiagramPanel';
import { ProgressBar } from '../components/lesson/ProgressBar';
import { StepPanel } from '../components/lesson/StepPanel';
import { StepList, StepPicker } from '../components/lesson/StepList';
import { PracticeSection } from '../components/practice/PracticeSection';
import { APP_NAME } from '../config';
import { CodeHighlightContext, type CodeHighlight } from '../lib/codeHighlight';
import type { VariableRow } from '../lib/variables';
import { loadLessons } from '../lib/loadLessons';
import { countSeen, markStepSeen, useLessonProgress } from '../lib/progress';
import { useSettings } from '../lib/settings/settingsContext';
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
  const progress = useLessonProgress(lesson.id);
  const { notesOnly } = useSettings();
  const homePath = `/${search}`;

  // The steps a reader can move between: in Notes only mode, whole-Extra steps are skipped.
  const reachable = useMemo(
    () => (notesOnly ? steps.filter((f) => !f.step.extraOnly) : steps),
    [steps, notesOnly],
  );
  const hiddenNumbers = useMemo(
    () => new Set(steps.filter((f) => !reachable.includes(f)).map((f) => f.number)),
    [steps, reachable],
  );
  const prevStep = current === null ? undefined : reachable.filter((f) => f.number < current).at(-1);
  const nextStep = current === null ? undefined : reachable.find((f) => f.number > current);
  const prevPath = prevStep ? stepPath(lesson.id, prevStep.number, search) : null;
  const nextPath = nextStep ? stepPath(lesson.id, nextStep.number, search) : null;
  const isLast = current !== null && nextStep === undefined;
  /** This step is whole-Extra and Notes only is on: show a notice instead of its content. */
  const hiddenByNotesOnly = notesOnly && flat?.step.extraOnly === true;

  // Code line + Variables panel driven by an animated diagram (factor-scan codeSync).
  // Both belong to one step: a value left from another step is ignored.
  const [codeLine, setCodeLine] = useState<{ stepId: string; line: number | null } | null>(null);
  const [codeVars, setCodeVars] = useState<{ stepId: string; rows: VariableRow[] | null } | null>(null);
  const currentId = flat?.step.id;
  const setLine = useCallback(
    (line: number | null) => {
      if (currentId) setCodeLine({ stepId: currentId, line });
    },
    [currentId],
  );
  const setVariables = useCallback(
    (rows: VariableRow[] | null) => {
      if (currentId) setCodeVars({ stepId: currentId, rows });
    },
    [currentId],
  );
  const codeHighlight = useMemo<CodeHighlight>(
    () => ({
      line: codeLine && codeLine.stepId === currentId ? codeLine.line : null,
      setLine,
      variables: codeVars && codeVars.stepId === currentId ? codeVars.rows : null,
      setVariables,
    }),
    [codeLine, codeVars, currentId, setLine, setVariables],
  );

  // ← / → keyboard navigation (ignored while typing in a field or with modifier keys held).
  // The target is worked out at the moment of the key press, from the URL (which changes at
  // once on navigate), not from the last render: so pressing ← twice quickly really moves
  // two steps, even before React has redrawn the page.
  const navData = useRef({ reachable, lessonId: lesson.id, search });
  useEffect(() => {
    navData.current = { reachable, lessonId: lesson.id, search };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const { reachable: list, lessonId, search: query } = navData.current;
      const match = /\/lesson\/[^/]+\/(\d+)/.exec(window.location.hash);
      if (!match) return;
      const now = Number(match[1]);
      const to =
        event.key === 'ArrowLeft'
          ? list.filter((f) => f.number < now).at(-1)
          : list.find((f) => f.number > now);
      if (!to) return;
      event.preventDefault();
      navigate(stepPath(lessonId, to.number, query));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  // Progress: this step has been seen; reaching the last step completes the lesson.
  const currentStepId = flat?.step.id;
  useEffect(() => {
    if (currentStepId) markStepSeen(lesson.id, currentStepId, isLast);
  }, [lesson.id, currentStepId, isLast]);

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
        <Link to={homePath} className="lesson-head__back">
          <span aria-hidden="true">←</span> All lessons
        </Link>
        <h1 className="lesson-head__title">
          Class {lesson.classNumber} · {lesson.title}
        </h1>
        <p className="lesson-head__progress">
          Step {current} of {steps.length} · {flat.section.title}
        </p>
        {/* Phones: the step list as a dropdown, right under the lesson title */}
        <StepPicker
          steps={steps}
          current={current}
          total={steps.length}
          pathFor={(n) => stepPath(lesson.id, n, search)}
          hidden={hiddenNumbers}
        />
        <ProgressBar
          seen={countSeen(progress, steps.map((f) => f.step.id))}
          total={steps.length}
          completed={progress.completed}
        />
      </header>

      <CodeHighlightContext.Provider value={codeHighlight}>
      <div className="lesson-layout">
        <DiagramPanel lesson={lesson} step={flat.step} hidden={hiddenByNotesOnly} />

        <StepPanel
          step={flat.step}
          classNumber={lesson.classNumber}
          prevPath={prevPath}
          nextPath={nextPath}
          homePath={homePath}
          hidden={hiddenByNotesOnly}
        />

        <div className="lesson-layout__timeline">
          <StepList
            steps={steps}
            current={current}
            pathFor={(n) => stepPath(lesson.id, n, search)}
            hidden={hiddenNumbers}
          />
          <p className="keys-hint" aria-hidden="true">
            Tip: use the <kbd>←</kbd> <kbd>→</kbd> keys to move between steps.
          </p>
        </div>
      </div>
      </CodeHighlightContext.Provider>

      {isLast && lesson.practice && !notesOnly && <PracticeSection practice={lesson.practice} />}
      {isLast && lesson.practice && notesOnly && (
        <p className="practice-hidden">Practice questions are hidden: they are Extra and Notes only is on.</p>
      )}

      {/* Screen readers announce this whenever the step changes. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Step {current} of {steps.length}: {flat.step.title}
      </div>
    </div>
  );
}
