// #/lesson/:lessonId/:stepNumber — one step of a lesson.
//
// 1. Find the lesson by id. Unknown id → NotFound. Id of an invalid file → a clear error page.
// 2. Flatten its sections into one numbered step list (src/lib/steps.ts).
// 3. Bad step number (0, 99, "abc"...) → redirect to step 1 (replace, so Back skips the bad URL).
// 4. Draw the step. ← / → keys move between steps; a hidden live region announces the new step.
// 5. Mark the step as seen (progress); on the last step, show the practice questions.
// 6. The "Ask" AI assistant: told the current lesson and step on every render.
// 7. My Notes (docs/MY_NOTES.md): bookmark / review / notes buttons, ★ ⟳ ✎ markers in the step
//    list, the notes drawer, "Add to my notes" on selected text; keys b (bookmark), Shift + N (my notes).
//    The mentor's Review mode never shows a student's notes.
// 8. UI v2.5 (docs/UI_V2_5.md): the whole step on one screen: rail | stage | side column | notebook
//    tab. The stage: title row, scene card, footer nav. The side column: Code + Variables on a
//    step with code; the notebook docked open on a step without. N (or the tab) opens the notebook.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { NotesDrawer } from '../components/user/NotesDrawer';
import { SelectionTools } from '../components/user/SelectionTools';
import { StepTools } from '../components/user/StepTools';
import { isReviewSearch } from '../lib/reviewMode';
import { toggleBookmark } from '../user/actions';
import { useUser } from '../user/context';
import { notesForStep, stepKey } from '../user/model';
import { usePredict } from '../user/predict';
import { DiagramPanel } from '../components/lesson/DiagramPanel';
import { Notebook, NotebookTab } from '../components/lesson/Notebook';
import { SideColumn, SideLive } from '../components/lesson/SideColumn';
import { useTryIt } from '../components/lesson/TryIt';
import { useOwnNumbers, useSceneNumbers } from '../components/lesson/OwnNumbers';
import { GlossaryContext } from '../lib/glossary';
import { FinishCard } from '../components/lesson/FinishCard';
import { StepFooter } from '../components/lesson/StepFooter';
import { MathText } from '../components/lesson/MathText';
import { V25PageContext } from '../lib/v25';
import { useProvideAskAbout, type AskPage } from '../lib/askAbout';
import { useScreenTop } from '../lib/useScreenTop';
import { useNotebookState } from '../lib/notebookState';
import { QuestionChip, QuestionPopup } from '../components/lesson/QuestionPopup';
import { CourseRail } from '../components/layout/CourseRail';
import { playerAction, togglePlayer } from '../lib/playerBus';
import { PracticeSection } from '../components/practice/PracticeSection';
import { PracticeClassCard } from '../components/practice/PracticeClassCard';
import { practiceFileFor, questionsForStep } from '../lib/practice/load';
import { APP_NAME } from '../config';
import { CodeHighlightContext, type CodeHighlight, type CodeLine } from '../lib/codeHighlight';
import type { VariableRow } from '../lib/variables';
import { loadLessons } from '../lib/loadLessons';
import { markStepSeen, useLessonProgress } from '../lib/progress';
import { flattenSteps, parseStepNumber, stepPath } from '../lib/steps';
import type { Lesson } from '../types/lesson';
import { InvalidLessonPage } from './InvalidLessonPage';
import { NotFound } from './NotFound';
import { learnStep } from '../lib/learn';
import { followScene } from '../lib/sceneFollow';
import { conceptPage } from '../lib/concepts';
import { LessonTour } from '../components/guide/LessonTour';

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
  // "Change the numbers": a re-runnable copy of the step. Code steps: components/lesson/TryIt.tsx;
  // steps without code: a recipe per step (components/lesson/OwnNumbers.tsx).
  const codeTry = useTryIt(flat?.step);
  const ownTry = useOwnNumbers(lesson.id, flat?.step);
  // steps whose See it scene takes the numbers (src/lib/sceneNumbers.ts)
  const sceneTry = useSceneNumbers(lesson.id, flat?.step);
  const tryIt = codeTry.panel ? codeTry : sceneTry.panel ? { step: null, key: sceneTry.key, panel: sceneTry.panel } : ownTry;
  // a code step's See it scene follows the changed numbers too (src/lib/sceneFollow.ts)
  const followed = useMemo(() => {
    if (!flat || !codeTry.step) return null;
    const scene = learnStep(lesson.id, flat.step.id)?.scene;
    return scene ? followScene(flat.step, codeTry.step, scene) : null;
  }, [flat, codeTry.step, lesson.id]);
  const [finishOpen, setFinishOpen] = useState(false);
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
      } else if (event.key === 'N' && event.shiftKey) {
        // Shift + N: My notes for this step (Part 29; n alone opens the notebook)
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

  // UI v2.5: the page is exactly one screen high under the header (and any banner above it)
  const pageRef = useRef<HTMLDivElement>(null);
  useScreenTop(pageRef);
  const progress = useLessonProgress(lesson.id);
  const seenIds = useMemo(() => new Set(progress.seen), [progress.seen]);
  const hasCode = Boolean(flat?.step.code);
  const nb = useNotebookState(`${lesson.id}/${flat?.step.id ?? ''}`, !hasCode);
  // the question pop-up: open when a step with an unanswered question opens; closed on a step
  // change; an answered step does not pop up again (the chip reopens it)
  const qKey = `${lesson.id}/${flat?.step.id ?? ''}`;
  const hasQuestion = predictState.predict !== null;
  const [question, setQuestion] = useState<{ key: string; open: boolean }>({ key: qKey, open: hasQuestion && !predictState.answered });
  if (question.key !== qKey) setQuestion({ key: qKey, open: hasQuestion && !predictState.answered });
  const questionOpen = question.key === qKey && question.open && hasQuestion;
  const closeQuestion = useCallback(() => setQuestion({ key: qKey, open: false }), [qKey]);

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

  // The AI helper (one panel for the app, AppShell) is about this step
  const askStepNumber = current;
  const askTitle = flat?.step.title ?? '';
  const askPage = useMemo<AskPage | null>(
    () =>
      askStepNumber === null
        ? null
        : {
            about: {
              lessonId: lesson.id,
              stepNumber: askStepNumber,
              label: `Class ${lesson.classNumber} · step ${askStepNumber}`,
              chip: `About: Class ${lesson.classNumber} · step ${askStepNumber} · ${askTitle}`,
              conversation: lesson.id,
              stepKey: key ?? undefined,
            },
          },
    [lesson.id, lesson.classNumber, askStepNumber, askTitle, key],
  );
  useProvideAskAbout(askPage);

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
  const theory = (learnStep(lesson.id, flat.step.id)?.concepts ?? []).flatMap((id) => {
    const page = conceptPage(id);
    return page ? [{ id, title: page.meta.title, minutes: page.minutes, path: `/concept/${id}?from=${lesson.id}/${current}` }] : [];
  });
  const notebook = (
    <Notebook
      step={flat.step}
      classNumber={lesson.classNumber}
      stepNumber={current}
      stepCount={steps.length}
      tools={!mentorReview && key ? <StepTools stepKey={key} onOpenNotes={() => setNotesOpen(true)} /> : null}
      predict={predictState}
      practiseThis={practiseCount > 0 ? { lessonId: lesson.id, stepId: flat.step.id, count: practiseCount } : null}
      theory={theory}
      docked={!hasCode}
      onClose={nb.close}
      after={isLast ? (practiceFile ? <PracticeClassCard file={practiceFile} classNumber={lesson.classNumber} /> : lesson.practice && <PracticeSection practice={lesson.practice} />) : null}
    />
  );
  // the title row: "CLASS 4 · TIME COMPLEXITY 2 · HOMEWORK 1"-style eyebrow, the step's short title
  // (without a leading "Homework 1: " / "Formula 2: " label, which the eyebrow says) and the intro
  const eyebrow = `Class ${lesson.classNumber} · ${lesson.title.split(':')[0]} · ${flat.step.tag}`.toUpperCase();
  const shortTitle = flat.step.title.replace(/^[A-Z][A-Za-z ]{0,20} \d+(?:\.\d+)?[a-z]?: (?=\S)/, '');

  return (
    <GlossaryContext.Provider value={flat.section.glossary ?? []}>
    <div ref={pageRef} className={`lesson-page lesson-v25${hasCode ? ' has-code' : ' no-code'}${hasCode && nb.open ? ' nb-open' : ''}`}>
      <CourseRail currentLessonId={lesson.id} currentStep={current} search={search} markers={mentorReview ? undefined : markers} />

      <div className="v25-stage">
        <header className="v25-title">
          <div className="v25-title__text">
            <p className="v25-eyebrow" data-overflow-ok="" title={eyebrow}>
              <Link to={homePath} className="v25-eyebrow__link">
                {eyebrow}
              </Link>
              <span className="sr-only"> · {lesson.title} · step {current} of {steps.length}</span>
            </p>
            <h1 id="step-title" className="v25-h1" data-overflow-ok="" title={shortTitle}>
              <MathText text={shortTitle} />
              {flat.step.intro && (
                <span className={`v25-intro guide${mentorReview ? ' is-review' : ''}`} data-overflow-ok="" title={flat.step.intro}>
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">. </span>
                  <MathText text={flat.step.intro} />
                </span>
              )}
            </h1>
            {flat.section.goal && flat.section.goal.kind !== 'about' && (
              <p className="v25-goal" data-overflow-ok="" title={flat.section.goal.text}>
                <b>{flat.section.goal.kind === 'problem' ? 'Goal' : 'Idea'}:</b> <MathText text={flat.section.goal.text} />
              </p>
            )}
          </div>
          <span id="stage-switch-slot" className="stage-switch-slot" />
          {!mentorReview && <LessonTour stepKey={`${lesson.id}/${current}`} />}
          {hasQuestion && <QuestionChip answered={predictState.choice !== null} onOpen={() => setQuestion({ key: qKey, open: true })} />}
        </header>
        <section className="v25-cardwrap" aria-labelledby="step-title">
          <CodeHighlightContext.Provider value={codeHighlight}>
            <V25PageContext.Provider value={true}>
              <DiagramPanel key={tryIt.key} lesson={lesson} step={tryIt.step ?? flat.step} sceneOverride={sceneTry.panel && !codeTry.panel ? sceneTry.scene : followed} stepChanged={tryIt.step !== null} />
            </V25PageContext.Provider>
          </CodeHighlightContext.Provider>
          <div id="v25-pop-slot" className="v25-pop-slot" />
          {questionOpen && <QuestionPopup key={qKey} step={flat.step} state={predictState} onClose={closeQuestion} />}
        </section>
        <StepFooter
          prevPath={prevPath}
          nextPath={nextPath}
          onFinish={() => setFinishOpen(true)}
          nextTitle={nextStep?.step.title}
          stepNumber={current}
          stepCount={steps.length}
          seen={(n) => seenIds.has(steps[n - 1]?.step.id ?? '')}
          classNumber={lesson.classNumber}
        />
        <FinishCard lessonId={lesson.id} classNumber={lesson.classNumber} search={search} homePath={homePath} open={finishOpen} onClose={() => setFinishOpen(false)} />
      </div>

      <aside className="v25-side" aria-label={hasCode ? 'Code and variables' : 'Notebook'}>
        {hasCode ? (
          <CodeHighlightContext.Provider value={codeHighlight}>
            <SideColumn step={tryIt.step ?? flat.step} tryPanel={tryIt.panel} classNumber={lesson.classNumber} playgroundPath={`/playground/${lesson.id}/${current}${search}`} />
          </CodeHighlightContext.Provider>
        ) : (
          <>
            {tryIt.panel && <section className="v25-card v25-try-card">{tryIt.panel}</section>}
            <SideLive />
            {notebook}
          </>
        )}
        {hasCode && nb.open && notebook}
      </aside>
      <NotebookTab open={!hasCode || nb.open} docked={!hasCode} onToggle={nb.toggle} glow={nb.glow && hasCode} />

      {/* Screen readers announce this whenever the step changes. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        Step {current} of {steps.length}: {flat.step.title}
      </div>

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
    </GlossaryContext.Provider>
  );
}
