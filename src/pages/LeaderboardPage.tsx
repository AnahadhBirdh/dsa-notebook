// #/leaderboard (DESIGN-SPEC.md 3.2): the batch as a max-heap. The top 15 sit in the tree, everyone
// (and everyone, in order) is in the array ranks[]. Ordered by points (easy×1 + medium×3 + hard×6); only classmates
// with public: true who share a score are listed. Data: my_batch_board() (Supabase).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { accountClient } from '../account/client';
import { POINTS, rankBoard, type LineFilter, type Period, type Ranked } from '../account/board';
import { refreshBoard, useBoard, useCourse, useNow, useSession } from '../account/useAccount';
import { useMine } from '../account/mine';
import { LoginCard } from '../components/account/LoginCard';
import { Avatar, Heap, Sheet } from '../components/account/parts';
import '../styles/account.css';

const PERIODS: [Period, string][] = [['week', '.thisWeek()'], ['month', '.thisMonth()'], ['all', '.allTime()']];
const PAGE = 20;
const pad = (n: number) => String(n).padStart(2, '0');

export default function LeaderboardPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const period: Period = params.get('period') === 'week' || params.get('period') === 'month' ? params.get('period') as Period : 'all';
  const line: LineFilter = params.get('line') === 'prev' || params.get('line') === 'curr' ? params.get('line') as LineFilter : 'both';
  const set = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const state = useBoard();
  const course = useCourse();
  const now = useNow();
  const board = state.status === 'ready' ? state.board : null;
  const ranked = useMemo(() => (board && course.sheet ? rankBoard(board, course.sheet, course.lessonSteps, now, period, line) : []), [board, course, now, period, line]);
  const unit = board?.detailed === false ? 'solved' : 'pts';

  return (
    <div className="acct-bg">
      <div className="acct">
        <header className="acct-lb-head">
          <div>
            <p className="acct-kicker">{board?.batch ? `batch${board.batch}.heapify()` : 'batch.heapify()'}</p>
            <h1 className="acct-h1">Who&apos;s on top of the <span className="acct-hl">heap</span></h1>
            <p className="acct-sub">
              {board?.batch ? `${board.people.length} of ${board.members} students in your batch share a score, ordered by ${unit === 'pts' ? 'points' : 'solved problems'}. ` : ''}
              The top 15 sit in the tree; the full list is in the array below.
            </p>
          </div>
          {state.status === 'ready' && (
            <div className="acct-chips">
              <span className="acct-chip">last heapify · {pad(state.at.getHours())}:{pad(state.at.getMinutes())}</span>
              <button type="button" className="acct-chip acct-chip--green" onClick={refreshBoard} style={{ cursor: 'pointer' }}>heapify() again</button>
            </div>
          )}
        </header>

        {!accountClient ? (
          <div className="acct-states"><Sheet tab="heap.length === 0"><EmptyHeap /><h2 className="acct-h2">Accounts aren&apos;t switched on yet</h2><p className="acct-note">The leaderboard needs accounts. Your own progress is on <Link to="/practice/progress">My Progress</Link>.</p></Sheet></div>
        ) : session === undefined ? <p className="acct-note" role="status">Checking your account…</p>
          : !session ? (
            <div className="acct-states">
              <Sheet tab="heap.length === 0">
                <EmptyHeap />
                <h2 className="acct-h2">Sign in to see your batch</h2>
                <p className="acct-note">The leaderboard is only for signed-in classmates. You can hide yourself from it any time.</p>
              </Sheet>
              <LoginCard />
            </div>
          ) : state.status === 'error' ? (
            <p className="acct-status is-bad" role="alert">Could not load your batch. <button type="button" className="acct-linkish" onClick={refreshBoard}>try again</button></p>
          ) : state.status !== 'ready' || !board ? <p className="acct-note" role="status">Loading your batch…</p>
            : !board.batch ? (
              <div className="acct-states">
                <Sheet tab="heap.length === 0">
                  <EmptyHeap />
                  <h2 className="acct-h2">Join your batch first</h2>
                  <p className="acct-note">Ask your batch admin for the invite code, then enter it on your profile.</p>
                  <div className="acct-actions"><Link className="acct-btn acct-btn--primary" to="/profile">Open my profile</Link></div>
                </Sheet>
              </div>
            ) : (
              <>
                <div className="acct-filters" role="group" aria-label="Ranking period and semester">
                  {PERIODS.map(([value, label]) => (
                    <button key={value} type="button" className="acct-filter" aria-pressed={period === value} onClick={() => set('period', value, 'all')}>{label}</button>
                  ))}
                  {board.detailed && (
                    <label className="acct-select">.filter(
                      <select value={line} onChange={(e) => set('line', e.target.value, 'both')} aria-label="Which semester's problems count">
                        <option value="both">both semesters</option>
                        <option value="prev">prev sem</option>
                        <option value="curr">this sem</option>
                      </select>)
                    </label>
                  )}
                </div>
                {board.detailed && (
                  <p className="acct-points-key">
                    <span><b>pts = points.</b> Every problem you solve on the 25B sheet adds:</span>
                    <span className="is-easy">easy +1</span><span className="is-medium">medium +3</span><span className="is-hard">hard +6</span>
                    <span>(each problem counts once; ties go to more problems solved)</span>
                  </p>
                )}
                {board.members > board.people.length && (
                  <p className="acct-note">
                    {board.members - board.people.length} {board.members - board.people.length === 1 ? 'classmate hasn’t' : 'classmates haven’t'} shared a score yet, so {board.members - board.people.length === 1 ? 'they’re' : 'they’re'} not listed. Anyone can join by setting <code>public: true</code> on their profile.
                  </p>
                )}
                {!board.detailed && <p className="acct-note">Showing solved counts. Points, streaks and lessons appear after the batch board update (migration 008) is run in Supabase.</p>}
                <Ranks ranked={ranked} unit={unit} detailed={board.detailed} sharing={board.sharing} period={period} />
              </>
            )}
      </div>
    </div>
  );
}

