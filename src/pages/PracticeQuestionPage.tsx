// #/practice/:id: one practice question (docs/PAGES_V2_5.md section 2): three columns, one screen.
// Left: progress, the review queue, filters, the list. Middle: the question and its answer area.
// Right: the target (code), hints one at a time, the solution, Learn it again, Next. Hints one at a
// time, the solution after a correct answer / 2 wrong tries / "Show solution", bookmark and notes
// (My Notes, key "practice/{id}"), Previous / Next in the current list, keys ← → and 1–4.
// Practice is written for this app, not from the class notes: labelled at the top.

import helpText from '../data/help-text.json';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChatMarkdown } from '../components/assistant/ChatMarkdown';
import { CodeBlock } from '../components/lesson/CodeBlock';
import { MathText } from '../components/lesson/MathText';
import { ReviewFlag } from '../components/lesson/ReviewFlag';
import { AnswerArea } from '../components/practice/AnswerArea';
import { openAsk } from '../components/assistant/assistantBus';
import type { AskAbout } from '../components/assistant/AskAssistant';
import { useProvideAskAbout } from '../lib/askAbout';
import { BasedOn } from '../components/practice/BasedOn';
import { NotesDrawer } from '../components/user/NotesDrawer';
import { APP_NAME } from '../config';
import { loadLessons } from '../lib/loadLessons';
import { applyFilters, readFilters, writeFilters, type Filters } from '../lib/practice/filters';
import { KIND_ICON, KIND_LABEL, loadPractice } from '../lib/practice/load';
import { dueForReview, progressOf, recordAnswer, recordHint, recordSolution, updatePractice, usePractice } from '../lib/practice/progress';
import { useScreenTop } from '../lib/useScreenTop';
import { learnStep } from '../lib/learn';
import { conceptPage } from '../lib/concepts';
import { useReviewMode } from '../lib/reviewMode';
import { toggleBookmark } from '../user/actions';
import { useUser } from '../user/context';
import { notesForStep } from '../user/model';
import type { Question } from '../types/practice';
import { NotFound } from './NotFound';

// the code editor (CodeMirror) loads only for code questions
const CodeAnswer = lazy(() => import('../components/practice/CodeAnswer').then((m) => ({ default: m.CodeAnswer })));

