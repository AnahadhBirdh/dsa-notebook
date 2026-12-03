// #/practice/:id: one practice question (docs/PRACTICE.md "Pages"). Question on the left (the
// "Based on" box, the prompt), the answer area on the right (one column on phones). Hints one at a
// time, the solution after a correct answer / 2 wrong tries / "Show solution", bookmark and notes
// (My Notes, key "practice/{id}"), Previous / Next in the current list, keys ← → and 1–4.
// Practice is written for this app, not from the class notes: labelled at the top.

import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChatMarkdown } from '../components/assistant/ChatMarkdown';
import { PracticeLabel } from '../components/practice/PracticeLabel';
import { CodeBlock } from '../components/lesson/CodeBlock';
import { MathText } from '../components/lesson/MathText';
import { ReviewFlag } from '../components/lesson/ReviewFlag';
import { AnswerArea } from '../components/practice/AnswerArea';
import { AiHint } from '../components/practice/AiHint';
import { BasedOn } from '../components/practice/BasedOn';
import { NotesDrawer } from '../components/user/NotesDrawer';
import { APP_NAME } from '../config';
import { loadLessons } from '../lib/loadLessons';
import { applyFilters, readFilters } from '../lib/practice/filters';
import { KIND_ICON, KIND_LABEL, loadPractice } from '../lib/practice/load';
import { progressOf, recordAnswer, recordHint, recordSolution, updatePractice, usePractice } from '../lib/practice/progress';
import { useReviewMode } from '../lib/reviewMode';
import { toggleBookmark } from '../user/actions';
import { useUser } from '../user/context';
import { notesForStep } from '../user/model';
import type { Question } from '../types/practice';
import { NotFound } from './NotFound';

// the code editor (CodeMirror) loads only for code questions
const CodeAnswer = lazy(() => import('../components/practice/CodeAnswer').then((m) => ({ default: m.CodeAnswer })));

const NO_LINKS: never[] = [];
const noop = () => {};

export default function PracticeQuestionPage() {
  const { id = '' } = useParams();
  const q = loadPractice().byId.get(id);
  if (!q) return <NotFound />;
  return <QuestionView key={q.id} q={q} />;
}

