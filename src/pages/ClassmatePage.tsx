// #/u/:key: a classmate's profile, read-only (DESIGN-SPEC.md 3.3). Same layout as My profile, with
// a git diff (you..them) in place of the streak. Only classmates in your batch who set public: true
// and share a score can be opened; usernames, email and notes are never shown.
import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { accountClient } from '../account/client';
import { asProgress, firstName, rankBoard, type Ranked } from '../account/board';
import { hereOf, logEntries, useMine } from '../account/mine';
import { useBoard, useCourse, useNow, useSession } from '../account/useAccount';
import { LoginCard } from '../components/account/LoginCard';
import { Avatar, CallStack, Diff, DifficultyRegisters, GitLog, MemoryMap, RouteMap, Sheet, Stickers } from '../components/account/parts';
import { loadRegistry } from '../lib/registry';
import { badges } from '../progress/stats';
import '../styles/account.css';

export default function ClassmatePage() {
  const { key = '' } = useParams();
  const session = useSession();
  const state = useBoard();
  const course = useCourse();
  const now = useNow();
  const board = state.status === 'ready' ? state.board : null;
  const ranked = useMemo(() => (board && course.sheet ? rankBoard(board, course.sheet, course.lessonSteps, now) : []), [board, course, now]);
  const them = ranked.find((r) => r.person.key === key && r.person.problems);

  return (
    <div className="acct-bg">
      <div className="acct">
        {!accountClient ? <p className="acct-note">Accounts aren&apos;t switched on yet.</p>
          : session === undefined ? <p className="acct-note" role="status">Checking your account…</p>
            : !session ? <div className="acct-states"><LoginCard title="Sign in to see classmates" /></div>
              : state.status === 'error' ? <p className="acct-status is-bad" role="alert">Could not load your batch. Refresh to retry.</p>
                : !board ? <p className="acct-note" role="status">Loading…</p>
                  : !them ? <Private />
                    : <Classmate them={them} ranked={ranked} now={now} />}
      </div>
    </div>
  );
}

function Private() {
  return (
    <div className="acct-states">
      <Sheet tab="403  ·  private">
        <p className="acct-private-brace" aria-hidden="true">{'{ … }'}</p>
        <h1 className="acct-h2">This profile is private</h1>
        <p className="acct-note">They&apos;ve set <code>public: false</code>, aren&apos;t sharing a score, or aren&apos;t in your batch, so their progress stays with them.</p>
        <p className="acct-note"><Link to="/leaderboard" className="acct-mono">← back to the heap</Link></p>
      </Sheet>
    </div>
  );
}

