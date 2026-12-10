// #/practice/progress: My Progress (PROMPTS-PART33.md, Phases 121–122), a profile for the problem
// sheet. Left: you, streaks, export / import, the GFG / LeetCode usernames. Right: solved ring and
// difficulty tiles, the year heatmap, badges (computed, never stored), Recent | By class.
// Opening it syncs GFG and LeetCode (at most once every 10 minutes). Everything lives only in this
// browser; not from the class notes.
import { useEffect, useId, useRef, useState, type ChangeEvent, type CSSProperties, type RefObject } from 'react';
import { Link } from 'react-router';
import { CloudProgress } from '../components/progress/CloudProgress';
import { ProgressSettings } from '../components/progress/ProgressSettings';
import { loadRegistry } from '../lib/registry';
import { badges, cellLabel, countBreakdown, logUniqueTotal, undetectedLeetCode, classProgress, heatmap, recentSolves, sheetProblems, thisWeek, timeAgo, totals, type HeatCell } from '../progress/stats';
import { combinedActivity, maxStreakOf, streakOf, useCalendars } from '../progress/calendar';
import { exportJSON, importJSON, localDay, markDone, solvedByDifficulty, updateProgress, useProgress, type ProgressData } from '../progress/store';
import { runSync } from '../progress/sync';
import type { BatchId, PracticeRegistry } from '../types/registry';

