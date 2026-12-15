// #/class/:lessonId — a class like a chapter of the notes (docs/UI_V3.md): the title, the Intro
// ("Today's content", the mentor's lines word for word) and the chapters in order, each with one
// button (Start / Continue / Review). Then Finish the class, Practice and the next class.
import { useEffect, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { NotesCard } from '../components/lesson/Notebook';
import { MathText } from '../components/lesson/MathText';
import { APP_NAME } from '../config';
import { classPath, listChapters, type Chapter } from '../lib/chapters';
import { loadLessons } from '../lib/loadLessons';
import { practiceFileFor } from '../lib/practice/load';
import { useLessonProgress } from '../lib/progress';
import { flattenSteps, stepPath } from '../lib/steps';
import type { Lesson } from '../types/lesson';
import { InvalidLessonPage } from './InvalidLessonPage';
import { NotFound } from './NotFound';
import '../styles/lesson-v3.css';

export function ClassPage() {
  const { lessonId = '' } = useParams();
  const { lessons, invalid } = loadLessons();
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) {
    const broken = invalid.find((file) => file.fileId === lessonId);
    return broken ? <InvalidLessonPage file={broken} /> : <NotFound />;
  }
  return <ClassView key={lesson.id} lesson={lesson} next={lessons[lessons.indexOf(lesson) + 1] ?? null} />;
}

type ChapterState = 'new' | 'started' | 'done';

function ClassView({ lesson, next }: { lesson: Lesson; next: Lesson | null }) {
  const { search } = useLocation();
  const steps = useMemo(() => flattenSteps(lesson), [lesson]);
  const chapters = useMemo(() => listChapters(lesson), [lesson]);
  const progress = useLessonProgress(lesson.id);
  const seen = useMemo(() => new Set(progress.seen), [progress.seen]);
  const intro = chapters.find((c) => c.isIntro) ?? null;
  const numbered = chapters.filter((c) => !c.isIntro);
  const stepsIn = (c: Chapter) => steps.slice(c.firstStep - 1, c.lastStep);
  const seenIn = (c: Chapter) => stepsIn(c).filter((f) => seen.has(f.step.id)).length;
  const stateOf = (c: Chapter): ChapterState => {
    const n = seenIn(c);
    return n === 0 ? 'new' : n === c.stepCount ? 'done' : 'started';
  };
  // the chapter to continue: the first one started and not finished
  const current = numbered.find((c) => stateOf(c) === 'started') ?? null;
  // the one-line description under the title: the class's first goal, as written (no filler)
  const goal = numbered[0]?.section.goal?.text;
  const practice = practiceFileFor(lesson.id);

  useEffect(() => {
    document.title = `Class ${lesson.classNumber}: ${lesson.title} · ${APP_NAME}`;
    window.scrollTo(0, 0);
    return () => {
      document.title = APP_NAME;
    };
  }, [lesson.classNumber, lesson.title]);

  const introNotes = intro ? steps[intro.firstStep - 1]?.step : undefined;

  return (
    <div className="v3-class">
      <Link to={`/${search}`} className="v3-class__back" state={{ scrollTo: 'journey' }}>
        ← All classes
      </Link>
      <div className="v3-class__top">
        <div className="v3-class__head">
          <p className="v3-class__eyebrow">Class {lesson.classNumber}</p>
          <h1 className="v3-class__title">
            <MathText text={lesson.title} />
          </h1>
          {goal && (
            <p className="v3-class__lead">
              <MathText text={goal} />
            </p>
          )}
          <p className="v3-class__meta">
            {numbered.length} {numbered.length === 1 ? 'chapter' : 'chapters'} · {numbered.reduce((s, c) => s + c.stepCount, 0)} steps
          </p>
        </div>
        {intro && introNotes && introNotes.notes.length > 0 && (
          <aside className="v3-class__intro" aria-label="From the notes: today's content">
            <p className="v3-class__intro-label">
              From the notes: <MathText text={intro.title} />
            </p>
            <NotesCard notes={introNotes.notes} page={introNotes.source.page} note={introNotes.source.note} />
            <Link className="v3-class__intro-link" to={stepPath(lesson.id, intro.firstStep, search)}>
              Open the intro →
            </Link>
          </aside>
        )}
      </div>

      <h2 className="v3-class__h2">Chapters, in order</h2>
      <ol className="v3-chapters">
        {numbered.map((c) => {
          const st = stateOf(c);
          const done = seenIn(c);
          const firstUnseen = stepsIn(c).find((f) => !seen.has(f.step.id))?.number ?? c.firstStep;
          const to = stepPath(lesson.id, st === 'started' ? firstUnseen : c.firstStep, search);
          const action = st === 'new' ? 'Start' : st === 'started' ? 'Continue →' : 'Review';
          const said = st === 'new' ? 'not started' : st === 'started' ? `${done} of ${c.stepCount} steps done` : 'done';
          // one short line: the section's goal, else its first step's intro (the first chapter's goal
          // is already the class's description above: its first step's intro instead)
          const own = c === numbered[0] && goal ? undefined : c.section.goal?.text;
          const line = own ?? steps[c.firstStep - 1]?.step.intro;
          return (
            <li key={c.index}>
              <Link
                to={to}
                className={`v3-chapter is-${st}${current === c ? ' is-current' : ''}`}
                aria-label={`${c.label}: ${c.title}, ${c.stepCount} steps, ${said}. ${action.replace(' →', '')}`}
              >
                <span className="v3-chapter__n" aria-hidden="true">
                  {st === 'done' ? '✓' : c.number}
                </span>
                <span className="v3-chapter__text">
                  <span className="v3-chapter__title">
                    <MathText text={c.title} />
                  </span>
                  {line && (
                    <span className="v3-chapter__line">
                      <MathText text={line} />
                    </span>
                  )}
                  {st !== 'new' && (
                    <span className="v3-chapter__bar" aria-hidden="true">
                      {stepsIn(c).map((f) => (
                        <span key={f.step.id} className={seen.has(f.step.id) ? 'is-seen' : undefined} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="v3-chapter__count">{st === 'started' ? `${done} of ${c.stepCount} steps done` : `${c.stepCount} ${c.stepCount === 1 ? 'step' : 'steps'}`}</span>
                <span className={`v3-chapter__btn${st === 'started' ? ' is-main' : ''}`} aria-hidden="true">
                  {action}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      <div className="v3-class__after">
        <Link className="v3-after" to={stepPath(lesson.id, steps.length, search)}>
          <b>Finish the class</b>
          <span>The last step, then practice, the problem sheet and the next class.</span>
        </Link>
        {practice && (
          <Link className="v3-after" to={`/practice?class=${lesson.id}`}>
            <b>Practice</b>
            <span>
              {practice.questions.length} Class {lesson.classNumber} questions, checked by the judge.
            </span>
          </Link>
        )}
        {next && (
          <Link className="v3-after is-dark" to={classPath(next.id, search)}>
            <b>Next class</b>
            <span>
              Class {next.classNumber} · <MathText text={next.title} />
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