function EmptyHeap() {
  return <div className="acct-empty-heap" aria-hidden="true"><span /><span /><span /></div>;
}

function linkOf(r: Ranked): string | null {
  if (r.person.isYou) return '/profile';
  return r.person.problems ? `/u/${encodeURIComponent(r.person.key)}` : null;
}

function Ranks({ ranked, unit, detailed, sharing, period }: { ranked: Ranked[]; unit: string; detailed: boolean; sharing: boolean; period: Period }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const top = ranked.slice(0, 15);
  const q = query.trim().toLowerCase();
  const rest = q ? ranked.filter((r) => r.person.name.toLowerCase().includes(q)) : ranked;
  const pages = Math.max(1, Math.ceil(rest.length / PAGE));
  const shown = rest.slice(page * PAGE, page * PAGE + PAGE);
  const first = page * PAGE;

  return (
    <>
      <div className="acct-row">
        <Sheet tab="heap[0..14]  ·  top 15" className="acct-main">
          {top.length ? <Heap top={top} unit={unit} linkOf={linkOf} />
            : <><EmptyHeap /><p className="acct-note" style={{ textAlign: 'center' }}>{period === 'all' ? 'No one in your batch shares a score yet. Be the first: set public: true on your profile.' : 'No dated solves in this period yet.'}</p></>}
        </Sheet>
        <div className="acct-side">
          <YouCard ranked={ranked} unit={unit} sharing={sharing} detailed={detailed} />
        </div>
      </div>

      {ranked.length > 0 && (
        <div className="acct-row">
          <Sheet tab={`ranks[0..${Math.max(0, ranked.length - 1)}]  ·  the whole batch`} className="acct-main">
            <div className="acct-row-between" style={{ marginBottom: 18, alignItems: 'center' }}>
              <label className="acct-search">find(
                <input type="search" placeholder="name" aria-label="Find a classmate by name" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />)
              </label>
              <span className="acct-mono acct-faint" style={{ fontSize: 13 }}>hidden profiles are skipped</span>
            </div>
            {shown.length ? (
              <div className="acct-table-wrap" tabIndex={0} role="group" aria-label="Rankings table">
                <table className="acct-table">
                  <thead>
                    <tr>
                      <th scope="col">index</th>
                      <th scope="col">student</th>
                      <th scope="col">{unit === 'pts' ? 'points' : 'solved'}</th>
                      {detailed && <th scope="col">solved easy · med · hard</th>}
                      {detailed && <th scope="col">lessons</th>}
                      {detailed && <th scope="col">streak</th>}
                      {detailed && <th scope="col">last 7 days</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => <Row key={r.person.key} r={r} index={ranked.indexOf(r)} detailed={detailed} />)}
                  </tbody>
                </table>
              </div>
            ) : <p className="acct-note acct-mono">{`find("${query.trim()}") → -1`}</p>}
            {rest.length > PAGE && (
              <div className="acct-pager">
                <span>showing [{first}..{first + shown.length - 1}] of {rest.length}</span>
                <div className="acct-actions">
                  <button type="button" className="acct-btn acct-btn--small" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
                  <button type="button" className="acct-btn acct-btn--small" aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>→</button>
                </div>
              </div>
            )}
          </Sheet>
        </div>
      )}
    </>
  );
}

