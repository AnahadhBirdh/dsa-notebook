// The drawing pieces of the account pages (DESIGN-SPEC.md section 1): progress drawn as the data
// structures students learn: a call stack (streak), a memory map (problems), a route map (chapters),
// a git log (recent solves), stickers (badges), a max-heap (top 15) and a git diff (compare).
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CHAPTERS, type Chapter } from '../../account/chapters';
import { firstName, initials, shortHash, type Difficulty, type Ranked, type Sheet } from '../../account/board';
import { addDays, localDay } from '../../progress/store';
import { MONTHS, timeAgo, type Badge } from '../../progress/stats';
import { useAvatarUrl } from '../../account/avatar';

// ---------------------------------------------------------------- the card ("sheet") with its tab

export function Sheet({ tab, children, className = '', id, labelledBy }: { tab: string; children: ReactNode; className?: string; id?: string; labelledBy?: string }) {
  return (
    <section className={`acct-sheet ${className}`} id={id} aria-label={labelledBy ? undefined : tab} aria-labelledby={labelledBy}>
      <span className="acct-tab" aria-hidden={labelledBy ? undefined : true}>{tab}</span>
      {children}
    </section>
  );
}

/** Your photo (a path in storage, see src/account/avatar.ts) or, without one, your initials. */
export function Avatar({ name, photo = null, tilt = -3, tone = 'hl', size = 'lg' }: { name: string; photo?: string | null; tilt?: number; tone?: 'hl' | 'tint'; size?: 'lg' | 'sm' }) {
  const url = useAvatarUrl(photo);
  return (
    <span className={`acct-avatar acct-avatar--${size} acct-avatar--${tone}${url ? ' has-photo' : ''}`} style={{ '--tilt': `${tilt}deg` } as CSSProperties} aria-hidden="true">
      {url ? <img src={url} alt="" /> : initials(name)}
    </span>
  );
}

/** A heap node's face: the classmate's photo, or their initials. */
function NodeFace({ name, photo }: { name: string; photo?: string | null }) {
  const url = useAvatarUrl(photo);
  return url ? <img className="acct-node__photo" src={url} alt="" aria-hidden="true" /> : <span aria-hidden="true">{initials(name)}</span>;
}

// ---------------------------------------------------------------- streak() · call stack

const dayLabel = (day: string) => {
  const [, m, d] = day.split('-').map(Number) as [number, number, number];
  return `${MONTHS[m - 1]} ${d}`;
};