function Classmate({ them, ranked, now }: { them: Ranked; ranked: Ranked[]; now: Date }) {
  const course = useCourse();
  const mine = useMine(now);
  const sheet = course.sheet;
  const registry = loadRegistry();
  if (!sheet || !registry.ok || !them.person.problems) return null;
  const problems = them.person.problems.filter((p) => sheet.byKey.has(p.id));
  const data = asProgress(problems);
  const solved = new Set(problems.map((p) => p.id));
  const activity = new Map<string, number>();
  for (const p of problems) if (p.day) activity.set(p.day, (activity.get(p.day) ?? 0) + 1);
  const ringed = new Set([...course.lessonSteps].filter(([id, n]) => n > 0 && (them.person.lessons[id] ?? 0) >= n).flatMap(([id]) => course.lessonChapters.get(id)?.id ?? []));
  const name = them.person.name;
  const first = firstName(name);
  const handle = first.toLowerCase().replace(/[^a-z0-9]/g, '') || 'classmate';
  const me = ranked.find((r) => r.person.isYou);
  const mineStats = me ? { points: me.stats.points, medium: me.stats.medium, hard: me.stats.hard, lessons: me.stats.lessonsDone }
    : mine ? { points: mine.points, medium: mine.counts.medium, hard: mine.counts.hard, lessons: mine.lessonsDone.length } : null;
  const s = them.stats;
  const earned = badges(data, registry.registry, now);
  const top = ranked[0]?.person.key === them.person.key;

  return (
    <>
      <div className="acct-row" style={{ marginTop: 0 }}>
        <div className="acct-main">
          <Sheet tab={`${handle}.ts  ·  read-only`}>
            <div className="acct-id">
              <div className="acct-id__left">
                <Avatar name={name} photo={them.person.avatar} tilt={3} tone="tint" />
                <Link to="/leaderboard" className="acct-mono">← heap</Link>
              </div>
              <div className="acct-code" aria-label={`${name}'s profile`}>
                <div className="is-flush"><span className="kw">const</span> classmate: <span className="kw">Readonly</span>&lt;Student&gt; = {'{'}</div>
                <div><span className="k">name</span>: <span className="name">&quot;{name}&quot;</span>,</div>
                <div><span className="k">rank</span>: <b className="acct-hl">{them.position}</b>, <span className="c">{top ? '// root of the heap' : `// of ${ranked.length} sharing`}</span></div>
                <div><span className="k">points</span>: <b className="acct-hl">{s.points}</b>,</div>
                <div><span className="k">solved</span>: <span className="n">{s.solved}</span>, <span className="c">{`// of ${sheet.totals.all}`}</span></div>
                <div><span className="c">{'// usernames, email and notes are private'}</span></div>
                <div className="is-flush">{'};'}</div>
              </div>
            </div>
          </Sheet>
        </div>
        <div className="acct-side">
          {them.person.isYou ? (
            <Sheet tab="streak()  ·  call stack"><CallStack streak={s.streak} best={s.best} activity={activity} now={now} who={first} /></Sheet>
          ) : (
            <Sheet tab={`git diff you..${handle}`}>
              {mineStats ? (
                <Diff them={first} rows={[
                  { key: 'points', mine: mineStats.points, theirs: s.points },
                  { key: 'medium', mine: mineStats.medium, theirs: s.medium },
                  { key: 'hard', mine: mineStats.hard, theirs: s.hard },
                  { key: 'lessons', mine: mineStats.lessons, theirs: s.lessonsDone },
                ]} />
              ) : <p className="acct-note">Solve a problem to compare.</p>}
              {!me && <p className="acct-note">Your side comes from this browser (you aren&apos;t sharing a score).</p>}
            </Sheet>
          )}
        </div>
      </div>

      <div className="acct-row">
        <Sheet tab={`problems[${sheet.totals.all}]  ·  memory map`} className="acct-main">
          <div className="acct-mem-head">
            <div>
              <h2 className="acct-h2">{s.solved} of {sheet.totals.all} slots filled</h2>
              <p className="acct-note" style={{ marginTop: 6 }}>{first}&apos;s memory map. Lit cells are problems they&apos;ve solved, coloured by difficulty.</p>
            </div>
            <DifficultyRegisters counts={{ easy: s.easy, medium: s.medium, hard: s.hard }} totals={sheet.totals} />
          </div>
          <MemoryMap sheet={sheet} solved={solved} />
        </Sheet>
      </div>

      <div className="acct-row">
        <Sheet tab="chapters  ·  route map" className="acct-main">
          <RouteMap sheet={sheet} solved={solved} finished={ringed} here={hereOf(data, sheet, course)} />
        </Sheet>
      </div>

      <div className="acct-row">
        <div className="acct-main">
          <Sheet tab="git log --solves">
            <GitLog entries={logEntries(asProgress(problems.filter((p) => p.day)), sheet).map((e) => ({ ...e, meta: e.meta.replace(/^ticked · /, '') }))} activity={activity} now={now} empty={`${first} hasn't logged a dated solve yet.`} dayOnly />
          </Sheet>
        </div>
        <div className="acct-side">
          <Sheet tab={`stickers  ·  ${earned.filter((b) => b.earned).length} / ${earned.length}`}>
            <Stickers badges={earned} />
          </Sheet>
        </div>
      </div>
    </>
  );
}