function Row({ r, index, detailed }: { r: Ranked; index: number; detailed: boolean }) {
  const link = linkOf(r);
  const { easy, medium, hard, solved } = r.stats;
  const max = Math.max(1, ...r.stats.last7);
  const lessonsTotal = useCourse().lessonSteps.size;
  return (
    <tr className={r.person.isYou ? 'is-you' : undefined}>
      <td className="acct-idx">[{index}]
        {r.move !== null && (r.move > 0 ? <span className="up" aria-label={`up ${r.move}`}>▲{r.move}</span> : r.move < 0 ? <span className="down" aria-label={`down ${-r.move}`}>▼{-r.move}</span> : <span className="same" aria-label="no change">–</span>)}
      </td>
      <td>
        <span className="acct-student">
          <Avatar name={r.person.name} photo={r.person.avatar} size="sm" tone={r.person.isYou ? 'hl' : 'tint'} />
          {link ? <Link to={link}>{r.person.name}{r.person.isYou ? ' (you)' : ''}</Link> : <span className="name">{r.person.name}{r.person.isYou ? ' (you)' : ''}</span>}
        </span>
      </td>
      <td className="acct-pts">{r.score}</td>
      {detailed && (
        <td>
          <span className="acct-solved">{solved}
            <span className="acct-split" role="img" aria-label={`${easy} easy, ${medium} medium, ${hard} hard`}>
              {easy > 0 && <span className="e" style={{ flex: easy }} />}
              {medium > 0 && <span className="m" style={{ flex: medium }} />}
              {hard > 0 && <span className="h" style={{ flex: hard }} />}
            </span>
          </span>
        </td>
      )}
      {detailed && <td className="acct-mono">{r.stats.lessonsDone}/{lessonsTotal}</td>}
      {detailed && <td className="acct-mono">{r.stats.streak ? `${r.stats.streak}d` : '0'}</td>}
      {detailed && (
        <td>
          <span className="acct-spark" role="img" aria-label={`Last 7 days: ${r.stats.last7.join(', ')} solves`}>
            {r.stats.last7.map((n, i) => <span key={i} className={n ? undefined : 'zero'} style={{ height: `${Math.max(4, (22 * n) / max)}px` }} />)}
          </span>
        </td>
      )}
    </tr>
  );
}

function YouCard({ ranked, unit, sharing, detailed }: { ranked: Ranked[]; unit: string; sharing: boolean; detailed: boolean }) {
  const now = useNow();
  const mine = useMine(now);
  const i = ranked.findIndex((r) => r.person.isYou);
  if (i < 0 || !sharing) {
    return (
      <Sheet tab="ranks.indexOf(you)">
        <p className="acct-you-rank">-1</p>
        <p className="acct-move">you&apos;re not in the heap</p>
        <p className="acct-note">Your score isn&apos;t shared, so classmates can&apos;t see you here{mine ? <> (you have <b>{mine.points} points</b> in this browser)</> : null}. Set <code>public: true</code> on your profile to join.</p>
        <div className="acct-actions"><Link className="acct-btn acct-btn--primary" to="/profile">open my profile →</Link></div>
      </Sheet>
    );
  }
  const me = ranked[i] as Ranked;
  const above = i > 0 ? ranked[i - 1] as Ranked : null;
  const below = ranked[i + 1] ?? null;
  const need = above ? above.score - me.score + 1 : 0;
  return (
    <Sheet tab="ranks.indexOf(you)">
      <p className="acct-you-rank">#{me.position}</p>
      <p className={`acct-move${me.move ? (me.move > 0 ? ' is-up' : ' is-down') : ''}`}>
        {me.move ? `${me.move > 0 ? '▲' : '▼'} ${Math.abs(me.move)} ${Math.abs(me.move) === 1 ? 'place' : 'places'} this week` : me.move === 0 ? 'same place as last week' : `${me.score} ${unit}`}
      </p>
      <ul className="acct-neighbours" aria-label="Your neighbours in the ranking">
        {above && <li>ranks[{i - 1}] → {above.person.name.split(' ')[0]} · {above.score}</li>}
        <li className="is-you">ranks[{i}] → you · {me.score}</li>
        {below && <li>ranks[{i + 1}] → {below.person.name.split(' ')[0]} · {below.score}</li>}
      </ul>
      {above ? (
        <>
          <p className="acct-note">
            You need <b className="acct-hl">{need} {unit === 'pts' ? (need === 1 ? 'point' : 'points') : 'more solved'}</b> to swap with {above.person.name.split(' ')[0]}
            {detailed && unit === 'pts' ? <>: that&apos;s {Math.ceil(need / POINTS.medium)} Medium {Math.ceil(need / POINTS.medium) === 1 ? 'problem' : 'problems'}.</> : '.'}
          </p>
          <div className="acct-progress" aria-hidden="true">
            <div className="acct-progress__ends"><span>{me.score}</span><span>{above.score + 1}</span></div>
            <div className="acct-progress__bar"><span style={{ width: `${Math.min(100, (100 * me.score) / Math.max(1, above.score + 1))}%` }} /></div>
          </div>
        </>
      ) : <p className="acct-note">You&apos;re the root of the heap. Keep solving to stay there.</p>}
      <p className="acct-note"><Link to="/profile" className="acct-mono">open my profile →</Link></p>
    </Sheet>
  );
}
