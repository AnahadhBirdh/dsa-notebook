// React access to the student's own data (provided by UserProvider.tsx).
import { createContext, useContext } from 'react';
import type { UserData } from './model';
import type { SaveResult } from './storage';

export interface UserStore {
  data: UserData;
  /** Changes the data and saves it at once. */
  update: (change: (data: UserData) => UserData) => void;
  /** The last save failed: "full" (storage full) or "blocked". */
  saveError: Exclude<SaveResult, 'ok'> | null;
}

export const UserContext = createContext<UserStore | null>(null);

export function useUser(): UserStore {
  const store = useContext(UserContext);
  if (!store) throw new Error('useUser must be used inside <UserProvider>');
  return store;
}
