import { useEffect, useRef, useState } from 'react';
import { accountClient } from '../../account/client';
import { autoSyncEnabled, restoreAutoSync, saveAutoSync, useAutoSync, type SyncedSteps } from '../../account/autoSync';
import { useProgressVersion } from '../../lib/progress';
import { activeAccount, useProgress } from '../../progress/store';

export default function AutoSyncHost() {
  const [user, setUser] = useState<string | null>(null);
  const currentUser = useRef<string | null>(null);
  const { solved } = useProgress();
  const lessonVersion = useProgressVersion();
  const scope = activeAccount();
  const enabled = useAutoSync(user, scope);
  const schedule = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!accountClient) return;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((_event, session) => {
      currentUser.current = session?.user.id ?? null;
      setUser(currentUser.current);
    });
    return () => { currentUser.current = null; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user || !enabled) return;
    const userId = user;
    let running = false;
    let pending = false;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let synced: SyncedSteps | undefined;
    const current = () => active && currentUser.current === user && autoSyncEnabled(user, scope) && activeAccount() === scope;
    const enqueue = () => {
      pending = true;
      if (running) return;
      clearTimeout(timer);
      timer = setTimeout(() => { void run(); }, 2000);
    };
    async function run() {
      if (!current() || running) return;
      running = true;
      pending = false;
      let retry = false;
      try {
        synced ??= await restoreAutoSync(userId, scope, current);
        await saveAutoSync(userId, scope, synced, current);
      } catch {
        retry = true;
      } finally {
        running = false;
        if (current()) {
          if (retry) timer = setTimeout(() => { void run(); }, 30_000);
          else if (pending) enqueue();
        }
      }
    }
    schedule.current = enqueue;
    window.addEventListener('online', enqueue);
    enqueue();
    return () => {
      active = false;
      clearTimeout(timer);
      schedule.current = null;
      window.removeEventListener('online', enqueue);
    };
  }, [enabled, scope, user]);

  useEffect(() => { schedule.current?.(); }, [solved, lessonVersion]);

  return null;
}
