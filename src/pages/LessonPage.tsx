// #/lesson/:lessonId/:stepNumber — one step of a lesson.
//
// 1. Find the lesson by id. Unknown id → NotFound. Id of an invalid file → a clear error page.
// 2. Flatten its sections into one numbered step list (src/lib/steps.ts).
// 3. Bad step number (0, 99, "abc"...) → redirect to step 1 (replace, so Back skips the bad URL).
// 4. Draw the step. ← / → keys move between steps; a hidden live region announces the new step.
// 5. Mark the step as seen (progress); on the last step, show the practice questions.
// 6. The "Ask" AI assistant: told the current lesson and step on every render.
// 7. My Notes (docs/MY_NOTES.md): bookmark / review / notes buttons, ★ ⟳ ✎ markers in the step
//    list, the notes drawer, "Add to my notes" on selected text; keys b (bookmark) and n (notes).
//    The mentor's Review mode never shows a student's notes.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { AskAssistant } from '../components/assistant/AskAssistant';
import { NotesDrawer } from '../components/user/NotesDrawer';
import { SelectionTools } from '../components/user/SelectionTools';
import { StepTools } from '../components/user/StepTools';
import { isReviewSearch } from '../lib/reviewMode';
import { toggleBookmark } from '../user/actions';
import { useUser } from '../user/context';
import { notesForStep, stepKey } from '../user/model';
import { usePredict } from '../user/predict';
import { CodeDock } from '../components/lesson/CodeDock';
import { VariablesPanel } from '../components/lesson/VariablesPanel';
import { LaneCodeContext } from '../lib/laneCode';
import { runnableCode } from '../lib/runnableCode';
import { DiagramPanel } from '../components/lesson/DiagramPanel';
import { StepPanel } from '../components/lesson/StepPanel';
import { StageCard, StepColumn } from '../components/lesson/StageCard';
import { useNoShrink } from '../lib/useNoShrink';
import { StatePanel } from '../components/lesson/StatePanel';
import { MathText } from '../components/lesson/MathText';
import { CourseSidebar } from '../components/layout/CourseSidebar';
import { toggleCourseDrawer } from '../lib/courseDrawer';
import { playerAction, togglePlayer } from '../lib/playerBus';
import { PracticeSection } from '../components/practice/PracticeSection';
import { PracticeClassCard } from '../components/practice/PracticeClassCard';
import { practiceFileFor, questionsForStep } from '../lib/practice/load';
import { APP_NAME } from '../config';
import { CodeHighlightContext, type CodeHighlight, type CodeLine } from '../lib/codeHighlight';
import type { VariableRow } from '../lib/variables';
import { loadLessons } from '../lib/loadLessons';
import { markStepSeen } from '../lib/progress';
import { flattenSteps, parseStepNumber, stepPath } from '../lib/steps';
import type { Lesson } from '../types/lesson';
import { InvalidLessonPage } from './InvalidLessonPage';
import { NotFound } from './NotFound';
import { learnStep } from '../lib/learn';
import { conceptPage } from '../lib/concepts';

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
  const homePath = `/${search}`;
  const mentorReview = isReviewSearch(search);
  const user = useUser();
  const key = flat ? stepKey(lesson.id, flat.step.id) : null;
  const [notesOpen, setNotesOpen] = useState(false);
  const predictState = usePredict(key ?? '', flat?.step.interaction);
  const markers = useCallback(
    (stepId: string) => {
      const k = stepKey(lesson.id, stepId);
      const m = user.data.marks[k];
      return { bookmarked: m?.bookmarked === true, review: m?.review !== undefined, notes: notesForStep(user.data, k).length > 0 };
    },
    [lesson.id, user.data],
  );

  // b: bookmark this step · n: my notes for this step (not while typing, not in Review mode).
  const keyRef = useRef(key);
  useEffect(() => {
    keyRef.current = key;
  });
  const { update } = user;
  useEffect(() => {
    if (mentorReview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      const k = keyRef.current;
      if (!k) return;
      if (event.key === 'b') {
        event.preventDefault();
        update((d) => toggleBookmark(d, k));
      } else if (event.key === 'n') {
        event.preventDefault();
        setNotesOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mentorReview, update]);

  const reachable = steps;
  const prevStep = current === null ? undefined : reachable.filter((f) => f.number < current).at(-1);
  const nextStep = current === null ? undefined : reachable.find((f) => f.number > current);
  const prevPath = prevStep ? stepPath(lesson.id, prevStep.number, search) : null;
  const nextPath = nextStep ? stepPath(lesson.id, nextStep.number, search) : null;
  const isLast = current !== null && nextStep === undefined;

  // Code line + Variables panel driven by an animated diagram (factor-scan codeSync).
  // Both belong to one step: a value left from another step is ignored.
  const [codeLine, setCodeLine] = useState<{ stepId: string; line: CodeLine } | null>(null);
  const [codeVars, setCodeVars] = useState<{ stepId: string; rows: VariableRow[] | null } | null>(null);
  const currentId = flat?.step.id;
  const setLine = useCallback(
    (line: CodeLine) => {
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

  // the code panel for the narration lane (UI v2.1): claimed by the animated diagram that shows it
  const [laneClaims, setLaneClaims] = useState(0);
  const claim = useCallback((on: boolean) => setLaneClaims((n) => Math.max(0, n + (on ? 1 : -1))), []);
  const stepForCode = flat?.step;
  const codePanel = useMemo(
    () =>
      stepForCode?.code ? (
        <CodeDock code={stepForCode.code} withVariables={false} playgroundPath={['notes', 'runAs'].includes(runnableCode(stepForCode).kind) ? `/playground/${lesson.id}/${current}${search}` : null} />
      ) : null,
    [stepForCode, lesson.id, current, search],
  );
  const laneCode = useMemo(() => ({ code: codePanel, claim }), [codePanel, claim]);
  const pageRef = useRef<HTMLDivElement>(null);
  useNoShrink(pageRef, `${lesson.id}/${flat?.step.id ?? ''}`);

  // Keys (docs/UI_V2_1.md section 6): Space play / pause · ← → previous / next beat · Shift + ← →
  // previous / next step (a step without an animation: ← → move steps too) · R restart. Ignored
  // while typing, with Ctrl / Alt / Cmd held, or when a control already used the key (the steps
  // tree, a slider). The step target is worked out from the URL at the moment of the key press, so
  // pressing twice quickly really moves two steps.
  const navData = useRef({ reachable, lessonId: lesson.id, search });
  useEffect(() => {
    navData.current = { reachable, lessonId: lesson.id, search };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .cm-editor, [role="tree"], [role="slider"], [role="dialog"]')) return;
      // Space: play / pause (on a focused button or link, Space presses that control)
      if (event.key === ' ' && !event.shiftKey) {
        if (target?.closest('button, a, summary, [role="button"]')) return;
        if (togglePlayer()) event.preventDefault();
        return;
      }
      if ((event.key === 'r' || event.key === 'R') && !event.shiftKey) {
        if (playerAction('restart')) event.preventDefault();
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const back = event.key === 'ArrowLeft';
      if (!event.shiftKey && playerAction(back ? 'prev' : 'next')) {
        event.preventDefault();
        return;
      }
      const { reachable: list, lessonId, search: query } = navData.current;
      const match = /\/lesson\/[^/]+\/(\d+)/.exec(window.location.hash);
      if (!match) return;
      const now = Number(match[1]);
      const to = back ? list.filter((f) => f.number < now).at(-1) : list.find((f) => f.number > now);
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

  // Practice (docs/PRACTICE.md): the class card at the end, and "Practise this" on a step
  const practiceFile = practiceFileFor(lesson.id);
  const practiseCount = questionsForStep(lesson.id, flat.step.id).length;
  const stepPanel = (codeInStage: boolean) => (
    <StepPanel
      step={flat.step}
      classNumber={lesson.classNumber}
      prevPath={prevPath}
      nextPath={nextPath}
      homePath={homePath}
      playgroundPath={`/playground/${lesson.id}/${current}${search}`}
      tools={!mentorReview && key ? <StepTools stepKey={key} onOpenNotes={() => setNotesOpen(true)} /> : null}
      answerShown={predictState.answered}
      codeInStage={codeInStage}
      stepNumber={current}
      stepCount={steps.length}
      nextTitle={nextStep?.step.title}
      practiseThis={practiseCount > 0 ? { lessonId: lesson.id, stepId: flat.step.id, count: practiseCount } : null}
      theory={(learnStep(lesson.id, flat.step.id)?.concepts ?? []).flatMap((id) => {
        const page = conceptPage(id);
        return page ? [{ id, title: page.meta.title, minutes: page.minutes, path: `/concept/${id}?from=${lesson.id}/${current}` }] : [];
      })}
    />
  );
  // eyebrow "CLASS 6 · TIME COMPLEXITY 4": the lesson title up to its colon
  const eyebrow = `Class ${lesson.classNumber} · ${lesson.title.split(':')[0]}`.toUpperCase();

  return (
    <div ref={pageRef} className={`lesson-page lesson-v2${flat.step.code ? ' has-code' : ''}`}>
      <CourseSidebar currentLessonId={lesson.id} currentStep={current} search={search} markers={mentorReview ? undefined : markers} />

      <div className="lesson-main">
        <StageCard stepKey={`${lesson.id}/${flat.step.id}`}>
          <div className="stage-card__head">
            <div>
            <p className="stage-card__eyebrow">
              <Link to={homePath} className="stage-card__home">
                {eyebrow}
              </Link>
              <span className="sr-only"> · {lesson.title} · step {current} of {steps.length}</span>
            </p>
            <h1 id="lesson-h1" className="stage-card__title">
              <MathText text={flat.section.title} />
            </h1>
            </div>
            <span id="stage-switch-slot" className="stage-switch-slot" />
            {/* phones: the steps tree is a drawer */}
            <button type="button" className="steps-button" aria-controls="course-sidebar" onClick={toggleCourseDrawer}>
              <span aria-hidden="true">☰</span> Steps · {current} / {steps.length}
            </button>
          </div>
          <CodeHighlightContext.Provider value={codeHighlight}>
            {/* UI v2.1: a code step's code panel goes into the narration lane (LaneCodeContext); a
                diagram without a lane leaves it unclaimed, and it is shown under the diagram */}
            <LaneCodeContext.Provider value={laneCode}>
              <DiagramPanel lesson={lesson} step={flat.step} />
            </LaneCodeContext.Provider>
            {codePanel && laneClaims === 0 && <div className="code-fallback">{codePanel}</div>}
          </CodeHighlightContext.Provider>
        </StageCard>
      </div>

      <StepColumn stepKey={`${lesson.id}/${flat.step.id}`}>
        <CodeHighlightContext.Provider value={codeHighlight}>{stepPanel(flat.step.code !== undefined)}</CodeHighlightContext.Provider>
        {/* the live state panel: a code step's Variables, else what the diagram supplies */}
        {codeHighlight.variables ? (
          <section className="state-panel is-vars" aria-label="Variables">
            <VariablesPanel rows={codeHighlight.variables} />
          </section>
        ) : (
          <StatePanel />
        )}
      </StepColumn>

      <div className="lesson-after">
      {isLast && (practiceFile ? <PracticeClassCard file={practiceFile} classNumber={lesson.classNumber} /> : lesson.practice && <PracticeSection practice={lesson.practice} />)}
      </div>

      {/* Screen readers announce this whenever the step changes. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Step {current} of {steps.length}: {flat.step.title}
      </div>

      <AskAssistant
        about={{
          lessonId: lesson.id,
          stepNumber: current,
          label: `Class ${lesson.classNumber} · step ${current}`,
          chip: `About: Class ${lesson.classNumber} · step ${current} · ${flat.step.title}`,
          conversation: lesson.id,
          stepKey: key ?? undefined,
        }}
      />
      {/* Select lesson text → "Add to my notes" (and, in code, "Ask Satya about this") */}
      <SelectionTools stepKey={mentorReview ? null : key} />
      {notesOpen && !mentorReview && key && (
        <NotesDrawer
          stepKey={key}
          stepLabel={`Class ${lesson.classNumber} · step ${current} · ${flat.step.title}`}
          onClose={() => setNotesOpen(false)}
        />
      )}
    </div>
  );
}
