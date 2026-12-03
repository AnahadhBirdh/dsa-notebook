// Holds the student's notes, bookmarks and reviews for the whole app, saves every change at once,
// and follows changes made in another tab of the same browser.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UserContext, type UserStore } from './context';
import { parseUserData, type UserData } from './model';
import { loadUserData, saveUserData, USER_KEY } from './storage';

export function UserProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<UserData>(loadUserData);
  const [saveError, setSaveError] = useState<UserStore['saveError']>(null);
  const latest = useRef(data);

  const update = useCallback((change: (d: UserData) => UserData) => {
    const next = change(latest.current);
    latest.current = next;
    setData(next);
    const result = saveUserData(next);
    setSaveError(result === 'ok' ? null : result);
  }, []);

  // Another tab changed the notes: take its version.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== USER_KEY || !e.newValue) return;
      try {
        const next = parseUserData(JSON.parse(e.newValue));
        if (next) {
          latest.current = next;
          setData(next);
        }
      } catch {
        // ignore a broken value
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const store = useMemo<UserStore>(() => ({ data, update, saveError }), [data, update, saveError]);
  return <UserContext.Provider value={store}>{children}</UserContext.Provider>;
}