/** One frame per day in a row (newest on top), ghost frames up to the best streak. */
export function CallStack({ streak, best, activity, now, who = 'you' }: { streak: number; best: number; activity: Map<string, number>; now: Date; who?: 'you' | string }) {
  const today = localDay(now);
  const top = activity.has(today) ? today : addDays(today, -1);
  const SHOWN = 7;
  const frames = Array.from({ length: Math.min(streak, SHOWN) }, (_, i) => addDays(top, -i)).reverse();
  const ghosts = Math.max(frames.length ? 0 : 1, Math.min(best, SHOWN + 2) - frames.length);
  const next = activity.has(today) ? addDays(today, 1) : today;
  return (
    <div className="acct-stack">
      <p className="acct-stack__head">
        <span><b className="acct-big">{streak}</b> {streak === 1 ? 'day' : 'days'} deep</span>
        <span className="acct-mono acct-faint">max depth {best}</span>
      </p>
      <ol className="acct-stack__frames" aria-label={`Streak: ${streak} days in a row, best ${best}`}>
        {frames.map((day, i) => (
          <li key={day} className={i === frames.length - 1 ? 'is-top' : undefined}>
            <span>day({dayLabel(day)})</span>
            <span>{i === frames.length - 1 ? '← top' : `solved ${activity.get(day) ?? 0}`}</span>
          </li>
        ))}
        {streak > SHOWN && <li className="is-more">… {streak - SHOWN} older frames</li>}
        {Array.from({ length: ghosts }, (_, i) => (
          <li key={`g${i}`} className="is-ghost" aria-hidden="true">{frames.length === 0 && best === 0 ? 'empty stack' : i === ghosts - 1 ? 'max depth' : ''}</li>
        ))}
      </ol>
      <p className="acct-note">
        {who === 'you'
          ? <>Solve one problem {next === today ? 'today' : 'tomorrow'} to push <code>day({dayLabel(next)})</code>. Miss a day and the stack unwinds.</>
          : <>{who}&apos;s longest run was {best} {best === 1 ? 'day' : 'days'}.</>}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- problems[505] · memory map

export function DifficultyRegisters({ counts, totals }: { counts: Record<Difficulty, number>; totals: Record<Difficulty, number> }) {
  return (
    <dl className="acct-registers">
      {(['easy', 'medium', 'hard'] as const).map((d) => (
        <div key={d} className={`is-${d}`}>
          <dt>{d}</dt>
          <dd>
            <span className="acct-register" aria-hidden="true"><span style={{ width: `${totals[d] ? (100 * counts[d]) / totals[d] : 0}%` }} /></span>
            <span className="acct-mono">{counts[d]}/{totals[d]}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MemoryMap({ sheet, solved }: { sheet: Sheet; solved: ReadonlySet<string> }) {
  return (
    <div className="acct-memory">
      {sheet.chapters.map(({ chapter, keys }) => {
        const done = keys.filter((k) => solved.has(k)).length;
        return (
          <div key={chapter.id} className="acct-memory__group">
            <p className="acct-mono acct-memory__label">{chapter.name} <b>{done}/{keys.length}</b></p>
            <div className="acct-memory__cells" role="img" aria-label={`${chapter.name}: ${done} of ${keys.length} solved`}>
              {keys.map((k) => {
                const e = sheet.byKey.get(k);
                return <span key={k} className={solved.has(k) && e ? `is-${e.difficulty}` : undefined} title={e ? `${e.name} · ${e.difficulty}${solved.has(k) ? ' · solved' : ''}` : undefined} />;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- chapters · route map

export function RouteMap({ sheet, solved, finished, here }: { sheet: Sheet; solved: ReadonlySet<string>; finished: ReadonlySet<string>; here: string | null }) {
  const size = new Map(sheet.chapters.map((g) => [g.chapter.id, g.keys]));
  const pct = (c: Chapter) => {
    const keys = size.get(c.id) ?? [];
    return keys.length ? Math.round((100 * keys.filter((k) => solved.has(k)).length) / keys.length) : 0;
  };
  const complete = CHAPTERS.filter((c) => (size.get(c.id)?.length ?? 0) > 0 && pct(c) === 100).length;
  const line = (id: 'prev' | 'curr', title: string) => {
    const stations = CHAPTERS.filter((c) => c.line === id);
    return (
      <div className={`acct-line acct-line--${id}`}>
        <p className="acct-mono acct-line__name">{title}</p>
        <div className="acct-line__scroll" tabIndex={0} role="group" aria-label={title}>
          <ol className="acct-line__track" style={{ '--n': stations.length } as CSSProperties}>
            {stations.map((c, i) => {
              const p = pct(c);
              return (
                <li key={c.id} className={`${i % 2 ? 'is-below' : 'is-above'}${finished.has(c.id) ? ' is-ringed' : ''}${p === 100 ? ' is-full' : ''}`}>
                  <span className="acct-station__label"><b>{c.name}</b><span className="acct-mono">{p}%</span></span>
                  <span className="acct-station" style={{ '--p': `${p}%` } as CSSProperties}
                    aria-label={`${c.name}: ${p}% of its problems solved${finished.has(c.id) ? ', lesson finished' : ''}${here === c.id ? ', you are here' : ''}`} role="img" />
                  {here === c.id && <span className="acct-here">you are here</span>}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  };
  return (
    <>
      <p className="acct-row-between acct-note">
        <span>Each station fills as its problems are solved. A ringed station has a finished lesson.</span>
        <span className="acct-mono">{complete} of {CHAPTERS.length} stations complete</span>
      </p>
      {line('prev', 'PREV SEM LINE · Classes 0–65')}
      {line('curr', 'THIS SEM LINE · Stacks → Backtracking')}
    </>
  );
}

// ---------------------------------------------------------------- git log --solves

export interface LogEntry { key: string; name: string; meta: string; difficulty: Difficulty | 'lesson'; when: string }

function Dots({ activity, now }: { activity: Map<string, number>; now: Date }) {
  const today = localDay(now);
  const lastSunday = addDays(today, -now.getDay());
  const start = addDays(lastSunday, -25 * 7);
  const cells: { day: string; n: number; future: boolean }[] = [];
  for (let w = 0; w < 26; w++) for (let d = 0; d < 7; d++) {
    const day = addDays(start, w * 7 + d);
    cells.push({ day, n: activity.get(day) ?? 0, future: day > today });
  }
  const shade = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4);
  return (
    <div className="acct-dots" role="img" aria-label="Solves in the last 26 weeks, one dot per day">
      {cells.map((c) => <span key={c.day} className={c.future ? 'is-future' : `s${shade(c.n)}`} />)}
    </div>
  );
}

function dayAgo(day: string, now: Date): string {
  const today = localDay(now);
  if (day >= today) return 'today';
  if (day === addDays(today, -1)) return 'yesterday';
  for (let n = 2; n < 30; n++) if (day === addDays(today, -n)) return `${n} days ago`;
  return dayLabel(day);
}

/** `dayOnly`: only the day of each solve is known (classmates), so say "today", not "2 h ago". */
export function GitLog({ entries, activity, now, empty, dayOnly = false }: { entries: LogEntry[]; activity: Map<string, number>; now: Date; empty: string; dayOnly?: boolean }) {
  const yearStart = `${localDay(now).slice(0, 4)}-01-01`;
  const commits = [...activity].filter(([d]) => d >= yearStart).reduce((n, [, c]) => n + c, 0);
  return (
    <>
      <div className="acct-row-between acct-log__head">
        <h2 className="acct-h2">{commits} {commits === 1 ? 'commit' : 'commits'} this year</h2>
        <Dots activity={activity} now={now} />
      </div>
      {entries.length ? (
        <ol className="acct-log">
          {entries.map((e) => (
            <li key={e.key} className={`is-${e.difficulty}`}>
              <span className="acct-log__hash acct-mono">{shortHash(e.key)}</span>
              <b className="acct-log__name">{e.name}</b>
              <span className="acct-mono acct-faint acct-log__meta">{e.meta}</span>
              <span className="acct-mono acct-faint acct-log__when">{dayOnly ? dayAgo(e.when.slice(0, 10), now) : timeAgo(e.when, now)}</span>
            </li>
          ))}
        </ol>
      ) : <p className="acct-note">{empty}</p>}
    </>
  );
}

// ---------------------------------------------------------------- stickers

const STICKER: Record<string, [string, string]> = {
  first: ['1', 'first solve'],
  'streak-3': ['3d', 'streak'], 'streak-7': ['7d', 'streak'], 'streak-30': ['30d', 'streak'], 'streak-100': ['100d', 'streak'],
  'solved-10': ['10', 'solved'], 'solved-50': ['50', 'solved'], 'solved-100': ['100', 'solved'], 'solved-250': ['250', 'solved'],
  'class-complete': ['✓', 'class done'],
};
const TILTS = [-6, 4, -2, 5, -4, 3, -5, 2, 6, -3, 1];

export function Stickers({ badges }: { badges: Badge[] }) {
  return (
    <ul className="acct-stickers">
      {badges.map((b, i) => {
        const [big, small] = STICKER[b.id] ?? [b.title, ''];
        return (
          <li key={b.id} className={b.earned ? 'is-earned' : 'is-locked'} style={{ '--tilt': `${TILTS[i % TILTS.length]}deg` } as CSSProperties}
            title={b.earned ? b.title : `Locked: ${b.need}`}>
            <b>{big}</b><span>{small}</span>
            <span className="sr-only">{b.earned ? `${b.title}, earned` : `${b.title}, locked: ${b.need}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- heap[0..14] · top 15

export function Heap({ top, unit, linkOf }: { top: Ranked[]; unit: string; linkOf: (r: Ranked) => string | null }) {
  const W = 800;
  const point = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    return { x: ((i + 1 - 2 ** level + 0.5) * W) / 2 ** level, y: 52 + level * 104, level };
  };
  const H = point(Math.max(0, top.length - 1)).y + 72;
  const D = [72, 58, 48, 42];
  const scroller = useRef<HTMLDivElement>(null);
  // on a phone the tree is wider than the screen: start with the root in view
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [top.length]);
  return (
    <div className="acct-heap" ref={scroller} tabIndex={0} role="group" aria-label="Top 15 as a max-heap, rank 1 at the root">
      <div className="acct-heap__inner" style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="acct-heap__edges">
        {top.slice(1).map((_, k) => {
          const a = point(Math.floor(k / 2));
          const b = point(k + 1);
          return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      {top.map((r, i) => {
        const { x, y, level } = point(i);
        const link = linkOf(r);
        const node = (
          <>
            <span className="acct-node__circle" style={{ width: D[level] ?? 42, height: D[level] ?? 42 }}>
              <span className="acct-node__tag acct-mono"><span className="sr-only">rank </span>#{r.position}</span>
              <NodeFace name={r.person.name} photo={r.person.avatar} />
            </span>
            <span className="acct-node__name"><span aria-hidden="true">{firstName(r.person.name)}</span><span className="sr-only">{r.person.name}</span>{r.person.isYou ? ' (you)' : ''}</span>
            <span className="acct-node__score acct-mono">{r.score} {unit}</span>
          </>
        );
        const cls = `acct-node acct-node--l${Math.min(level, 3)}${i === 0 ? ' is-root' : ''}${r.person.isYou ? ' is-you' : ''}`;
        const style = { left: `${(100 * x) / W}%`, top: `${(100 * y) / H}%` } as CSSProperties;
        const label = `${r.person.name}, rank ${r.position}, ${r.score} ${unit}`;
        return link
          ? <Link key={r.person.key} to={link} className={cls} style={style}>{node}</Link>
          : <span key={r.person.key} className={cls} style={style} aria-label={label} role="img">{node}</span>;
      })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- git diff you..them

export interface DiffRow { key: string; mine: number; theirs: number }

export function Diff({ rows, them }: { rows: DiffRow[]; them: string }) {
  const gaps = rows.map((r) => ({ ...r, gap: r.theirs - r.mine }));
  const biggest = [...gaps].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  const closest = [...gaps].sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0];
  return (
    <>
      <pre className="acct-diff" aria-label={`Your numbers compared with ${them}`}>
        <span className="acct-diff__ctx">  student {'{'}</span>
        {rows.flatMap((r) => r.mine === r.theirs
          ? [<span key={r.key} className="acct-diff__ctx">    {r.key}: {r.mine}</span>]
          : [<span key={`${r.key}-`} className="acct-diff__del">-   {r.key}: {r.mine}</span>, <span key={`${r.key}+`} className="acct-diff__add">+   {r.key}: {r.theirs}</span>])}
        <span className="acct-diff__ctx">  {'}'}</span>
      </pre>
      {biggest && closest && (
        <p className="acct-note">
          {biggest.gap === 0 ? 'You two are level on everything.' : <>Biggest gap: <b>{biggest.key} ({biggest.gap > 0 ? '+' : ''}{biggest.gap})</b>. Closest: {closest.key}.</>}
        </p>
      )}
    </>
  );
}
