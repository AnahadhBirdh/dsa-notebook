import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Link } from 'react-router';
import { accountClient } from '../../account/client';
import { canonicalId } from '../../lib/registry';
import { activeAccount, getProgress, updateProgress, type SolvedEntry } from '../../progress/store';
import type { PracticeRegistry } from '../../types/registry';

interface BackupRow {
  problem_id: string;
  done_at: string;
  day: string | null;
  how: SolvedEntry['how'];
}

export function CloudProgress({ registry }: { registry: PracticeRegistry }) {
  const [session, setSession] = useState<Session | null>();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const currentUser = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!accountClient) return;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((_event, next) => {
      const id = next?.user.id;
      if (currentUser.current !== id) setStatus('');
      currentUser.current = id;
      setSession(next);
    });
    return () => {
      currentUser.current = undefined;
      subscription.unsubscribe();
    };
  }, []);

  async function backup() {
    if (!accountClient || !session || pending) return;
    const user = session.user.id;
    const scope = activeAccount();
    const keys = new Set(registry.classes.flatMap((group) => group.problems.map(canonicalId)));
    const rows = Object.entries(getProgress().solved)
      .filter(([key]) => keys.has(key))
      .map(([problem_id, entry]) => ({
        user_id: user, practice_account: scope, problem_id,
        done_at: entry.doneAt, day: entry.day, how: entry.how,
      }));
    if (!rows.length) {
      setStatus('There are no solved problems to back up for the selected practice usernames.');
      return;
    }
    setPending(true);
    setStatus('');
    try {
      const { error } = await accountClient.from('practice_backup').upsert(rows, {
        onConflict: 'user_id,practice_account,problem_id', ignoreDuplicates: true,
      });
      if (error) throw error;
      if (currentUser.current === user) setStatus(`Backup complete. It includes ${rows.length} solved ${rows.length === 1 ? 'problem' : 'problems'} from this browser.`);
    } catch {
      if (currentUser.current === user) setStatus('Backup failed. Your progress is still saved on this device.');
    } finally {
      setPending(false);
    }
  }

  async function restore() {
    if (!accountClient || !session || pending) return;
    const user = session.user.id;
    const scope = activeAccount();
    const keys = new Set(registry.classes.flatMap((group) => group.problems.map(canonicalId)));
    setPending(true);
    setStatus('');
    try {
      const data: BackupRow[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data: page, error } = await accountClient.from('practice_backup')
          .select('problem_id,done_at,day,how').eq('user_id', user).eq('practice_account', scope)
          .order('problem_id').range(offset, offset + pageSize - 1).returns<BackupRow[]>();
        if (error) throw error;
        data.push(...page.filter((row) => keys.has(row.problem_id)));
        if (page.length < pageSize || currentUser.current !== user) break;
      }
      if (currentUser.current !== user) return;
      if (activeAccount() !== scope) {
        setStatus('Your selected practice usernames changed. Select the original usernames and try again.');
        return;
      }
      let added = 0;
      updateProgress((progress) => {
        const solved = { ...progress.solved };
        for (const row of data) {
          if (Object.hasOwn(solved, row.problem_id)) continue;
          solved[row.problem_id] = {
            doneAt: new Date(row.done_at).toISOString(),
            day: row.day,
            how: row.how,
          };
          added += 1;
        }
        return added ? { ...progress, solved } : progress;
      });
      setStatus(added ? `Restored ${added} solved ${added === 1 ? 'problem' : 'problems'}.` : 'There are no new solved problems to restore for these usernames.');
    } catch {
      if (currentUser.current === user) setStatus('Restore failed. Your existing progress is still here.');
    } finally {
      setPending(false);
    }
  }

  if (!accountClient || session === undefined) return null;
  return (
    <section className="pp-card">
      <h2 className="pp-card__title">Cloud backup</h2>
      {session ? (
        <>
          <p className="pp-note">Back up the solved problems shown for your selected practice usernames. Restore adds missing solves from your backup. Select the same usernames on another device before restoring.</p>
          <div className="pp-actions">
            <button className="pp-btn is-primary" type="button" disabled={pending} onClick={() => void backup()}>Back up solved problems</button>
            <button className="pp-btn" type="button" disabled={pending} onClick={() => void restore()}>Add solves from backup</button>
          </div>
          {pending && <p role="status">Working…</p>}
          {!pending && status && <p role="status">{status}</p>}
        </>
      ) : <p className="pp-note"><Link to="/profile">Sign in</Link> to back up your solved problems.</p>}
    </section>
  );
}
