// The home page (docs/HOME_V2_2.md, Phase 91; UI v3 changed only the parts under the hero): hero (pill, headline, sentence, Continue / Start,
// four numbers computed from the content) with the live tray demo; the resume card (only with
// progress); how every step works; the journey along the Class 0 roadmap (two metro lines,
// stations as buttons, the selected station's classes as cards); the Playground and Practice
// cards; invalid lesson files are listed with their errors so they are never silently hidden.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Showcase } from '../components/home/Showcase';
import { CLASS_MODULE } from '../config';
import { LANGS } from '../lang';
import { learnStep } from '../lib/learn';
import { loadLessons } from '../lib/loadLessons';
import { loadPractice } from '../lib/practice/load';
import { countSeen, getLessonProgress, useProgressVersion } from '../lib/progress';
import { resumePoint } from '../lib/resume';
import { findRoadmap } from '../lib/roadmap';
import { flattenSteps, stepPath } from '../lib/steps';
import { chapterOf, classPath, listChapters } from '../lib/chapters';
import type { Lesson } from '../types/lesson';
import { MathText } from '../components/lesson/MathText';
import { WelcomeDialog } from '../components/guide/WelcomeDialog';

/** The four numbers under the hero buttons: counted from the content, never typed by hand. */
function stats(lessons: Lesson[]) {
  let animated = 0;
  for (const l of lessons) for (const s of l.sections) for (const st of s.steps) if ('animation' in st.diagram && st.diagram.animation ? true : Boolean(learnStep(l.id, st.id)?.scene)) animated++;
  const langs = LANGS.filter((x) => x.available);
  return [
    { v: String(lessons.length), l: 'classes so far' },
    { v: String(animated), l: 'animated steps' },
    { v: String(loadPractice().questions.length), l: 'practice questions' },
    { v: String(langs.length), l: `languages: ${langs.map((x) => x.name).sort().join(', ')}` },
  ];
}