const NO_LINKS: never[] = [];
const LEVELS = ['easy', 'medium', 'hard', 'thinking'] as const;
const KINDS: Question['kind'][] = ['mcq', 'numeric', 'formula', 'output', 'code', 'think'];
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
  const pageRef = useRef<HTMLDivElement>(null);
  useScreenTop(pageRef);
  // the AI helper is about this question (its first linked step gives the lesson context)
  const topic = q.topics[0];
  const topicLesson = loadLessons().lessons.find((l) => l.id === topic?.lesson);
  const topicNumber = topicLesson ? topicLesson.sections.flatMap((s) => s.steps).findIndex((s) => s.id === topic?.step) + 1 : 0;
  const askAbout = useMemo<AskAbout>(
    () =>
      topicLesson && topicNumber > 0
        ? { lessonId: topicLesson.id, stepNumber: topicNumber, label: `Practice · ${q.title}`, chip: `Practice · ${q.title}`, conversation: `practice:${q.id}`, practiceId: q.id }
        : { lessonId: 'app', stepNumber: 0, label: `Practice · ${q.title}`, chip: `Practice · ${q.title}`, conversation: `practice:${q.id}` },
    [topicLesson, topicNumber, q.title, q.id],
  );
  const askPage = useMemo(() => ({ about: askAbout }), [askAbout]);
  useProvideAskAbout(askPage);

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

  // the left list: the filtered list, or (no filter) the current question's class
  const filters = readFilters(params);
  const hasListFilter = Boolean(filters.list || filters.topic || filters.lesson || filters.level || filters.kind || filters.skill || filters.status || filters.q);
  const shownList = hasListFilter ? list : applyFilters(bank.questions, bank.lessonOf, { lesson: lessonId }, practice, user);
  const shownHere = shownList.findIndex((x) => x.id === q.id);
  const total = bank.questions.length;
  const solvedCount = bank.questions.filter((x) => progressOf(practice, x.id).status === 'solved').length;
  const due = dueForReview(practice, bank.questions.map((x) => x.id));
  const lessons = loadLessons().lessons;
  const setFilter = (change: Partial<Filters>) => {
    const f: Filters = { ...filters, ...change };
    delete f.list;
    const nextList = applyFilters(bank.questions, bank.lessonOf, f, practice, user);
    const target = nextList.find((x) => progressOf(practice, x.id).status !== 'solved') ?? nextList[0];
    const query = writeFilters(f).toString();
    if (target) navigate(`/practice/${target.id}${query ? `?${query}` : ''}`);
  };
  const openReview = () => {
    if (!due.length) return;
    navigate(`/practice/${due[0]}?${writeFilters({ list: due }).toString()}`);
  };
  const nextQ = next ?? bank.questions.find((x) => x.id !== q.id && progressOf(practice, x.id).status !== 'solved');
  const theory = [
    ...new Map(
      q.topics.flatMap((t) => (learnStep(t.lesson, t.step)?.concepts ?? []).flatMap((id) => {
        const page = conceptPage(id);
        return page ? [[id, page.meta.title] as const] : [];
      })),
    ).entries(),
  ];

  return (
    <div ref={pageRef} className="pr2">
      {/* ---------- left: progress, filters, the list ---------- */}
      <aside className="pr2-left" aria-label="Practice questions">
        <section className="pages-card pr2-head">
          <h1 className="pr2-h1">
            <span>Practice</span>
          </h1>
          <p className="page-how">{helpText.pages.practice} </p>
          <span className="pr2-links">
            <Link className="pr2-sheet" to="/practice/problems">
              Problem sheet →
            </Link>
            <Link className="pr2-sheet" to="/practice/progress">
              My Progress →
            </Link>
          </span>
          <p className="pr2-solved">
            <strong>{solvedCount}</strong> <span>of {total} solved</span>
            {due.length > 0 && (
              <button type="button" className="pr2-review" onClick={openReview}>
                {due.length} to review
              </button>
            )}
          </p>
          <span className="pr2-bar" aria-hidden="true">
            <span className="pr2-bar__fill" style={{ width: `${(solvedCount / Math.max(1, total)) * 100}%` }} />
          </span>
          <div className="pr2-filters" role="group" aria-label="Filters">
            <select aria-label="Class" value={filters.lesson ?? (hasListFilter ? '' : (lessonId ?? ''))} onChange={(e) => setFilter({ lesson: e.target.value || undefined, topic: undefined })}>
              <option value="">All classes</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  Class {l.classNumber}
                </option>
              ))}
            </select>
            <select aria-label="Levels" value={filters.level ?? ''} onChange={(e) => setFilter({ level: e.target.value || undefined })}>
              <option value="">All levels</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Types" value={filters.kind ?? ''} onChange={(e) => setFilter({ kind: e.target.value || undefined })}>
              <option value="">All types</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </div>
        </section>
        <nav className="pages-card pr2-list" aria-label="Questions">
          <ol className="pr2-list__ol">
            {shownList.map((x, k) => {
              const st = progressOf(practice, x.id);
              const mark = st.status === 'solved' ? '✓' : st.status === 'wrong' || st.review ? '↻' : '';
              return (
                <li key={x.id}>
                  <Link to={pathOf(x)} className={`pr2-row${x.id === q.id ? ' is-current' : ''}`} aria-current={x.id === q.id ? 'page' : undefined}>
                    <span className="pr2-row__icon" aria-hidden="true">
                      {KIND_ICON[x.kind]}
                    </span>
                    <span className="pr2-row__text">
                      <span className="pr2-row__title">
                        {k + 1}. <MathText text={x.title} />
                      </span>
                      <span className="pr2-row__sub">
                        {x.level} · {KIND_LABEL[x.kind].toLowerCase()}
                      </span>
                    </span>
                    <span className={`pr2-row__mark${mark === '↻' ? ' is-review' : ''}`} aria-label={mark === '✓' ? 'solved' : mark ? 'to review' : 'not tried'}>
                      {mark}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </aside>

      {/* ---------- middle: the question ---------- */}
      <section className="pages-card pr2-card" aria-labelledby="pr-q-title">
        <header className="pr2-card__head">
          <p className="pr2-card__where">
            {lesson ? `CLASS ${lesson.classNumber} · ` : ''}QUESTION {(shownHere >= 0 ? shownHere : here) + 1} OF {shownHere >= 0 ? shownList.length : list.length}
          </p>
          <span className={`pr-level is-${q.level}`}>{q.level}</span>
          <span className="pr2-type">
            <span aria-hidden="true">{KIND_ICON[q.kind]}</span> {KIND_LABEL[q.kind]}
          </span>
          {solved && <span className="pr-chip-s is-solved">✓ solved</span>}
          <span className="pr2-gap" />
          {q.skills.length > 0 && <span className="pr2-skills">skills: {q.skills.join(' · ')}</span>}
          <button type="button" className={`pr2-tool${bookmarked ? ' is-on' : ''}`} aria-pressed={bookmarked} title={bookmarked ? 'Bookmarked' : 'Bookmark'} onClick={() => update((d) => toggleBookmark(d, key))}>
            <span aria-hidden="true">{bookmarked ? '★' : '☆'}</span>
            <span className="sr-only">{bookmarked ? '★ Bookmarked' : '☆ Bookmark'}</span>
          </button>
          <button type="button" className="pr2-tool" title="My notes" onClick={() => setNotesOpen(true)}>
            <span aria-hidden="true">✎</span>
            <span className="sr-only">✎ My notes{noteCount ? ` (${noteCount})` : ''}</span>
          </button>
        </header>
        <div className="pr2-card__body">
          {review && q.reviewFlag && <ReviewFlag text={q.reviewFlag} />}
          <h2 id="pr-q-title" className="pr2-title">
            <MathText text={q.title} />
          </h2>
          <div className="pr-prompt">
            <ChatMarkdown text={q.prompt} links={NO_LINKS} search="" onNavigate={noop} />
          </div>
          {q.kind === 'output' && <CodeBlock code={{ language: 'cpp', content: q.code }} />}
          <div className="pr2-answer">
            {q.kind === 'code' ? (
              <Suspense fallback={<p className="pr-muted">Loading the code editor…</p>}>
                <CodeAnswer q={q} onAnswer={onAnswer} solved={solved} />
              </Suspense>
            ) : (
              <AnswerArea question={q} onAnswer={onAnswer} solved={solved} onShowSolution={openSolution} />
            )}
          </div>
          {((q.kind !== 'think' && unlocked) || (q.kind === 'think' && solutionOpen)) && <Solution q={q} />}
        </div>
      </section>

      {/* ---------- right: target, hints, learn it again, Next ---------- */}
      <aside className="pr2-right" aria-label="Help">
        {q.kind === 'code' && (
          <section className="pages-card pr2-box pr2-target" aria-label="Your code vs the target">
            <p className="pr2-box__title">YOUR CODE VS THE TARGET</p>
            <table className="pr2-target__table">
              <thead>
                <tr>
                  <th />
                  <th scope="col">target</th>
                  <th scope="col">yours</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Time</th>
                  <td>
                    <MathText text={q.code.target.time} />
                  </td>
                  <td className={solved ? 'is-ok' : ''}>{solved ? '✓ meets it' : 'Submit to see'}</td>
                </tr>
                <tr>
                  <th scope="row">Space</th>
                  <td>
                    <MathText text={q.code.target.space} />
                  </td>
                  <td className={solved ? 'is-ok' : ''}>{solved ? '✓ meets it' : ''}</td>
                </tr>
              </tbody>
            </table>
          </section>
        )}
        <section className="pages-card pr2-box pr2-stuck" aria-label="Stuck? One step at a time">
          <p className="pr2-box__title">STUCK? ONE STEP AT A TIME</p>
          {q.hints.slice(0, hintsShown).map((h, k) => (
            <p key={k} className="pr2-hint">
              <strong>Hint {k + 1}</strong> · <MathText text={h} />
            </p>
          ))}
          {hintsShown < q.hints.length && (
            <button type="button" className="pr2-dashed" onClick={showHint}>
              Show hint {hintsShown + 1} of {q.hints.length}
            </button>
          )}
          {q.kind !== 'think' &&
            !unlocked &&
            (confirming ? (
              <p className="pr-confirm" role="group" aria-label="Show the solution?">
                Try a hint first?{' '}
                <button type="button" className="pr-btn" onClick={openSolution}>
                  Show the solution
                </button>
              </p>
            ) : (
              <button type="button" className="pr2-dashed" onClick={() => setConfirming(true)}>
                Show the solution
              </button>
            ))}
          <button
            type="button"
            className="pr2-askhint"
            onClick={() => openAsk({ about: askAbout, mode: 'hint', question: 'Give me one hint for this question (no answer).', attachment: {}, send: true })}
          >
            ✦ Ask for a hint (no answer)
          </button>
        </section>
        <section className="pages-card pr2-box pr2-learn" aria-label="Learn it again">
          <p className="pr2-box__title">LEARN IT AGAIN</p>
          <BasedOn topics={q.topics} />
          {theory.map(([id, title]) => (
            <Link key={id} className="pr2-learn__card" to={`/concept/${id}`}>
              <span className="pr2-learn__small">Theory</span>
              <span className="pr2-learn__title">{title} →</span>
            </Link>
          ))}
        </section>
        {nextQ ? (
          <Link className="pr2-next" to={pathOf(nextQ)}>
            <span>
              Next: <MathText text={nextQ.title} />
            </span>
            <span className="pr2-next__arrow" aria-hidden="true">
              →
            </span>
          </Link>
        ) : (
          <p className="pr2-done">All solved. 🎉</p>
        )}
      </aside>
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
