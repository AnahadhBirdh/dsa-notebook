// Remembers the reader's poll answers, one localStorage entry per lesson:
//   "dsa-notebook:polls:class-00" → {"primes-2": "Infinite"}
// The poll step writes the answer; the poll-reveal step (later in the lesson) reads it back.

import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../config';
import { readStorage, writeStorage } from './storage';

type PollChoices = Record<string, string>;

function readChoices(lessonId: string): PollChoices {
  const raw = readStorage(STORAGE_KEYS.pollsPrefix + lessonId);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const choices: PollChoices = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') choices[key] = value;
    }
    return choices;
  } catch {
    return {}; // Corrupted entry: start fresh rather than crash.
  }
}

/**
 * The reader's answer to the poll in step `pollStepId`, and a function to change it.
 * An answer that is no longer one of `options` (lesson file changed) is ignored.
 */
export function usePollChoice(
  lessonId: string,
  pollStepId: string,
  options: readonly string[],
): [string | null, (choice: string) => void] {
  const [choice, setChoiceState] = useState<string | null>(() => {
    const saved = readChoices(lessonId)[pollStepId];
    return saved !== undefined && options.includes(saved) ? saved : null;
  });

  const setChoice = useCallback(
    (next: string) => {
      setChoiceState(next);
      const all = readChoices(lessonId);
      all[pollStepId] = next;
      writeStorage(STORAGE_KEYS.pollsPrefix + lessonId, JSON.stringify(all));
    },
    [lessonId, pollStepId],
  );

  return [choice, setChoice];
}
