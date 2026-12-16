// The home page (docs/HOME_V3.md): the hero (pill, headline, one sentence, Start Class 0 or the
// Continue card, the 3D lesson pages); how every step works (Read, Watch it run, Try it); the
// course (the Class 0 roadmap's DSA 1 topics as buttons, the picked topic's classes as cards, DSA 2
// in one line); Practice, Playground and Ask Notebook AI; invalid lesson files are listed with their
// errors so they are never silently hidden.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { HeroPages } from '../components/home/HeroPages';
import { openAsk } from '../components/assistant/assistantBus';
import { ASSISTANT_NAME, CLASS_MODULE } from '../config';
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

export function HomePage() {
  const { lessons, invalid } = loadLessons();
  useProgressVersion();
  const resume = resumePoint();
  const roadmap = findRoadmap(lessons);
  const practiceCount = loadPractice().questions.length;
  const moduleOf = (l: Lesson) => CLASS_MODULE[l.id] ?? 0;
  const classesIn = (m: number) => lessons.filter((l) => moduleOf(l) === m);
  const here = resume ? moduleOf(resume.lesson) : 1;
  const [picked, setPicked] = useState<number>(here);
  const groups = roadmap?.diagram.groups ?? [];
  const first = groups[0];
  const later = groups.slice(1);
  const topicDone = (m: number) => {
    const cls = classesIn(m);
    return cls.length > 0 && cls.every((l) => getLessonProgress(l.id).completed);
  };
  const resumeAt = resume ? chapterOf(resume.lesson, resume.step.number) : null;
  const firstLesson = lessons[0];

  // "← All classes" on a Class page comes back to the course
  const { state } = useLocation();
  const toCourse = (state as { scrollTo?: string } | null)?.scrollTo === 'journey';
  useEffect(() => {
    if (toCourse) document.getElementById('course-heading')?.scrollIntoView({ block: 'start' });
  }, [toCourse]);

  return (
    <div className="home3">
      <WelcomeDialog />

      {/* ---------- hero ---------- */}
      <section className="home3-hero">
        <div className="home3-hero__in">
          <div className="home3-hero__text">
            <p className="home3-pill">
              <span className="home3-pill__dot" aria-hidden="true" />
              DSA class notes · {lessons.length} {lessons.length === 1 ? 'class' : 'classes'} ready
            </p>
            <h1 className="home3-title">
              Your DSA class, one clear step <mark className="home3-mark">at a time.</mark>
            </h1>
            <p className="home3-lead">Read the mentor&apos;s notes, watch the code run line by line, then practice. Made for anyone who missed a class or wants to see it again.</p>
            {resume ? (
              <Link className="home3-resume" to={stepPath(resume.lesson.id, resume.step.number)}>
                <span className="home3-resume__n" aria-hidden="true">
                  C{resume.lesson.classNumber}
                </span>
                <span className="home3-resume__text">
                  <span className="home3-resume__eyebrow">Continue where you stopped</span>
                  <span className="home3-resume__title">
                    Class {resume.lesson.classNumber} · {resumeAt ? `${resumeAt.chapter.label} · step ${resumeAt.stepInChapter} of ${resumeAt.stepsInChapter}` : `step ${resume.step.number} of ${resume.steps.length}`}
                  </span>
                  <span className="home3-resume__line">
                    <MathText text={resume.step.step.title} />
                  </span>
                  <span className="home3-bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(resume.done * 100)}%` }} />
                  </span>
                </span>
                <span className="home3-resume__arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            ) : (
              <div className="home3-cta">
                <Link className="home3-btn" to={firstLesson ? stepPath(firstLesson.id, 1) : '/'}>
                  Start with Class {firstLesson?.classNumber ?? 0} <span aria-hidden="true">→</span>
                </Link>
                <a className="home3-link" href="#course-heading" onClick={(e) => { e.preventDefault(); document.getElementById('course-heading')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>
                  See all classes <span aria-hidden="true">↓</span>
                </a>
              </div>
            )}
          </div>
          <HeroPages />
        </div>
      </section>

      {/* ---------- how every step works ---------- */}
      <section className="home3-section" aria-labelledby="how-heading">
        <h2 id="how-heading" className="home3-eyebrow">
          Every step works the same way
        </h2>
        <ol className="home3-how">
          <li>
            <span className="home3-how__icon is-notes" aria-hidden="true">1</span>
            <span>
              <b>Read</b>
              <span>The mentor&apos;s notes, word for word, with a plain explanation under them.</span>
            </span>
          </li>
          <li>
            <span className="home3-how__icon is-play" aria-hidden="true">▶</span>
            <span>
              <b>Watch it run</b>
              <span>Press Play: the code runs line by line and a note says what each move does.</span>
            </span>
          </li>
          <li>
            <span className="home3-how__icon is-try" aria-hidden="true">✓</span>
            <span>
              <b>Try it</b>
              <span>Change the numbers, guess first, then solve the class&apos;s practice problems.</span>
            </span>
          </li>
        </ol>
      </section>

      {/* ---------- the course ---------- */}
      <section className="home3-section" aria-labelledby="course-heading">
        <div className="home3-course__head">
          <div>
            <h2 id="course-heading" className="home3-h2">
              The course
            </h2>
            <p className="home3-sub">Pick a topic, then a class. Topics in grey are coming as the classes are added.</p>
          </div>
          {roadmap && (
            <p className="home3-source">
              From the Class {roadmap.classNumber} roadmap · notes page {roadmap.page}
            </p>
          )}
        </div>
        {first ? (
          <>
            <div className="home3-topics" role="group" aria-label={`${first.name} topics`} data-scroll-x>
              {first.items.map((item, k) => {
                const m = k + 1;
                const soon = classesIn(m).length === 0;
                const done = topicDone(m);
                return (
                  <button key={item} type="button" className={`home3-topic${picked === m ? ' is-on' : ''}${done ? ' is-done' : ''}`} aria-pressed={picked === m} disabled={soon} onClick={() => setPicked(m)}>
                    <span className="home3-topic__n" aria-hidden="true">
                      {done ? '✓' : m}
                    </span>
                    {item}
                    {done && <span className="sr-only"> (done)</span>}
                    {soon && <span className="sr-only"> (coming)</span>}
                  </button>
                );
              })}
            </div>
            <ul className="home3-classes" aria-live="polite" aria-label={`${first.items[picked - 1] ?? ''} classes`}>
              {classesIn(picked).map((l) => {
                const steps = flattenSteps(l);
                const progress = getLessonProgress(l.id);
                const seen = countSeen(progress, steps.map((s) => s.step.id));
                const done = progress.completed;
                const current = resume?.lesson.id === l.id && !done;
                const startHere = !resume && l.id === firstLesson?.id;
                const badge = done ? 'Done' : current || seen > 0 ? 'In progress' : startHere ? 'Start here' : '';
                const chapters = listChapters(l).filter((c) => !c.isIntro).length;
                const pct = done ? 100 : steps.length ? Math.round((seen / steps.length) * 100) : 0;
                return (
                  <li key={l.id}>
                    <Link className={`home3-class${current ? ' is-current' : ''}`} to={classPath(l.id)}>
                      <span className="home3-class__top">
                        <span className="home3-class__n">CLASS {l.classNumber}</span>
                        {badge && <span className={`home3-badge${done ? ' is-done' : ''}`}>{badge}</span>}
                      </span>
                      <span className="home3-class__title">{l.title}</span>
                      <span className="home3-class__foot">
                        <span className={`home3-bar${done ? ' is-done' : ''}`} aria-hidden="true">
                          <span style={{ width: `${pct}%` }} />
                        </span>
                        <span className="home3-class__meta">
                          <span>
                            {chapters} {chapters === 1 ? 'chapter' : 'chapters'} · {steps.length} steps{seen > 0 && !done ? ` · ${seen} seen` : ''}
                          </span>
                          <span className="home3-class__cta">{done ? 'Review' : seen > 0 ? 'Continue' : 'Start'} →</span>
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {later.map((g) => (
              <p key={g.name} className="home3-later">
                After {first.name} comes <b>{g.name}</b>: {g.items.join(', ')}.
              </p>
            ))}
          </>
        ) : (
          <p className="empty-note">The roadmap is not available: it comes from the Class 0 lesson file, which is missing or invalid.</p>
        )}
      </section>

      {/* ---------- tools ---------- */}
      <section className="home3-section is-last" aria-labelledby="tools-heading">
        <h2 id="tools-heading" className="home3-eyebrow">
          When you want more
        </h2>
        <div className="home3-tools">
          <Link className="home3-tool" to="/practice">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="4" width="20" height="20" rx="5" />
              <path d="M9 14.5l3 3 7-7" />
            </svg>
            <b>Practice</b>
            <span>
              {practiceCount} questions linked to their lessons, and the class&apos;s problem sheet.
            </span>
          </Link>
          <Link className="home3-tool" to="/playground">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 8l-6 6 6 6M18 8l6 6-6 6" />
            </svg>
            <b>Playground</b>
            <span>Run your own C or C++ line by line, with its time and space complexity.</span>
          </Link>
          <button type="button" className="home3-tool" onClick={() => openAsk({ attachment: {}, question: '' })}>
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 7h18v11H12l-5 4v-4H5z" />
            </svg>
            <b>Ask {ASSISTANT_NAME}</b>
            <span>Stuck on a step? Ask the AI helper (press / on any page). It is not your mentor and can make mistakes.</span>
          </button>
        </div>
      </section>

      {invalid.length > 0 && (
        <section className="home3-section" aria-label="Lesson files with errors">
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
