// #/practice/problems (docs/PRACTICE.md "Problem sheet"): the batch's classwork / homework problem
// names for every class, in two tabs (Prev Sem / This Sem). Names, types, levels and platforms are
// shown exactly as in src/data/practice-registry.json; nothing is added. Not from the class notes.
import helpText from '../data/help-text.json';
import { Help } from '../components/layout/Help';
import { useEffect, useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import { classesOf, countTypes, loadRegistry, PLATFORM_NAME, platformOf } from '../lib/registry';
import { canonicalId, markDone, markUndone, useProgress, type How, type ProgressData, type SolvedEntry } from '../progress/store';
import { logUniqueTotal } from '../progress/stats';
import type { BatchId, PracticeClass, RegistryProblem } from '../types/registry';

export default function ProblemSheetPage() {
  const result = loadRegistry();
  const [params, setParams] = useSearchParams();
  const tabsId = useId();
  const progress = useProgress();
  useEffect(() => {
    if (result.ok) logUniqueTotal(result.registry);
  }, [result]);

  if (!result.ok)
    return (
      <div className="page ps">
        <h1 className="ps-h1">Problem sheet</h1>
        <div className="ps-error" role="alert">
          <p>
            <strong>The problem sheet file (src/data/practice-registry.json) failed its check</strong>, so it isn't shown:
          </p>
          <ul>
            {result.errors.slice(0, 20).map((e) => (
              <li key={e}>
                <code>{e}</code>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );

  const { registry } = result;
  const batch: BatchId = params.get('sem') === 'curr' ? 'curr' : 'prev';
  const classFilter = params.get('class');
  const classes = classesOf(registry, batch).filter((item) => !classFilter || item.rawTitle.match(/Class\s+(\d+(?:\.\d+)?)/i)?.[1] === classFilter);
  const problems = classes.flatMap((c) => c.problems);
  const types = countTypes(problems);
  // each problem once, even when several classes list it (Phase 124)
  const uniqueIds = new Set(problems.map(canonicalId));
  const doneCount = [...uniqueIds].filter((id) => id in progress.solved).length;
  const choose = (id: BatchId) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (id === 'prev') next.delete('sem');
    else next.set('sem', id);
    return next;
  }, { replace: true });

  return (
    <div className="page ps">
      <p className="ps-back">
        <Link to="/practice">← Practice questions</Link>
      </p>
      <h1 className="ps-h1">Problem sheet</h1>
      <p className="page-how">{helpText.pages.practice}</p>
      {classFilter && <p>Class {classFilter} · <Link to={batch === 'prev' ? '/practice/problems' : '/practice/problems?sem=curr'}>Show all classes</Link></p>}
      {registry.source && <p className="ps-source">Source: {registry.source}</p>}
      <p className="ps-source">
        GeeksforGeeks and LeetCode problems are ticked for you: add your usernames on <Link to="/practice/progress">My Progress</Link>.
      </p>

      <Help label="Practice tabs" text={helpText.features.practiceTabs} />
      <div className="ps-tabs" role="tablist" aria-label="Semester">
        {registry.batches.map((b) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            id={`${tabsId}-${b.id}`}
            aria-selected={batch === b.id}
            aria-controls={`${tabsId}-panel`}
            className={`ps-tab${batch === b.id ? ' is-on' : ''}`}
            onClick={() => choose(b.id)}
          >
            {b.label}
            <span className="ps-tab__count">{b.classCount} classes</span>
          </button>
        ))}
      </div>

      <section id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${batch}`} className="ps-panel">
        <p className="ps-summary" aria-live="polite">
          {uniqueIds.size} problems ({doneCount} done) in {classes.filter((c) => c.problems.length).length} of {classes.length} classes · {types.classwork} classwork · {types.homework} homework rows
        </p>
        <ol className="ps-classes">
          {classes.map((c) => (
            <ClassRow key={c.id} item={c} progress={progress} />
          ))}
        </ol>
      </section>
    </div>
  );
}

/** A manual tick: only after "Did you get it Accepted?" (how "self", dated today). */
function tickSelf(key: string): void {
  if (window.confirm('Did you get it Accepted?')) markDone(key, 'self');
}

/** Undoing a manual tick asks first, because it changes the streak. */
function undoSelf(key: string): void {
  if (window.confirm('Undo? This removes it from your streak.')) markUndone(key);
}

const HOW_LABEL: Record<How, string> = { gfg: '✓ GFG', 'gfg-import': '✓ GFG', leetcode: '✓ LeetCode', self: '✓ self' };

function ClassRow({ item, progress }: { item: PracticeClass; progress: ProgressData }) {
  if (item.problems.length === 0)
    return (
      <li className="ps-class is-empty" aria-disabled="true" data-class={item.id}>
        <span className="ps-class__title">{item.title}</span>
        <span className="ps-class__count">no problems listed</span>
      </li>
    );
  const t = countTypes(item.problems);
  const doneHere = item.problems.filter((p) => canonicalId(p) in progress.solved).length;
  const total = item.problems.length;
  return (
    <li className="ps-class" data-class={item.id}>
      <details>
        <summary>
          <span className="ps-class__arrow" aria-hidden="true">▸</span>
          <span className="ps-class__title">{item.title}</span>
          <span className="ps-class__count">
            {total} problem{total === 1 ? '' : 's'} · {t.classwork} CW · {t.homework} HW ·{' '}
            <span className={doneHere > 0 ? 'ps-class__done' : undefined}>
              {doneHere}/{total} done
            </span>
          </span>
          <span className="ps-class__bar" aria-hidden="true">
            <span style={{ width: `${(doneHere / total) * 100}%` }} />
          </span>
        </summary>
        <ul className="practice__problems ps-problems">
          {item.problems.map((p, k) => (
            <ProblemRow key={`${k}-${p.name}`} problem={p} problemId={canonicalId(p)} entry={progress.solved[canonicalId(p)]} />
          ))}
        </ul>
      </details>
    </li>
  );
}

function ProblemRow({ problem: p, problemId, entry }: { problem: RegistryProblem; problemId: string; entry: SolvedEntry | undefined }) {
  const site = platformOf(p);
  const siteName = site ? PLATFORM_NAME[site] : null;
  // GFG is always detected; LeetCode is detected for the last 20 accepted, so an older solve can be
  // ticked once ("I solved this before"); other sites are ticked by hand
  const action = entry
    ? entry.how === 'self'
      ? { label: 'Undo', aria: `Undo: ${p.name}`, run: () => undoSelf(problemId) }
      : null
    : site === 'gfg'
      ? null
      : site === 'leetcode'
        ? { label: 'I solved this before', aria: `I solved this before: ${p.name}`, run: () => tickSelf(problemId) }
        : { label: 'Mark done', aria: `Mark done: ${p.name}`, run: () => tickSelf(problemId) };
  return (
    <li className={`practice__problem ps-problem${entry ? ' is-done' : ''}`}>
      {entry ? (
        <span className={`ps-status is-done is-${entry.how}`}>{HOW_LABEL[entry.how]}</span>
      ) : (
        <span className="ps-status" title={site === 'gfg' ? 'Ticked automatically from your GeeksforGeeks profile' : undefined}>
          <span className="ps-circle" aria-hidden="true" />
          <span className="sr-only">not done yet</span>
        </span>
      )}
      <span className={`practice__type is-${p.type}`} title={p.type === 'classwork' ? 'Classwork' : 'Homework'}>
        {p.type === 'classwork' ? 'CW' : 'HW'}
        <span className="sr-only"> ({p.type})</span>
      </span>
      <span className="ps-problem__body">
        {p.url ? (
          <a className="ps-problem__name ps-problem__link" href={p.url} target="_blank" rel="noopener noreferrer">
            <span className="ps-problem__text">{p.name}</span>
            <span className="ps-problem__ext" aria-hidden="true">
              {' '}
              ↗
            </span>
            <span className="sr-only"> (opens {siteName ?? 'the problem'} in a new tab)</span>
          </a>
        ) : (
          <span className="ps-problem__name">
            <span className="ps-problem__text">{p.name}</span>
          </span>
        )}
        {siteName &&
          (p.url ? (
            <a className="practice__chip ps-chip-link" href={p.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
              {siteName}
            </a>
          ) : (
            <span className="practice__chip">{siteName}</span>
          ))}
        <span className={`practice__chip is-${p.difficulty}`}>{p.difficulty}</span>
        {action && (
          <button type="button" className="ps-tick" aria-label={action.aria} onClick={action.run}>
            {action.label}
          </button>
        )}
      </span>
    </li>
  );
}