export function HomePage() {
  const { lessons, invalid } = loadLessons();
  useProgressVersion();
  const resume = resumePoint();
  const roadmap = findRoadmap(lessons);
  const numbers = stats(lessons);
  const practiceCount = loadPractice().questions.length;
  // the journey: per roadmap item (first module, from 1) its classes, done / here / coming
  const moduleOf = (l: Lesson) => CLASS_MODULE[l.id] ?? 0;
  const here = resume ? moduleOf(resume.lesson) : 1;
  const [picked, setPicked] = useState<number>(here);
  const classesIn = (m: number) => lessons.filter((l) => moduleOf(l) === m);
  const classDone = (l: Lesson) => getLessonProgress(l.id).completed;
  const stationState = (m: number): 'done' | 'here' | 'coming' => {
    const cls = classesIn(m);
    if (m === here && resume) return 'here';
    if (cls.length && cls.every(classDone)) return 'done';
    return m === here ? 'here' : 'coming';
  };
  const groups = roadmap?.diagram.groups ?? [];
  const first = groups[0];
  const doneCount = first ? first.items.filter((_, k) => stationState(k + 1) === 'done').length : 0;
  const pickedClasses = classesIn(picked);
  const pickedName = first?.items[picked - 1] ?? '';
  // "← All classes" on a Class page comes back to the journey
  const { state } = useLocation();
  const toJourney = (state as { scrollTo?: string } | null)?.scrollTo === 'journey';
  useEffect(() => {
    if (toJourney) document.getElementById('journey-heading')?.scrollIntoView({ block: 'start' });
  }, [toJourney]);
  const resumeAt = resume ? chapterOf(resume.lesson, resume.step.number) : null;

  return (
    <div className="home2">
      <WelcomeDialog />
      {/* ---------- hero ---------- */}
      <section className="home2-hero">
        <div className="home2-hero__text">
          <p className="home2-pill">
            <span className="home2-pill__dot" aria-hidden="true" />
            <span>YOUR MENTOR&apos;S NOTES, ANIMATED</span>
          </p>
          <h1 className="home2-hero__title">
            See what your code <mark className="home2-mark">really does.</mark>
          </h1>
          <p className="home2-hero__lead">
            Every step of the DSA class notes, turned into 3D animations that show what the computer does, a playground that runs your code, and practice that checks your answers.
          </p>
          <div className="home2-hero__buttons">
            {resume ? (
              <Link className="home2-btn is-dark" to={stepPath(resume.lesson.id, resume.step.number)}>
                <span>
                  Continue Class {resume.lesson.classNumber} · step {resume.step.number}
                </span>
                <span className="home2-btn__arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            ) : (
              <Link className="home2-btn is-dark" to={lessons[0] ? stepPath(lessons[0].id, 1) : '/'}>
                <span>Start Class 0</span>
                <span className="home2-btn__arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            )}
            <Link className="home2-btn is-outline" to={lessons[0] ? stepPath(lessons[0].id, 1) : '/'}>
              Start from Class 0
            </Link>
          </div>
          <dl className="home2-stats">
            {numbers.map((s) => (
              <div key={s.l}>
                <dt className="sr-only">{s.l}</dt>
                <dd className="home2-stats__v">{s.v}</dd>
                <dd className="home2-stats__l" aria-hidden="true">
                  {s.l}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Showcase />
      </section>

      {/* ---------- resume ---------- */}
      {resume && (
        <section className="home2-resume lift" aria-label="Pick up where you left off">
          <Ring value={resume.done} />
          <div className="home2-resume__text">
            <p className="home2-eyebrow is-muted">PICK UP WHERE YOU LEFT OFF</p>
            <h2 className="home2-resume__title">
              Class {resume.lesson.classNumber} · {resumeAt ? `${resumeAt.chapter.label} · ` : ''}<MathText text={resume.step.section.title} />
            </h2>
            <p className="home2-resume__line">
              {resumeAt ? `Step ${resumeAt.stepInChapter} of ${resumeAt.stepsInChapter}` : `Step ${resume.step.number} of ${resume.steps.length}`}: <MathText text={resume.step.step.title} />
              {resume.next && (
                <>
                  {' '}
                  · next up: <MathText text={resume.next.step.title} />
                </>
              )}
            </p>
          </div>
          <Link className="home2-btn is-ink" to={stepPath(resume.lesson.id, resume.step.number)}>
            Resume →
          </Link>
        </section>
      )}

      {/* ---------- how every step works ---------- */}
      <section className="home2-section" aria-labelledby="how-heading">
        <p className="home2-eyebrow">HOW EVERY STEP WORKS</p>
        <h2 id="how-heading" className="home2-h2">
          Read it, watch it, check it. Then Next.
        </h2>
        <div className="home2-how">
          {HOW.map((h) => (
            <article key={h.n} className="home2-how__card lift">
              <div className={`home2-how__art is-${h.kind}`} aria-hidden="true">
                {h.kind === 'notes'
                  ? noteLines().map((x) => (
                      <span key={x} className="home2-how__line">
                        <MathText text={x} />
                      </span>
                    ))
                  : h.art.map((x) => (
                      <span key={x} className="home2-how__line">
                        {x}
                      </span>
                    ))}
              </div>
              <h3 className="home2-how__title">
                <span className="home2-how__n">{h.n}</span>
                <span>{h.t}</span>
              </h3>
              <p className="home2-how__text">{h.d}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ---------- the journey ---------- */}
      <section className="home2-section" aria-labelledby="journey-heading">
        <div className="home2-journey__head">
          <div>
            <p className="home2-eyebrow">
              THE COURSE · FROM THE CLASS {roadmap?.classNumber ?? 0} ROADMAP{roadmap ? ` (PAGE ${roadmap.page})` : ''}
            </p>
            <h2 id="journey-heading" className="home2-h2">
              Your journey, station by station.
            </h2>
          </div>
          <p className="home2-legend" aria-hidden="true">
            <span className="is-done">done</span>
            <span className="is-here">you are here</span>
            <span className="is-coming">coming</span>
          </p>
        </div>
        {roadmap ? (
          <div className="home2-journey">
            {groups.map((g, gi) => (
              <div key={g.name} className="home2-line">
                <p className="home2-line__name">{g.name}</p>
                <div className="home2-line__scroll" data-scroll-x>
                  <ol className="home2-line__stations" style={{ gridTemplateColumns: `repeat(${g.items.length}, minmax(76px, 1fr))` }}>
                    <span className="home2-line__track" aria-hidden="true" />
                    {gi === 0 && doneCount > 0 && <span className="home2-line__done" aria-hidden="true" style={{ width: `${((doneCount - 0.5) / g.items.length) * 100}%` }} />}
                    {g.items.map((item, k) => {
                      const m = gi === 0 ? k + 1 : -1;
                      const st = gi === 0 ? stationState(m) : 'coming';
                      return (
                        <li key={item}>
                          <button type="button" className={`home2-station is-${st}`} aria-pressed={gi === 0 && picked === m} disabled={gi !== 0} onClick={() => setPicked(m)}>
                            <span className="home2-station__dot">{k + 1}</span>
                            <span className="home2-station__name">{item}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            ))}
            <div className="home2-classes" aria-live="polite">
              <p className="home2-classes__head">
                <span className="home2-classes__title">{pickedName}</span>
                <span className="home2-classes__sub">
                  {pickedClasses.length ? `${stationState(picked) === 'here' ? 'you are here' : stationState(picked)} · ${pickedClasses.length} class${pickedClasses.length === 1 ? '' : 'es'}` : 'coming soon: lessons are added as the classes are converted'}
                </span>
              </p>
              {pickedClasses.length > 0 && (
                <ul className="home2-classes__grid">
                  {pickedClasses.map((l) => {
                    const steps = flattenSteps(l);
                    const seen = countSeen(getLessonProgress(l.id), steps.map((f) => f.step.id));
                    const done = getLessonProgress(l.id).completed;
                    const current = resume?.lesson.id === l.id;
                    const tag = current ? 'In progress' : done ? 'Done' : seen > 0 ? 'In progress' : 'Next';
                    const chapterCount = listChapters(l).filter((c) => !c.isIntro).length;
                    return (
                      <li key={l.id}>
                        <Link className={`home2-class lift${current ? ' is-current' : ''}`} to={classPath(l.id)}>
                          <span className="home2-class__top">
                            <span className="home2-class__n">CLASS {l.classNumber}</span>
                            <span className={`home2-class__tag is-${tag === 'Done' ? 'done' : tag === 'Next' ? 'next' : 'here'}`}>{tag}</span>
                          </span>
                          <span className="home2-class__title">{l.title}</span>
                          <span className="home2-class__bar" aria-hidden="true">
                            <span style={{ width: `${done ? 100 : steps.length ? (seen / steps.length) * 100 : 0}%` }} className={done ? 'is-done' : ''} />
                          </span>
                          <span className="home2-class__steps">{chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'} · {done ? 'all steps seen' : `${steps.length} steps${seen ? ` · ${seen} seen` : ''}`}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <p className="empty-note">The roadmap is not available: it comes from the Class 0 lesson file, which is missing or invalid.</p>
        )}
      </section>

      {/* ---------- playground and practice ---------- */}
      <section className="home2-features">
        <div className="home2-feature is-dark lift">
          <p className="home2-eyebrow is-light">PLAYGROUND</p>
          <h2 className="home2-feature__title">Paste any code. Watch it run.</h2>
          <p className="home2-feature__text">C and C++, line by line, with variables, the call stack and an honest time and space complexity.</p>
          <Link className="home2-btn is-green" to="/playground">
            Open the playground
          </Link>
        </div>
        <div className="home2-feature is-ink lift">
          <p className="home2-eyebrow is-ink">PRACTICE</p>
          <h2 className="home2-feature__title">{practiceCount} questions, each linked to its lesson.</h2>
          <p className="home2-feature__text">Guess the output, pick the complexity, or write the code: the judge checks it and points you back to the step to revise.</p>
          <Link className="home2-btn is-ink" to="/practice">
            Start practising
          </Link>
        </div>
      </section>

      {invalid.length > 0 && (
        <section className="home2-section" aria-label="Lesson files with errors">
          <ul className="lesson-list">
            {invalid.map((file) => (
              <li key={file.fileId}>
                <div className="lesson-card lesson-card--invalid">
                  <span className="lesson-card__title">{file.fileId}.json</span>
                  <span className="invalid-label">
                    <span aria-hidden="true">⚠</span> invalid lesson file
                  </span>
                  <details className="invalid-details">
                    <summary>Show {file.errors.length} error(s)</summary>
                    <ul>
                      {file.errors.map((error, i) => (
                        <li key={i}>{error}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** "1 Read the notes": three of the mentor's own lines (Class 6, "10⁸ iterations per second"). */
function noteLines(): string[] {
  const { lessons } = loadLessons();
  const step = lessons.find((l) => l.id === 'class-06')?.sections.flatMap((s) => s.steps).find((s) => s.id === 'tle-assume');
  return step ? step.notes.slice(1, 4) : [];
}

// UI v3: a step reads top to bottom in three blocks, then one Next button (docs/UI_V3.md)
const HOW = [
  { n: '1', kind: 'notes', t: 'Read and understand', d: "The mentor's own lines, exactly as written in class, with page numbers, then the same idea in simple words, with tips and common mistakes.", art: [] as string[] },
  { n: '2', kind: 'beat', t: 'Watch it run and try it', d: 'Press Play: a scene shows what the computer does, beat by beat, with the code line and the variables. Change N and it runs again. ⤢ Pop out makes it big.', art: ['▶ Play  ·  ‹ 3 / 6 ›', 'N = 5 → 30 iterations'] },
  { n: '3', kind: 'code', t: 'Check yourself', d: 'Some steps ask you to guess first: what will the code do? Then the animation shows if you were right, and why.', art: ['Guess: how many times?', '✓ Right! 10 + 10N'] },
  { n: '4', kind: 'track', t: 'Next, chapter by chapter', d: "One Next button. A class is a few chapters; each chapter's last step leads to the next one. Then practise the class and solve its problem sheet.", art: ['Chapter 1  ✓ ✓ ✓ 4', 'Next chapter →'] },
] as const;

function Ring({ value }: { value: number }) {
  const c = 2 * Math.PI * 32;
  const pctText = `${Math.round(value * 100)}%`;
  return (
    <svg className="home2-ring" width="78" height="78" viewBox="0 0 80 80" role="img" aria-label={`This class is ${pctText} done`}>
      <circle cx="40" cy="40" r="32" className="home2-ring__bg" />
      <circle cx="40" cy="40" r="32" className="home2-ring__fill" strokeDasharray={`${(value * c).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 40 40)" />
      <text x="40" y="45" textAnchor="middle" className="home2-ring__text">
        {pctText}
      </text>
    </svg>
  );
}
