import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { accountClient } from '../account/client';
import { classmatePath, initials, loadBatchLeaderboard, scorePeriod, type ScorePeriod, type BatchLeaderboard, type LeaderboardEntry } from '../account/leaderboard';
import { activeAccount } from '../progress/store';
import '../styles/profile.css';
import '../styles/leaderboard.css';

const INVITE_CODE = /^[a-z0-9]{8,32}$/i;

export default function LeaderboardPage() {
  const activeUser = useRef<string | null>(null);
  const [userId, setUserId] = useState<string | null>();
  const [params, setParams] = useSearchParams();
  const period = scorePeriod(params.get('period'));
  const [loaded, setBoard] = useState<{ period: ScorePeriod; board: BatchLeaderboard }>();
  const board = loaded?.period === period ? loaded.board : undefined;
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  useEffect(() => {
    if (!accountClient) return;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (activeUser.current !== next) {
        setBoard(undefined);
        setStatus('');
        setInviteCode('');
      }
      activeUser.current = next;
      setUserId(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!accountClient || !userId) return;
    let active = true;
    async function load() {
      try {
        const data = await loadBatchLeaderboard(period);
        if (active) setBoard({ period, board: data });
      } catch {
        if (active) setStatus('Could not load the leaderboard. Refresh the page to retry.');
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, refresh, period]);

  async function share(enable: boolean) {
    if (!accountClient || !userId || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const { error } = await accountClient.rpc('set_leaderboard_share', {
        account_scope: enable ? activeAccount() : null,
      });
      if (error) throw error;
      if (activeUser.current === userId) {
        setBoard(undefined);
        setRefresh((value) => value + 1);
      }
    } catch {
      if (activeUser.current === userId) setStatus(enable
        ? 'Could not share your score. Enable classmate visibility on Profile and back up your selected practice account first.'
        : 'Could not stop sharing. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCode.trim();
    if (!accountClient || !userId || busy || !INVITE_CODE.test(code)) return;
    setBusy(true);
    setStatus('');
    try {
      const { data, error } = await accountClient.rpc('join_batch_with_code', { invite_code: code });
      if (error) throw error;
      if (activeUser.current !== userId) return;
      if (typeof data !== 'string' || !data) {
        setStatus('Could not join with this code. Check it with your batch admin. If you’ve tried several times, wait 15 minutes.');
        return;
      }
      setInviteCode('');
      setBoard(undefined);
      setRefresh((value) => value + 1);
      setStatus(`Joined batch ${data}.`);
    } catch {
      if (activeUser.current === userId) setStatus('Could not join the batch. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const mine = board?.entries.find((entry) => entry.is_you);
  const search = query.trim().toLowerCase();
  const visibleEntries = board?.entries.filter((entry) => entry.name.toLowerCase().includes(search)) ?? [];

  return (
    <div className="account-page live-leaderboard" key={userId ?? 'guest'}>
      <header className="leaderboard-header">
        <div>
          <p className="leaderboard-method">{board?.batch ? `batch${board.batch}.heapify()` : 'batch.heapify()'}</p>
          <h1>Who’s on top of the <mark>heap</mark></h1>
          <p>{board?.batch ? `Batch ${board.batch} · ${board.entries.length} sharing` : 'Batch leaderboard'}. Ranked by backed-up solves, including manually marked problems.</p>
          {period !== 'all' && <p>Dates use India time. Solves without a known date count under All time.</p>}
        </div>
        <div className="leaderboard-periods" role="group" aria-label="Ranking period">
          {([['week', 'This week'], ['month', 'This month'], ['all', 'All time']] as const).map(([value, label]) => (
            <button key={value} className="leaderboard-period" type="button" aria-pressed={period === value} onClick={() => {
              if (period === value) return;
              setStatus('');
              setParams(value === 'all' ? {} : { period: value });
            }}>{label}</button>
          ))}
        </div>
      </header>

      {!accountClient ? <p>Account setup is pending.</p> : userId === null ? (
        <Link to="/profile">Sign in to see your batch</Link>
      ) : !board && !status ? <p role="status">Loading your batch…</p> : board?.batch === null ? (
        <section className="account-sheet leaderboard-join">
          <h2 className="account-sheet__tab">joinBatch(code)</h2>
          <p>Enter the invite code your batch admin shared with you. Use 8–32 letters or numbers. You can choose whether to share a score after you join.</p>
          <form onSubmit={(event) => void join(event)} className="account-actions">
            <label>
              Batch invite code
              <input type="text" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)}
                spellCheck={false} autoComplete="off" autoCapitalize="none" disabled={busy} maxLength={32} required />
            </label>
            <button type="submit" disabled={busy || !INVITE_CODE.test(inviteCode.trim())}>{busy ? 'Joining…' : 'Join batch'}</button>
          </form>
        </section>
      ) : null}
      {status && <p role="status">{status}</p>}

      {board?.batch && (
        <>
          <div className="leaderboard-overview">
            <section className="account-sheet">
              <h2 className="account-sheet__tab">heap[0..14] · top 15</h2>
              {board.entries.length ? <RankHeap entries={board.entries.slice(0, 15)} period={period} /> : <p>{period === 'all' ? 'No one in your batch has shared a score yet.' : 'No shared solves in this period yet.'}</p>}
            </section>
            <section className="account-sheet leaderboard-personal">
              <h2 className="account-sheet__tab">ranks.indexOf(you)</h2>
              <p className="leaderboard-position">{mine ? `#${mine.position}` : 'Unranked'}</p>
              {mine && <p className="leaderboard-personal-score">you · {mine.solved} solved</p>}
              <div className="account-actions">
                <button type="button" disabled={busy} onClick={() => void share(!board.sharing)}>
                  {board.sharing ? 'Stop sharing my score' : 'Share my backed-up score'}
                </button>
              </div>
              <Link to="/profile">Open my profile</Link>
              <Link to="/practice/progress">My practice progress</Link>
            </section>
          </div>
          {board.entries.length > 0 && (
            <section className="account-sheet leaderboard-array">
              <h2 className="account-sheet__tab">ranks[] · batch rankings</h2>
              <label className="leaderboard-search">
                find(<input type="search" aria-label="Search students by name" placeholder="name" value={query} onChange={(e) => setQuery(e.target.value)} />)
              </label>
              {visibleEntries.length ? <table>
                <thead><tr><th scope="col">Rank</th><th scope="col">Student</th><th scope="col">Solved</th></tr></thead>
                <tbody>{visibleEntries.map((entry, index) => (
                  <tr key={index} className={entry.is_you ? 'leaderboard-you' : undefined}>
                    <td>#{entry.position}</td>
                    <td><span className="leaderboard-initials" aria-hidden="true">{initials(entry.name)}</span><Link to={classmatePath(entry, period)}>{entry.name}{entry.is_you ? ' (you)' : ''}</Link></td>
                    <td>{entry.solved}</td>
                  </tr>
                ))}</tbody>
              </table> : <p>No matching classmates.</p>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function RankHeap({ entries, period }: { entries: LeaderboardEntry[]; period: ScorePeriod }) {
  const point = (index: number) => {
    const level = Math.floor(Math.log2(index + 1));
    return { x: (index + 1 - 2 ** level + 0.5) * 800 / 2 ** level, y: 44 + level * 91 };
  };
  const height = point(entries.length - 1).y + 70;
  return (
    <div className={`leaderboard-heap${entries.length <= 3 ? " leaderboard-heap--compact" : ""}`} tabIndex={0} role="region" aria-label="Scrollable ranking heap">
      <svg viewBox={`0 0 800 ${height}`} role="group" aria-labelledby="heap-title">
        <title id="heap-title">Top ranks arranged as a heap. The ranking table below lists the same scores.</title>
        {entries.slice(1).map((_, i) => {
          const parent = point(Math.floor(i / 2));
          const child = point(i + 1);
          return <line key={i} x1={parent.x} y1={parent.y} x2={child.x} y2={child.y} stroke="currentColor" opacity=".4" />;
        })}
        {entries.map((entry, i) => {
          const { x, y } = point(i);
          const level = Math.floor(Math.log2(i + 1));
          const radius = [36, 29, 24, 21][level] ?? 21;
          return (
            <Link key={i} to={classmatePath(entry, period)} aria-label={`View ${entry.name}, rank ${entry.position}, ${entry.solved} solved`}>
            <g transform={`translate(${x} ${y})`}>
              <circle r={radius} fill={i === 0 || entry.is_you ? '#dcefc8' : '#e7e3fa'} stroke="#1e1b2e" strokeWidth="2" />
              <text y="5" textAnchor="middle" fill="#1e1b2e" fontWeight="800" fontSize={level === 0 ? 22 : 15}>{initials(entry.name)}</text>
              <rect x={-radius - 8} y={-radius - 6} width="31" height="20" rx="5" fill="#5145cd" />
              <text x={7 - radius} y={8 - radius} textAnchor="middle" fill="white" fontSize="11">#{entry.position}</text>
              <text y={radius + 15} textAnchor="middle" fill="currentColor" fontSize="13">{entry.name.split(' ')[0]?.slice(0, 12)}</text>
              <text y={radius + 33} textAnchor="middle" className="leaderboard-heap-score" fontSize="12">{entry.solved} solved</text>
            </g>
            </Link>
          );
        })}
      </svg>
    </div>
  );
}
