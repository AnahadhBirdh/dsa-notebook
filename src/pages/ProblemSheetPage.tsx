// #/practice/problems (docs/PRACTICE.md "Problem sheet"): the batch's classwork / homework problem
// names for every class, in two tabs (Prev Sem / This Sem). Names, types, levels and platforms are
// shown exactly as in src/data/practice-registry.json; nothing is added. Not from the class notes.
import { useId } from 'react';
import { Link, useSearchParams } from 'react-router';
import { classesOf, countTypes, loadRegistry, PLATFORM_NAME, platformOf } from '../lib/registry';
import { markDone, markUndone, problemKey, useProgress, type ProgressData } from '../progress/store';
import type { BatchId, PracticeClass, RegistryProblem } from '../types/registry';

export default function ProblemSheetPage() {
  const result = loadRegistry();
  const [params, setParams] = useSearchParams();
  const tabsId = useId();
  const progress = useProgress();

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
  const classes = classesOf(registry, batch);
  const problems = classes.flatMap((c) => c.problems);
  const types = countTypes(problems);
  const doneCount = classes.reduce((n, c) => n + c.problems.filter((p) => problemKey(c.id, p.name) in progress.solved).length, 0);
  const choose = (id: BatchId) => setParams(id === 'prev' ? {} : { sem: id }, { replace: true });

  return (
    <div className="page ps">
      <p className="ps-back">
        <Link to="/practice">← Practice questions</Link>
      </p>
      <h1 className="ps-h1">Problem sheet</h1>
      <p className="extra-box__label ps-label">
        <span>Classwork and homework problems from the batch&apos;s problem sheet: not from the class notes</span>
      </p>
      {registry.source && <p className="ps-source">Source: {registry.source}</p>}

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
          {problems.length} problems ({doneCount} done) in {classes.filter((c) => c.problems.length).length} of {classes.length} classes · {types.classwork} classwork · {types.homework} homework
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

/** Done ↔ not done; undoing asks first, because it changes the streak. */
function toggleDone(key: string, done: boolean): void {
  if (!done) markDone(key, 'self');
  else if (window.confirm('Undo? This removes it from your streak.')) markUndone(key);
}

function ClassRow({ item, progress }: { item: PracticeClass; progress: ProgressData }) {
  if (item.problems.length === 0)
    return (
      <li className="ps-class is-empty" aria-disabled="true" data-class={item.id}>
        <span className="ps-class__title">{item.title}</span>
        <span className="ps-class__count">no problems listed</span>
      </li>
    );
  const t = countTypes(item.problems);
  const doneHere = item.problems.filter((p) => problemKey(item.id, p.name) in progress.solved).length;
  return (
    <li className="ps-class" data-class={item.id}>
      <details>
        <summary>
          <span className="ps-class__arrow" aria-hidden="true">▸</span>
          <span className="ps-class__title">{item.title}</span>
          <span className="ps-class__count">
            {item.problems.length} problem{item.problems.length === 1 ? '' : 's'} · {t.classwork} CW · {t.homework} HW
            {doneHere > 0 && <span className="ps-class__done"> · {doneHere} done ✓</span>}
          </span>
        </summary>
        <ul className="practice__problems ps-problems">
          {item.problems.map((p, k) => (
            <ProblemRow key={`${k}-${p.name}`} problem={p} isDone={problemKey(item.id, p.name) in progress.solved} onToggle={() => toggleDone(problemKey(item.id, p.name), problemKey(item.id, p.name) in progress.solved)} />
          ))}
        </ul>
      </details>
    </li>
  );
}

function ProblemRow({ problem: p, isDone, onToggle }: { problem: RegistryProblem; isDone: boolean; onToggle: () => void }) {
  const site = platformOf(p);
  const siteName = site ? PLATFORM_NAME[site] : null;
  return (
    <li className={`practice__problem ps-problem${isDone ? ' is-done' : ''}`}>
      <button type="button" className="ps-done" aria-pressed={isDone} onClick={onToggle}>
        <span aria-hidden="true">{isDone ? '✓' : ''}</span>
        <span className="sr-only">Done: {p.name}</span>
      </button>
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
      </span>
    </li>
  );
}