export default function MyProgressPage() {
  const result = loadRegistry();
  const progress = useProgress();
  const calendars = useCalendars();
  useEffect(() => {
    void runSync();
  }, []);
  useEffect(() => {
    if (result.ok) logUniqueTotal(result.registry);
  }, [result]);

  if (!result.ok)
    return (
      <div className="page pp">
        <h1 className="ps-h1">My Progress</h1>
        <p className="ps-error" role="alert">
          The problem sheet file failed its check, so progress can&apos;t be shown. See the Problem sheet page for the errors.
        </p>
      </div>
    );
  const registry = result.registry;
  const now = new Date();
  const keys = new Set(sheetProblems(registry).map((x) => x.key));
  const solved = Object.keys(progress.solved).filter((k) => keys.has(k)).length;
  // the heatmap, streaks and active days: GFG + LeetCode calendars + ticks here (Phase 125)
  const activity = combinedActivity(progress, calendars);

  return (
    <div className="page pp">
      <p className="ps-back">
        <Link to="/practice/problems">← Problem sheet</Link>
      </p>
      <h1 className="ps-h1">My Progress</h1>
      <p className="ps-source">This counts problems from the 25B problem sheet only, so it can differ from other sites&apos; totals.</p>
      <p className="ps-source">Your problem-sheet progress. It is saved in this browser as you work.</p>
      <div className="pp-grid">
        <div className="pp-col">
          <YouCard progress={progress} solved={solved} total={keys.size} now={now} activity={activity} />
          <ProgressSettings />
          <CloudProgress registry={registry} />
        </div>
        <div className="pp-col">
          {solved === 0 && activity.size === 0 ? (
            <section className="pp-card pp-empty">
              <h2 className="pp-card__title">Nothing solved yet</h2>
              <p className="pp-note">Solve a problem from the sheet, or add your GeeksforGeeks / LeetCode username to bring in what you have already solved.</p>
              <Link className="pp-btn is-primary" to="/practice/problems">
                Go to Problem sheet
              </Link>
            </section>
          ) : (
            <SolvedCard progress={progress} registry={registry} solved={solved} />
          )}
          <HowCounted progress={progress} registry={registry} leetcodeTotal={calendars.leetcode && progress.leetcodeUsername && calendars.leetcode.user.toLowerCase() === progress.leetcodeUsername.toLowerCase() ? calendars.leetcode.totalSolved : undefined} />
          {(solved > 0 || activity.size > 0) && (
            <>
              <Heatmap activity={activity} now={now} />
              <Badges progress={progress} registry={registry} now={now} activity={activity} />
              <Lists progress={progress} registry={registry} now={now} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- left column

function YouCard({ progress, solved, total, now, activity }: { progress: ProgressData; solved: number; total: number; now: Date; activity: Map<string, number> }) {
  const id = useId();
  const [name, setName] = useState(progress.displayName ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const saveName = () => {
    const v = name.trim().slice(0, 40);
    updateProgress((d) => {
      const next = { ...d };
      if (v) next.displayName = v;
      else delete next.displayName;
      return next;
    });
  };

  const download = () => {
    const blob = new Blob([exportJSON(progress)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dsa-progress-${localDay(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Progress exported.');
  };

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const ok = importJSON(await f.text());
    setStatus(ok ? 'Progress imported (merged with what was here).' : "That file isn't a progress export.");
  };

  const stats: [string, string][] = [
    ['Current streak', `${streakOf(activity, now)} 🔥`],
    ['Max streak', String(maxStreakOf(activity))],
    ['Active days', String(activity.size)],
    ['Problems this week', String(thisWeek(progress, now))],
  ];

  return (
    <section className="pp-card pp-you" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="sr-only">
        You
      </h2>
      <label className="pp-field">
        <span>Display name (optional)</span>
        <input value={name} maxLength={40} placeholder="Your name" onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && saveName()} />
      </label>
      <p className="pp-solved-line">
        Solved{' '}
        <strong>
          {solved} / {total}
        </strong>
      </p>
      <dl className="pp-stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="pp-actions">
        <button type="button" className="pp-btn" onClick={download}>
          Export progress
        </button>
        <button type="button" className="pp-btn" onClick={() => file.current?.click()}>
          Import progress
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void upload(e)} data-testid="import-file" />
      </div>
      <p className="pp-note">Progress is saved in this browser. Export it to move devices.</p>
      <p className="pp-status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------- right column

function SolvedCard({ progress, registry, solved }: { progress: ProgressData; registry: PracticeRegistry; solved: number }) {
  const t = totals(registry);
  const by = solvedByDifficulty(progress, registry);
  const pct = t.all ? solved / t.all : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  const tiles: [string, string, number, number][] = [
    ['easy', 'Easy', by.easy, t.easy],
    ['medium', 'Med.', by.medium, t.medium],
    ['hard', 'Hard', by.hard, t.hard],
  ];
  return (
    <section className="pp-card pp-solved" aria-label="Solved">
      <svg className="pp-ring" viewBox="0 0 128 128" role="img" aria-label={`${solved} of ${t.all} solved (${Math.round(pct * 100)}%)`}>
        <circle className="pp-ring__track" cx="64" cy="64" r={r} />
        <circle className="pp-ring__fill" cx="64" cy="64" r={r} strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 64 64)" />
        <text x="64" y="62" textAnchor="middle" className="pp-ring__num">
          {solved}
        </text>
        <text x="64" y="82" textAnchor="middle" className="pp-ring__label">
          solved
        </text>
      </svg>
      <div className="pp-tiles">
        {tiles.map(([k, label, a, b]) => (
          <div key={k} className={`pp-tile is-${k}`}>
            <span className="pp-tile__label">{label}</span>
            <span className="pp-tile__num">
              {a}/{b}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- how the count is made (Phase 129)

function HowCounted({ progress, registry, leetcodeTotal }: { progress: ProgressData; registry: PracticeRegistry; leetcodeTotal: number | undefined }) {
  const b = countBreakdown(progress, registry);
  const dialog = useRef<HTMLDialogElement>(null);
  const ticked = (n: number) => (n > 0 ? ` (+${n} ticked by you)` : '');
  return (
    <section className="pp-card pp-how" aria-labelledby="pp-how-h">
      <h2 id="pp-how-h" className="pp-card__title">
        How your count is made
      </h2>
      <ul className="pp-how__list">
        <li data-site="gfg">
          <strong>GeeksforGeeks:</strong>{' '}
          {progress.gfgUsername ? (
            <>
              detected {b.gfg.detected} of {b.gfg.total} sheet problems ✓ (full history){ticked(b.gfg.ticked)}
            </>
          ) : (
            <>add your GeeksforGeeks username below to detect your {b.gfg.total} sheet problems (full history)</>
          )}
        </li>
        <li data-site="leetcode">
          <strong>LeetCode:</strong>{' '}
          {progress.leetcodeUsername ? (
            <>
              detected {b.leetcode.detected} of {b.leetcode.total} sheet problems{ticked(b.leetcode.ticked)}
            </>
          ) : (
            <>add your LeetCode username below to detect your {b.leetcode.total} sheet problems</>
          )}
          <span className="pp-how__warn">⚠ LeetCode only shares your last 20 accepted submissions, so older solves can&apos;t be seen.</span>
          <button type="button" className="pp-linkbtn" onClick={() => dialog.current?.showModal()}>
            Tick older LeetCode solves
          </button>
          {leetcodeTotal !== undefined && <span className="pp-how__total">Your LeetCode profile says {leetcodeTotal} solved in total (all problems, not just this sheet).</span>}
        </li>
        <li data-site="other">
          <strong>InterviewBit / HackerRank:</strong> {b.other.ticked} of {b.other.total} — tick them yourself.
        </li>
      </ul>
      <LeetCodeCatchUp dialog={dialog} progress={progress} registry={registry} />
    </section>
  );
}

/**
 * The one-time catch-up for LeetCode solves older than the last 20 accepted: the sheet's LeetCode
 * problems not solved yet, by class, with a search box; the selected ones are marked solved (self).
 */
function LeetCodeCatchUp({ dialog, progress, registry }: { dialog: RefObject<HTMLDialogElement>; progress: ProgressData; registry: PracticeRegistry }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const groups = undetectedLeetCode(progress, registry);
  const q = query.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, problems: g.problems.filter((p) => !q || p.problem.name.toLowerCase().includes(q)) })).filter((g) => g.problems.length > 0);
  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const close = () => {
    dialog.current?.close();
    setPicked(new Set());
    setQuery('');
  };
  const save = () => {
    const now = new Date();
    for (const key of picked) markDone(key, 'self', now);
    close();
  };
  return (
    <dialog ref={dialog} className="pp-dialog" aria-labelledby="pp-catchup-h" onClose={() => setPicked(new Set())}>
      <h2 id="pp-catchup-h" className="pp-card__title">
        Tick older LeetCode solves
      </h2>
      <p className="pp-note">Only the sheet&apos;s LeetCode problems not found yet. Tick the ones you got Accepted before; from now on LeetCode is detected for you.</p>
      <input className="pp-dialog__search" type="search" placeholder="Search problems" aria-label="Search LeetCode problems" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="pp-dialog__list">
        {shown.length === 0 && <p className="pp-note">{groups.length === 0 ? 'Every LeetCode problem on the sheet is already solved.' : 'No problem matches that search.'}</p>}
        {shown.map((g) => (
          <fieldset key={g.cls.id} className="pp-dialog__group">
            <legend>{g.cls.title}</legend>
            {g.problems.map(({ key, problem }) => (
              <label key={key} className="pp-dialog__item">
                <input type="checkbox" checked={picked.has(key)} onChange={() => toggle(key)} />
                <span>{problem.name}</span>
                <span className={`practice__chip is-${problem.difficulty}`}>{problem.difficulty}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="pp-actions">
        <button type="button" className="pp-btn is-primary" disabled={picked.size === 0} onClick={save}>
          Mark selected as solved{picked.size > 0 ? ` (${picked.size})` : ''}
        </button>
        <button type="button" className="pp-btn" onClick={close}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}

function Heatmap({ activity, now }: { activity: Map<string, number>; now: Date }) {
  const { weeks, total, months } = heatmap(activity, now);
  const [picked, setPicked] = useState<HeatCell | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // on a phone the grid scrolls sideways: start at the right, with today in view
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  return (
    <section className="pp-card pp-heat">
      <h2 className="pp-card__title pp-heat__title">
        {total} submission{total === 1 ? '' : 's'} in the past year
        <span className="pp-info">
          <button type="button" className="pp-info__btn" aria-label="What is counted" aria-describedby="pp-heat-info">
            i
          </button>
          <span id="pp-heat-info" role="tooltip" className="pp-info__tip">
            Activity from GeeksforGeeks + LeetCode + problems you ticked here.
          </span>
        </span>
      </h2>
      <div className="pp-heat__scroll" ref={scroller}>
        <div className="pp-heat__inner" style={{ '--weeks': weeks.length } as CSSProperties}>
          {/* 7 rows (Sun..Sat), filled column by column: one column per week */}
          <div className="pp-heat__grid" role="img" aria-label={`Activity heatmap: ${total} submissions in the past year`} onMouseLeave={() => setPicked(null)}>
            {weeks.flat().map((cell) =>
              cell.outside ? (
                <span key={cell.day} className="pp-heat__cell is-outside" />
              ) : (
                <span
                  key={cell.day}
                  className={`pp-heat__cell s${cell.shade}${cell.today ? ' is-today' : ''}`}
                  title={cellLabel(cell)}
                  data-day={cell.day}
                  data-count={cell.count}
                  onMouseEnter={() => setPicked(cell)}
                  onClick={() => setPicked(cell)}
                />
              ),
            )}
          </div>
          <div className="pp-heat__months" aria-hidden="true">
            {months.map((m) => (
              <span key={`${m.week}-${m.label}`} data-week={m.week} style={{ gridColumn: m.week + 1 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="pp-heat__legend" aria-hidden="true">
            Less {[0, 1, 2, 3, 4].map((s) => <span key={s} className={`pp-heat__swatch s${s}`} />)} More
          </div>
        </div>
      </div>
      <p className="pp-heat__readout" aria-live="polite">
        {picked ? cellLabel(picked) : ''}
      </p>
    </section>
  );
}

function Badges({ progress, registry, now, activity }: { progress: ProgressData; registry: PracticeRegistry; now: Date; activity: Map<string, number> }) {
  const list = badges(progress, registry, now, activity);
  return (
    <section className="pp-card" aria-labelledby="pp-badges-h">
      <h2 id="pp-badges-h" className="pp-card__title">
        Badges <span className="pp-badges__count">{list.filter((b) => b.earned).length} of {list.length}</span>
      </h2>
      <ul className="pp-badges">
        {list.map((b) => (
          <li key={b.id} className={`pp-badge${b.earned ? ' is-earned' : ''}`} data-badge={b.id}>
            <span className="pp-badge__icon" aria-hidden="true">
              {b.earned ? '🏅' : '🔒'}
            </span>
            <span className="pp-badge__title">
              {b.title}
              {b.count !== undefined && b.count > 0 ? ` ×${b.count}` : ''}
            </span>
            <span className="pp-badge__need">{b.earned ? 'Earned' : b.need}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Lists({ progress, registry, now }: { progress: ProgressData; registry: PracticeRegistry; now: Date }) {
  const [tab, setTab] = useState<'recent' | 'class'>('recent');
  const [batch, setBatch] = useState<BatchId>('prev');
  const id = useId();
  const recent = recentSolves(progress, registry);
  return (
    <section className="pp-card pp-lists">
      <div className="ps-tabs pp-tabs" role="tablist" aria-label="Solved problems">
        {(
          [
            ['recent', 'Recent'],
            ['class', 'By class'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" id={`${id}-${k}`} aria-selected={tab === k} aria-controls={`${id}-panel`} className={`ps-tab${tab === k ? ' is-on' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}>
        {tab === 'recent' ? (
          <ol className="pp-recent">
            {recent.map((r) => (
              <li key={r.key}>
                <span className="pp-recent__name">{r.name}</span>
                <span className="pp-recent__meta">
                  {r.classTitle}
                  {r.site ? ` · ${r.site}` : ''} · {timeAgo(r.doneAt, now)}
                </span>
                {r.how === 'leetcode' && <span className="pp-verified">✓ LeetCode-verified</span>}
              </li>
            ))}
          </ol>
        ) : (
          <>
            <div className="pp-batch" role="radiogroup" aria-label="Semester">
              {registry.batches.map((b) => (
                <button key={b.id} type="button" role="radio" aria-checked={batch === b.id} className={`pp-btn${batch === b.id ? ' is-on' : ''}`} onClick={() => setBatch(b.id)}>
                  {b.label}
                </button>
              ))}
            </div>
            <ol className="pp-byclass">
              {classProgress(progress, registry, batch).map(({ cls, done, total }) => (
                <li key={cls.id} className={total === 0 ? 'is-empty' : undefined} data-class={cls.id}>
                  <span className="pp-byclass__title">{cls.title}</span>
                  <span className="pp-byclass__count">{total === 0 ? 'no problems' : `${done}/${total}`}</span>
                  <span className="ps-class__bar" aria-hidden="true">
                    <span style={{ width: total ? `${(done / total) * 100}%` : '0%' }} />
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
