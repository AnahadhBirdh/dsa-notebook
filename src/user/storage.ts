// Where a student's notes live: ONE localStorage entry, "dsa-notebook:user:v1" (docs/MY_NOTES.md).
// Every access is wrapped in try/catch: storage can be blocked, full, or cleared by the browser.

import { EMPTY, parseUserData, type UserData } from './model';

export const USER_KEY = 'dsa-notebook:user:v1';

export function loadUserData(): UserData {
  try {
    const raw = globalThis.localStorage?.getItem(USER_KEY);
    if (!raw) return EMPTY;
    return parseUserData(JSON.parse(raw)) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export type SaveResult = 'ok' | 'full' | 'blocked';

export function saveUserData(data: UserData): SaveResult {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return 'blocked';
    storage.setItem(USER_KEY, JSON.stringify(data));
    return 'ok';
  } catch (e) {
    const name = (e as { name?: string } | null)?.name ?? '';
    return /quota/i.test(name) || /quota/i.test(String(e)) ? 'full' : 'blocked';
  }
}
