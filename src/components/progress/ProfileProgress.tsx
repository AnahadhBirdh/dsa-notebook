import { Link } from 'react-router';
import { loadRegistry } from '../../lib/registry';
import { combinedActivity, maxStreakOf, streakOf, useCalendars } from '../../progress/calendar';
import { badges, classProgress, recentSolves, sheetProblems, timeAgo, totals } from '../../progress/stats';
import { addDays, localDay, solvedByDifficulty, useProgress } from '../../progress/store';

export function ProfileStreak() {
  const progress = useProgress();
  const calendars = useCalendars();
  const now = new Date();
  const activity = combinedActivity(progress, calendars);
  const current = streakOf(activity, now);
  const best = maxStreakOf(activity);
  const today = localDay(now);
  const latest = activity.has(today) ? today : addDays(today, -1);

  return (
    <section className="account-sheet profile-streak">
      <h2 className="account-sheet__tab">streak() · call stack</h2>
      <div className="profile-streak__number">{current} <span>{current === 1 ? 'day' : 'days'} deep</span></div>
      <p className="profile-code-label">max depth {best}</p>
      {best > 0 ? (
        <ol className="profile-stack" aria-label="Newest active day first">
          {Array.from({ length: Math.min(Math.max(current, best), 7) }, (_, index) => (
            <li key={index} className={index < current ? 'profile-frame is-filled' : 'profile-frame'}>
              {index < current ? `day(${addDays(latest, -index)})` : 'empty frame'}
              {current > 0 && index === 0 && <span>top</span>}
            </li>
          ))}
        </ol>
      ) : <p>Solve a problem to push your first day onto the stack.</p>}
      {current > 7 && <p>{current - 7} earlier active days in this streak.</p>}
      <p className="profile-progress-source">Activity from this browser’s practice progress.</p>
    </section>
  );
}

export function ProfileProgress() {
  const progress = useProgress();
  const calendars = useCalendars();
  const result = loadRegistry();
  const now = new Date();
  if (!result.ok) return <p role="status">Could not load the problem sheet.</p>;
  const registry = result.registry;
  const problems = sheetProblems(registry);
  const solved = problems.filter(({ key }) => Object.hasOwn(progress.solved, key)).length;
  const total = totals(registry);
  const difficulty = solvedByDifficulty(progress, registry);
  const practiceNames = [progress.gfgUsername, progress.leetcodeUsername].filter(Boolean).join(' · ');
  const activity = combinedActivity(progress, calendars);
  const history = recentSolves(progress, registry, 5);
  const stickers = badges(progress, registry, now, activity);
  const cellsByClass = new Map<string, typeof problems>();
  for (const problem of problems) {
    const group = cellsByClass.get(problem.cls.id) ?? [];
    group.push(problem);
    cellsByClass.set(problem.cls.id, group);
  }
  const semesters = registry.batches.map((batch) => ({
    batch,
    stations: classProgress(progress, registry, batch.id).filter(({ total: count }) => count > 0),
  }));

  return (
    <>
      <section className="account-sheet">
        <h2 className="account-sheet__tab">problems[{total.all}] · memory map</h2>
        <div className="profile-memory-header">
          <div>
            <p className="profile-section-heading"><mark>{solved} of {total.all}</mark> slots filled</p>
            <p className="profile-progress-source">
              {practiceNames ? `This browser’s practice account: ${practiceNames}` : 'Practice progress saved in this browser.'}
              {' '}<Link to="/practice/progress">Manage progress and backup</Link>
            </p>
          </div>
          <dl className="profile-registers">
            {(['easy', 'medium', 'hard'] as const).map((level) => (
              <div key={level}>
                <dt>{level}</dt><dd><progress value={difficulty[level]} max={Math.max(1, total[level])} aria-label={`${level} problems solved`} /> {difficulty[level]}/{total[level]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="profile-memory">
          {[...cellsByClass.values()].map((group) => {
            const cls = group[0]?.cls;
            if (!cls) return null;
            const count = group.filter(({ key }) => Object.hasOwn(progress.solved, key)).length;
            return (
              <section key={cls.id} className="profile-memory-group">
                <h3>{cls.title} <span>{count}/{group.length}</span></h3>
                <div className="profile-cells" aria-hidden="true">
                  {group.map(({ key, problem }) => <span key={key} data-difficulty={Object.hasOwn(progress.solved, key) ? problem.difficulty : undefined} title={problem.name} />)}
                </div>
              </section>
            );
          })}
        </div>
      </section>
      <section className="account-sheet">
        <h2 className="account-sheet__tab">chapters · route map</h2>
        {semesters.map(({ batch, stations }) => (
          <div key={batch.id} className="profile-route">
            <h3>{batch.id === 'prev' ? 'Previous semester' : 'This semester'}</h3>
            <ul aria-label="Class practice progress">
              {stations.map(({ cls, done, total: count }) => (
                <li key={cls.id} className={done === count ? 'is-complete' : undefined}>
                  <span>{cls.title}</span><span>{done}/{count}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <div className="profile-spread">
        <section className="account-sheet">
          <h2 className="account-sheet__tab">git log --solves</h2>
          {history.length ? <ul className="profile-history">
            {history.map((entry) => (
              <li key={entry.key}><strong>{entry.name}</strong><time dateTime={entry.doneAt}>{timeAgo(entry.doneAt, now)}</time></li>
            ))}
          </ul> : <p>Your recent solves will appear here.</p>}
        </section>
        <section className="account-sheet">
          <h2 className="account-sheet__tab">stickers · {stickers.filter((sticker) => sticker.earned).length}/{stickers.length}</h2>
          <ul className="profile-stickers">
            {stickers.map((sticker) => (
              <li key={sticker.id} className={sticker.earned ? 'is-earned' : undefined} title={sticker.need}>
                {sticker.title}<span>{sticker.earned ? 'Earned' : 'Locked'}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
