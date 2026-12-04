// #/practice: the Practice home (docs/PRACTICE.md "Pages"). Progress and streak, Continue / Quick 5 /
// Review mistakes, one card per class, weak topics, and the filtered list (filters in the URL).
// Practice is written for this app, not from the class notes: the page says so at the top.

import { Link, useNavigate, useSearchParams } from 'react-router';
import { PracticeLabel } from '../components/practice/PracticeLabel';
import { StepLink } from '../components/practice/StepLink';
import { getLessonProgress } from '../lib/progress';
import { loadLessons } from '../lib/loadLessons';
import { applyFilters, hasFilters, isBookmarked, readFilters, writeFilters, type Filters } from '../lib/practice/filters';
import { KIND_ICON, KIND_LABEL, loadPractice } from '../lib/practice/load';
import { dueForReview, progressOf, streakLength, usePractice } from '../lib/practice/progress';
import { useUser } from '../user/context';
import type { Question } from '../types/practice';

const LEVELS = ['easy', 'medium', 'hard', 'thinking'] as const;
const KINDS: Question['kind'][] = ['mcq', 'numeric', 'formula', 'output', 'code', 'think'];

export default function PracticePage() {
  const bank = loadPractice();
  const practice = usePractice();
  const { data: user } = useUser();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const filters = readFilters(params);
  const lessons = loadLessons().lessons;
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const classLabel = (lessonId: string | undefined) => {
    const l = lessonId ? lessonById.get(lessonId) : undefined;
    return l ? `Class ${l.classNumber}` : '';
  };

  const solved = bank.questions.filter((q) => progressOf(practice, q.id).status === 'solved').length;
  const streak = streakLength(practice);
  const ids = bank.questions.map((q) => q.id);
  const due = dueForReview(practice, ids);
  const unsolved = bank.questions.filter((q) => progressOf(practice, q.id).status !== 'solved');
  const next = unsolved[0];
  const skills = [...new Set(bank.questions.flatMap((q) => q.skills))].sort();

  const set = (change: Partial<Filters>) => {
    const f = { ...filters, ...change };
    delete f.list;
    setParams(writeFilters(f), { replace: true });
  };
  const openList = (list: string[]) => {
    if (list.length === 0) return;
    const p = writeFilters({ list });
    navigate(`/practice/${list[0]}?${p.toString()}`);
  };
  const quick5 = () => {
    const opened = new Set(lessons.filter((l) => getLessonProgress(l.id).seen.length > 0).map((l) => l.id));
    const pool = unsolved.filter((q) => opened.size === 0 || opened.has(bank.lessonOf.get(q.id) ?? ''));
    const shuffled = [...(pool.length >= 5 ? pool : unsolved)].sort(() => Math.random() - 0.5);
    // mixed kinds: one of each kind first
    const picked: Question[] = [];
    for (const kind of KINDS) {
      const q = shuffled.find((x) => x.kind === kind && !picked.includes(x));
      if (q && picked.length < 5) picked.push(q);
    }
    for (const q of shuffled) if (picked.length < 5 && !picked.includes(q)) picked.push(q);
    openList(picked.map((q) => q.id));
  };

  // weak topics: the skills with the most wrong answers
  const weak = (() => {
    const count = new Map<string, number>();
    for (const q of bank.questions) {
      const p = progressOf(practice, q.id);
      const mistakes = p.status === 'wrong' ? 1 + Math.max(0, p.attempts - 1) : p.review ? 1 : 0;
      if (mistakes) for (const s of q.skills) count.set(s, (count.get(s) ?? 0) + mistakes);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  })();

  const list = applyFilters(bank.questions, bank.lessonOf, filters, practice, user);
  const query = writeFilters(filters).toString();

  return (
    <div className="pr-page">
      <header className="pr-head">
        <h1>
          <span aria-hidden="true">🎯</span> Practice
        </h1>
        <PracticeLabel />
        <p className="pr-head__stats">
          <strong>
            {solved} of {bank.questions.length}
          </strong>{' '}
          solved
          {streak > 0 && (
            <>
              {' '}
              · <strong>{streak}</strong> day{streak === 1 ? '' : 's'} in a row
            </>
          )}
        </p>
        <div className="pr-actions">
          {next ? (
            <Link className="pr-btn is-main" to={`/practice/${next.id}`}>
              Continue →
            </Link>
          ) : (
            <span className="pr-btn is-done">All solved ✓</span>
          )}
          <button type="button" className="pr-btn" onClick={quick5} disabled={unsolved.length === 0}>
            Quick 5
          </button>
          <button type="button" className="pr-btn" onClick={() => openList(due)} disabled={due.length === 0} aria-describedby="pr-due">
            Review mistakes{due.length ? ` (${due.length})` : ''}
          </button>
          <span id="pr-due" className="pr-muted">
            {due.length === 0 ? 'No mistakes due for review today.' : ''}
          </span>
        </div>
      </header>

      {!hasFilters(filters) && (
        <>
          <section aria-labelledby="pr-classes">
            <h2 id="pr-classes" className="pr-h2">
              By class
            </h2>
            <ul className="pr-classes">
              {bank.files.map((f) => {
                const l = lessonById.get(f.lesson);
                const done = f.questions.filter((q) => progressOf(practice, q.id).status === 'solved').length;
                const code = f.questions.filter((q) => q.kind === 'code').length;
                return (
                  <li key={f.lesson}>
                    <button type="button" className="pr-class" onClick={() => set({ lesson: f.lesson })}>
                      <span className="pr-class__name">{l ? `Class ${l.classNumber}` : f.lesson}</span>
                      <span className="pr-class__title">{l?.title}</span>
                      <span className="pr-bar" aria-hidden="true">
                        <span style={{ width: `${(done / f.questions.length) * 100}%` }} />
                      </span>
                      <span className="pr-class__count">
                        {done} / {f.questions.length} solved · {f.questions.length} questions{code ? ` (${code} code)` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {weak.length > 0 && (
            <section aria-labelledby="pr-weak" className="pr-weak">
              <h2 id="pr-weak" className="pr-h2">
                Weak topics
              </h2>
              <ul>
                {weak.map(([skill, n]) => {
                  const steps = [...new Set(bank.questions.filter((q) => q.skills.includes(skill)).flatMap((q) => q.topics.map((t) => `${t.lesson}/${t.step}`)))].slice(0, 4);
                  return (
                    <li key={skill}>
                      <strong>{skill}</strong> · {n} mistake{n === 1 ? '' : 's'} ·{' '}
                      <button type="button" className="pr-link" onClick={() => set({ skill })}>
                        Practise this skill
                      </button>
                      <span className="pr-weak__steps">
                        Revise:{' '}
                        {steps.map((key) => (
                          <StepLink key={key} stepKey={key} />
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}

      <section aria-labelledby="pr-list" className="pr-list">
        <h2 id="pr-list" className="pr-h2">
          {filters.list ? 'This set' : hasFilters(filters) ? 'Questions' : 'All questions'}
        </h2>
        {!filters.list && (
          <div className="pr-filters" role="group" aria-label="Filters">
            <select aria-label="Class" value={filters.lesson ?? ''} onChange={(e) => set({ lesson: e.target.value || undefined })}>
              <option value="">All classes</option>
              {bank.files.map((f) => (
                <option key={f.lesson} value={f.lesson}>
                  {classLabel(f.lesson) || f.lesson}
                </option>
              ))}
            </select>
            <select aria-label="Level" value={filters.level ?? ''} onChange={(e) => set({ level: e.target.value || undefined })}>
              <option value="">Any level</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Kind" value={filters.kind ?? ''} onChange={(e) => set({ kind: e.target.value || undefined })}>
              <option value="">Any kind</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
            <select aria-label="Skill" value={filters.skill ?? ''} onChange={(e) => set({ skill: e.target.value || undefined })}>
              <option value="">Any skill</option>
              {skills.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select aria-label="Status" value={filters.status ?? ''} onChange={(e) => set({ status: (e.target.value || undefined) as Filters['status'] })}>
              <option value="">Any status</option>
              <option value="new">New</option>
              <option value="solved">Solved</option>
              <option value="wrong">Wrong</option>
              <option value="bookmarked">Bookmarked</option>
            </select>
            <input type="search" aria-label="Search questions" placeholder="Search…" value={filters.q ?? ''} onChange={(e) => set({ q: e.target.value || undefined })} />
          </div>
        )}
        {filters.topic && <p className="pr-muted">Questions based on one lesson step.</p>}
        {hasFilters(filters) && (
          <button type="button" className="pr-link" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </button>
        )}
        <p className="pr-muted" aria-live="polite">
          {list.length} question{list.length === 1 ? '' : 's'}
        </p>
        <ol className="pr-rows">
          {list.map((q) => {
            const status = progressOf(practice, q.id).status;
            return (
              <li key={q.id}>
                <Link to={`/practice/${q.id}${query ? `?${query}` : ''}`} className="pr-row">
                  <span className={`pr-dot is-${status}`} aria-label={status === 'new' ? 'not tried' : status} title={status} />
                  <span className="pr-row__title">{q.title}</span>
                  <span className="pr-row__meta">
                    {classLabel(bank.lessonOf.get(q.id))} · <span className={`pr-level is-${q.level}`}>{q.level}</span> ·{' '}
                    <span aria-hidden="true">{KIND_ICON[q.kind]}</span> {KIND_LABEL[q.kind]}
                    {isBookmarked(q, user) && <span aria-label="bookmarked"> ★</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

