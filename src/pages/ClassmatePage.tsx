import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { accountClient } from '../account/client';
import { initials, loadBatchLeaderboard, scorePeriod, type ScorePeriod, type BatchLeaderboard } from '../account/leaderboard';
import '../styles/profile.css';
import '../styles/profile-progress.css';
import '../styles/classmate.css';

type View =
  | { kind: 'checking' | 'guest' | 'error' }
  | { kind: 'ready'; period: ScorePeriod; board: BatchLeaderboard };

export default function ClassmatePage() {
  const [search] = useSearchParams();
  const period = scorePeriod(search.get('period'));
  const back = period === 'all' ? '/leaderboard' : `/leaderboard?period=${period}`;
  const [view, setView] = useState<View>({ kind: 'checking' });

  useEffect(() => {
    if (!accountClient) return;
    let generation = 0;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
      const request = ++generation;
      if (!session) {
        setView({ kind: 'guest' });
        return;
      }
      setView({ kind: 'checking' });
      // Leave the SDK's auth callback before starting another request.
      void Promise.resolve().then(() => loadBatchLeaderboard(period)).then(
        (board) => { if (generation === request) setView({ kind: 'ready', period, board }); },
        () => { if (generation === request) setView({ kind: 'error' }); },
      );
    });
    return () => { generation += 1; subscription.unsubscribe(); };
  }, [period]);

  const board = view.kind === 'ready' && view.period === period ? view.board : undefined;
  const isSelf = search.get('self') === '1';
  const requestedName = search.get('name');
  const named = board?.entries.filter((entry) => entry.name === requestedName && entry.is_you === isSelf) ?? [];
  const classmate = named.length === 1 ? named[0] : named.find((entry) => entry.position === Number(search.get('rank')));
  const mine = board?.entries.find((entry) => entry.is_you);
  const difference = classmate && mine ? classmate.solved - mine.solved : null;

  return (
    <div className="account-page profile-page classmate-page">
      <header>
        <Link to={back}>Back to leaderboard</Link>
        <h1>{classmate?.name ?? 'Classmate profile'}</h1>
        {classmate && <p>Batch {board?.batch} · {period === 'week' ? 'This week' : period === 'month' ? 'This month' : 'All time'} leaderboard summary</p>}
      </header>
      {!accountClient ? <p>Account setup is pending.</p> : view.kind === 'checking' ? (
        <p role="status">Checking batch access…</p>
      ) : view.kind === 'guest' ? (
        <p><Link to="/profile">Sign in</Link> to view shared scores in your batch.</p>
      ) : view.kind === 'error' ? (
        <p role="status">Could not load the shared profile. Refresh to retry.</p>
      ) : !classmate ? (
        <p>{requestedName ? 'This shared profile is unavailable in your batch.' : 'Choose a student on the leaderboard to open their shared profile.'}
          {' '}<Link to={back}>Open leaderboard</Link>.</p>
      ) : (
        <div className="profile-spread">
          <section className="account-sheet">
            <h2 className="account-sheet__tab">student.ts · read-only</h2>
            <div className="profile-identity">
              <span className="profile-avatar" aria-hidden="true">{initials(classmate.name)}</span>
              <div>
                <p className="profile-code-label">const student = {'{'}</p>
                <dl className="account-code">
                  <div><dt>name</dt><dd className="profile-name">{classmate.name}</dd></div>
                  <div><dt>batch</dt><dd>{board?.batch}</dd></div>
                  <div><dt>rank</dt><dd>#{classmate.position}</dd></div>
                  <div><dt>solved</dt><dd>{classmate.solved}</dd></div>
                </dl>
                <p className="profile-code-label">{'};'}</p>
              </div>
            </div>
          </section>
          <section className="account-sheet">
            <h2 className="account-sheet__tab">git diff you..student</h2>
            {classmate.is_you ? <p>This is the summary your batch can see for you.</p> : mine ? (
              <>
                <div className="classmate-diff">
                  <p><span>−</span> you · {mine.solved} solved</p>
                  <p><span>+</span> {classmate.name} · {classmate.solved} solved</p>
                </div>
                <p>{difference === 0 ? 'Your shared solve counts match.' : `Difference: ${Math.abs(difference ?? 0)} solved.`}</p>
              </>
            ) : (
              <p>Share your own backed-up score from the leaderboard to compare totals.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