function QuestionView({ q }: { q: Question }) {
  const bank = loadPractice();
  const practice = usePractice();
  const { data: user, update } = useUser();
  const review = useReviewMode();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const progress = progressOf(practice, q.id);
  const solved = progress.status === 'solved';
  const [wrongHere, setWrongHere] = useState(0);
  const [hintsShown, setHintsShown] = useState(progress.hintsUsed);
  const [solutionOpen, setSolutionOpen] = useState(progress.solutionSeen === true || solved);
  const [confirming, setConfirming] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const key = `practice/${q.id}`;
  const bookmarked = user.marks[key]?.bookmarked === true;
  const noteCount = notesForStep(user, key).length;

  const lessonId = bank.lessonOf.get(q.id);
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  const search = params.toString();
  const list = applyFilters(bank.questions, bank.lessonOf, readFilters(params), practice, user);
  const here = list.findIndex((x) => x.id === q.id);
  const prev = here > 0 ? list[here - 1] : undefined;
  const next = here >= 0 ? list[here + 1] : undefined;
  const pathOf = (x: Question) => `/practice/${x.id}${search ? `?${search}` : ''}`;

  useEffect(() => {
    document.title = `${q.title} · Practice · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [q.title]);

  // ← / → previous / next question (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      if (e.key === 'ArrowLeft' && prev) navigate(pathOf(prev));
      if (e.key === 'ArrowRight' && next) navigate(pathOf(next));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onAnswer = (correct: boolean) => {
    updatePractice((d) => recordAnswer(d, q.id, correct));
    if (correct) openSolution();
    else setWrongHere((w) => w + 1);
  };
  const openSolution = () => {
    setSolutionOpen(true);
    setConfirming(false);
    updatePractice((d) => recordSolution(d, q.id));
  };
  const showHint = () => {
    const n = Math.min(q.hints.length, hintsShown + 1);
    setHintsShown(n);
    updatePractice((d) => recordHint(d, q.id, n));
  };
  const unlocked = solutionOpen || wrongHere >= 2;

  return (
    <div className="pr-q">
      <nav className="pr-q__nav" aria-label="Practice">
        <Link to={`/practice${search ? `?${search}` : ''}`}>← Practice</Link>
        {here >= 0 && (
          <span className="pr-muted">
            {here + 1} of {list.length}
          </span>
        )}
      </nav>
      <div className="pr-q__grid">
        <section className="pr-q__question" aria-labelledby="pr-q-title">
          {review && q.reviewFlag && <ReviewFlag text={q.reviewFlag} />}
          <p className="pr-q__chips">
            {lesson && <span className="pr-chip-s">Class {lesson.classNumber}</span>}
            <span className={`pr-level is-${q.level}`}>{q.level}</span>
            <span className="pr-chip-s">
              <span aria-hidden="true">{KIND_ICON[q.kind]}</span> {KIND_LABEL[q.kind]}
            </span>
            {solved && <span className="pr-chip-s is-solved">✓ solved</span>}
          </p>
          <h1 id="pr-q-title" className="pr-q__title">
            <MathText text={q.title} />
          </h1>
          <PracticeLabel />
          <BasedOn topics={q.topics} />
          <div className="pr-prompt">
            <ChatMarkdown text={q.prompt} links={NO_LINKS} search="" onNavigate={noop} />
          </div>
          {q.kind === 'output' && <CodeBlock code={{ language: 'cpp', content: q.code }} />}
          <div className="pr-tools" role="group" aria-label="Your tools">
            <button type="button" className={`pr-btn${bookmarked ? ' is-on' : ''}`} aria-pressed={bookmarked} onClick={() => update((d) => toggleBookmark(d, key))}>
              {bookmarked ? '★ Bookmarked' : '☆ Bookmark'}
            </button>
            <button type="button" className="pr-btn" onClick={() => setNotesOpen(true)}>
              ✎ My notes{noteCount ? ` (${noteCount})` : ''}
            </button>
          </div>
        </section>

        <section className="pr-q__answer" aria-label="Your answer">
          {q.kind === 'code' ? (
            <Suspense fallback={<p className="pr-muted">Loading the code editor…</p>}>
              <CodeAnswer q={q} onAnswer={onAnswer} solved={solved} />
            </Suspense>
          ) : (
            <AnswerArea question={q} onAnswer={onAnswer} solved={solved} onShowSolution={openSolution} />
          )}

          {q.hints.length > 0 && (
            <div className="pr-hints">
              <ol>
                {q.hints.slice(0, hintsShown).map((h, k) => (
                  <li key={k} className="pr-hint">
                    <strong>Hint {k + 1}.</strong> <MathText text={h} />
                  </li>
                ))}
              </ol>
              {hintsShown < q.hints.length && (
                <button type="button" className="pr-btn" onClick={showHint}>
                  Show hint {hintsShown + 1} of {q.hints.length}
                </button>
              )}
            </div>
          )}
          <AiHint q={q} lessonTitle={lesson?.title ?? ''} onFallback={hintsShown < q.hints.length ? showHint : null} />

          {q.kind !== 'think' && (
            <div className="pr-solution">
              {unlocked ? (
                <Solution q={q} />
              ) : confirming ? (
                <p className="pr-confirm" role="group" aria-label="Show the solution?">
                  Try a hint first?{' '}
                  {hintsShown < q.hints.length && (
                    <button type="button" className="pr-btn" onClick={() => (setConfirming(false), showHint())}>
                      Show a hint
                    </button>
                  )}
                  <button type="button" className="pr-btn" onClick={openSolution}>
                    Show the solution
                  </button>
                </p>
              ) : (
                <button type="button" className="pr-link" onClick={() => setConfirming(true)}>
                  Show solution
                </button>
              )}
            </div>
          )}
          {q.kind === 'think' && solutionOpen && <Solution q={q} />}

          <nav className="pr-prevnext" aria-label="Questions">
            {prev ? (
              <Link className="pr-btn" to={pathOf(prev)}>
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link className="pr-btn is-main" to={pathOf(next)}>
                Next question →
              </Link>
            ) : (
              <Link className="pr-btn" to={`/practice${search ? `?${search}` : ''}`}>
                Back to the list
              </Link>
            )}
          </nav>
        </section>
      </div>
      {notesOpen && <NotesDrawer stepKey={key} stepLabel={`Practice · ${q.title}`} onClose={() => setNotesOpen(false)} />}
    </div>
  );
}

function Solution({ q }: { q: Question }) {
  return (
    <div className="pr-solution__box">
      <h2 className="pr-h3">{q.kind === 'think' ? 'Model answer' : 'Solution'}</h2>
      {q.solution.map((p, k) => (
        <p key={k}>
          <MathText text={p} />
        </p>
      ))}
      {q.kind === 'code' && (
        <>
          <CodeBlock code={{ language: 'cpp', content: q.code.reference }} />
          <Link className="pr-btn" to={`/playground/practice/${q.id}`}>
            Open in Playground
          </Link>
        </>
      )}
    </div>
  );
}
