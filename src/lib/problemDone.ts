// Done marks on the problem sheet (#/practice/problems): which problems the student has solved on
// the judge sites. Only in this browser (localStorage, versioned key); never sent anywhere.
import { useCallback, useState } from 'react';
import { readStorage, writeStorage } from './storage';

export const DONE_KEY = 'dsa-notebook:problem-sheet-done:v1';

export function readDone(): Set<string> {
  const raw = readStorage(DONE_KEY);
  if (!raw) return new Set();
  try {
    const list: unknown = JSON.parse(raw);
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function useProblemDone(): { done: Set<string>; toggle: (key: string) => void } {
  const [done, setDone] = useState(readDone);
  const toggle = useCallback((key: string) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      writeStorage(DONE_KEY, JSON.stringify([...next]));
      return next;
    });
  }, []);
  return { done, toggle };
}
