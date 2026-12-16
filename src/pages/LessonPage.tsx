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
// 8. UI v3 (docs/UI_V3.md): one column, read top to bottom. The chapter bar (← Class N, Chapter k,
//    the chapter's steps), the title, 1 Read and understand (the notebook, open), [Guess first]
//    (the step's question), 2 Watch it run and try it (the scene, paused until Play; Change the
//    numbers on top of it; Code | Variables under it; ⤢ Pop out: the same player, big), then
//    Ask Notebook AI and Back / Next (Next chapter on a chapter's last step).
//    The pop-out is only a CSS mode of the same block: nothing remounts, so the animation keeps
//    its moment, its numbers and its play state both ways.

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
import { Notebook } from '../components/lesson/Notebook';
import { SideColumn, SideLive } from '../components/lesson/SideColumn';
import { useTryIt } from '../components/lesson/TryIt';
import { useOwnNumbers, useSceneNumbers } from '../components/lesson/OwnNumbers';
import { GlossaryContext } from '../lib/glossary';
import { FinishCard } from '../components/lesson/FinishCard';
import { ChapterBar, ChapterFoot } from '../components/lesson/ChapterNav';
import { MathText } from '../components/lesson/MathText';
import { StartPausedContext, V25PageContext } from '../lib/v25';
import { useProvideAskAbout, type AskPage } from '../lib/askAbout';
import { QuestionPopup } from '../components/lesson/QuestionPopup';
import { chapterOf, listChapters } from '../lib/chapters';
import { playerAction, togglePlayer } from '../lib/playerBus';
import { PracticeSection } from '../components/practice/PracticeSection';
import { PracticeClassCard } from '../components/practice/PracticeClassCard';
import { practiceFileFor, questionsForStep } from '../lib/practice/load';
import { APP_NAME, ASSISTANT_NAME } from '../config';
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
import '../styles/lesson-v3.css';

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
  const nextStep = current === null ? undefined : reachable.find((f) => f.number > current);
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

  const progress = useLessonProgress(lesson.id);
  const seenIds = useMemo(() => new Set(progress.seen), [progress.seen]);
  const chapters = useMemo(() => listChapters(lesson), [lesson]);
  const hasCode = Boolean(flat?.step.code);
  const hasQuestion = predictState.predict !== null;
  const qKey = `${lesson.id}/${flat?.step.id ?? ''}`;

  // ⤢ Pop out (docs/UI_V3.md D): the Watch block shown big over the page. A new step closes it.
  const [pop, setPop] = useState<{ key: string; open: boolean }>({ key: qKey, open: false });
  if (pop.key !== qKey) setPop({ key: qKey, open: false });
  const popped = pop.key === qKey && pop.open;
  const watchRef = useRef<HTMLElement>(null);
  const popBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const closePop = useCallback(() => {
    setPop({ key: qKey, open: false });
    window.setTimeout(() => popBtn.current?.focus({ preventScroll: true }), 0);
  }, [qKey]);
  useEffect(() => {
    if (!popped) return;
    closeBtn.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // a Learn checkpoint or a menu inside handles its own Esc first
        if (e.defaultPrevented) return;
        e.preventDefault();
        closePop();
        return;
      }
      const box = watchRef.current;
      if (e.key !== 'Tab' || !box) return;
      const items = [...box.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, select, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      if (!box.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = before;
    };
  }, [popped, closePop]);

  // opening or closing the big view resizes the scene a lot: once the layout has settled, ask every
  // scene in the block to fit itself again (SceneFit re-measures on any attribute change inside it)
  useEffect(() => {
    const id = window.setTimeout(() => {
      for (const el of watchRef.current?.querySelectorAll<HTMLElement>('.v25-fit__inner') ?? []) el.dataset.refit = popped ? 'pop' : 'page';
    }, 150);
    return () => window.clearTimeout(id);
  }, [popped]);

  // Guess first → "Watch it run ▶": bring the animation into view (it is played right after)
  const toWatch = useCallback(() => {
    watchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // a new step starts at the top of the page (at once: the page's smooth scrolling is for in-page links)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [qKey]);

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
      if (target?.closest('input, textarea, select, [contenteditable="true"], .cm-editor, [role="tree"], [role="slider"], [role="dialog"]:not(.v3-watch)')) return;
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
  const place = chapterOf(lesson, current);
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
      docked
      inline
      onClose={() => undefined}
      after={isLast ? (practiceFile ? <PracticeClassCard file={practiceFile} classNumber={lesson.classNumber} /> : lesson.practice && <PracticeSection practice={lesson.practice} />) : null}
    />
  );
  // the step's short title (without a leading "Homework 1: " / "Formula 2: " label: the chapter bar
  // and the tag say where it is)
  const shortTitle = flat.step.title.replace(/^[A-Z][A-Za-z ]{0,20} \d+(?:\.\d+)?[a-z]?: (?=\S)/, '');
  const stepLabel = place ? `${place.chapter.label} · step ${place.stepInChapter} of ${place.stepsInChapter}` : `step ${current} of ${steps.length}`;
  const animated = !['agenda', 'io-box', 'module-map', 'poll', 'syllabus', 'timeline', 'algo-race'].includes(flat.step.diagram.type) || Boolean(learnStep(lesson.id, flat.step.id)?.scene);
  const watchTitle = animated ? 'Watch it run and try it' : 'See it';
  return (
    <GlossaryContext.Provider value={flat.section.glossary ?? []}>
    <div className={`lesson-page lesson-v25 lesson-v3${hasCode ? ' has-code' : ' no-code'}${popped ? ' is-popped' : ''}`}>
      {place && (
        <ChapterBar
          lessonId={lesson.id}
          classNumber={lesson.classNumber}
          place={place}
          steps={steps}
          current={current}
          seen={(id) => seenIds.has(id)}
          markers={mentorReview ? undefined : markers}
          search={search}
        />
      )}

      <main className="v3-col">
        <header className="v3-head">
          <p className="v3-eyebrow">
            <Link to={homePath} className="v3-eyebrow__link">
              Class {lesson.classNumber} · {lesson.title.split(':')[0]}
            </Link>
            <span className="sr-only"> · {lesson.title} · {stepLabel}</span>
          </p>
          <h1 id="step-title" className="v3-h1">
            <MathText text={shortTitle} />
          </h1>
          {flat.step.intro && (
            <p className={`v3-intro guide${mentorReview ? ' is-review' : ''}`}>
              <MathText text={flat.step.intro} />
            </p>
          )}
          {flat.section.goal && flat.section.goal.kind !== 'about' && (
            <p className="v25-goal v3-goal">
              <b>{flat.section.goal.kind === 'problem' ? 'Goal' : 'Idea'}:</b> <MathText text={flat.section.goal.text} />
            </p>
          )}
          {!mentorReview && <LessonTour stepKey={`${lesson.id}/${current}`} />}
        </header>

        <section className="v3-block v3-read" aria-labelledby="v3-read-title">
          <h2 id="v3-read-title" className="v3-block__title">
            <span className="v3-block__n is-read" aria-hidden="true">1</span> <span>Read and understand</span>
          </h2>
          {notebook}
        </section>

        {hasQuestion && (
          <section className="v3-block v3-guess" aria-labelledby="v3-guess-title">
            <h2 id="v3-guess-title" className="v3-block__title">
              <span className="v3-block__n is-check" aria-hidden="true">?</span> <span>Guess first</span>
            </h2>
            <QuestionPopup key={qKey} step={flat.step} state={predictState} onClose={() => undefined} inline onWatch={toWatch} />
          </section>
        )}

        {popped && <div className="v3-pop-shade" aria-hidden="true" onClick={closePop} />}
        <section
          ref={watchRef}
          id="watch"
          className={`v3-block v3-watch${popped ? ' is-popped' : ''}${tryIt.panel ? ' has-try' : ''}`}
          aria-labelledby="v3-watch-title"
          {...(popped ? { role: 'dialog', 'aria-modal': true } : {})}
        >
          <header className="v3-watch__head">
            <h2 id="v3-watch-title" className="v3-block__title">
              <span className="v3-block__n is-watch" aria-hidden="true">2</span>
              <span>
                {watchTitle}
                {popped && (
                  <span className="v3-watch__where">
                    <MathText text={shortTitle} /> · Class {lesson.classNumber} · {stepLabel}
                  </span>
                )}
              </span>
            </h2>
            <span id="stage-switch-slot" className="stage-switch-slot" />
            {popped ? (
              <button ref={closeBtn} type="button" className="v3-pop-btn is-close" onClick={closePop}>
                <span>Close · back to the page</span> <kbd aria-hidden="true">Esc</kbd>
              </button>
            ) : (
              <button ref={popBtn} type="button" className="v3-pop-btn" onClick={() => setPop({ key: qKey, open: true })} aria-haspopup="dialog">
                <span aria-hidden="true">⤢</span> <span>Pop out: big view</span>
              </button>
            )}
          </header>
          <div className="v3-watch__body">
            {tryIt.panel && <div className="v3-watch__try">{tryIt.panel}</div>}
            <section className="v25-cardwrap" aria-labelledby="step-title">
              <CodeHighlightContext.Provider value={codeHighlight}>
                <V25PageContext.Provider value={true}>
                  <StartPausedContext.Provider value={true}>
                    <DiagramPanel key={tryIt.key} lesson={lesson} step={tryIt.step ?? flat.step} sceneOverride={sceneTry.panel && !codeTry.panel ? sceneTry.scene : followed} stepChanged={tryIt.step !== null} />
                  </StartPausedContext.Provider>
                </V25PageContext.Provider>
              </CodeHighlightContext.Provider>
              <div id="v25-pop-slot" className="v25-pop-slot" />
            </section>
            <div className="v3-watch__side">
              {hasCode ? (
                <CodeHighlightContext.Provider value={codeHighlight}>
                  <SideColumn step={tryIt.step ?? flat.step} classNumber={lesson.classNumber} playgroundPath={`/playground/${lesson.id}/${current}${search}`} />
                </CodeHighlightContext.Provider>
              ) : (
                <SideLive />
              )}
            </div>
          </div>
        </section>

        <p className="v3-ask">
          Stuck on this step?{' '}
          <button type="button" className="v3-ask__btn" onClick={() => document.querySelector<HTMLButtonElement>('.ask-fab')?.click()}>
            Ask {ASSISTANT_NAME} about it <span aria-hidden="true">→</span>
          </button>
        </p>

        {place && (
          <ChapterFoot
            lessonId={lesson.id}
            classNumber={lesson.classNumber}
            place={place}
            chapters={chapters}
            steps={steps}
            current={current}
            search={search}
            onFinish={() => setFinishOpen(true)}
          />
        )}
        <FinishCard lessonId={lesson.id} classNumber={lesson.classNumber} search={search} homePath={homePath} open={finishOpen} onClose={() => setFinishOpen(false)} />
      </main>

      {/* Screen readers announce this whenever the step changes. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {stepLabel}: {flat.step.title}
      </div>

      {/* Select lesson text → "Add to my notes" (and, in code, "Ask Notebook AI about this") */}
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
