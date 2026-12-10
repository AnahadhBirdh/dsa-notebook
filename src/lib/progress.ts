// Reading progress, one localStorage entry per lesson:
//   "dsa-notebook:progress:class-00" → {"seen": ["agenda-1", "primes-1"], "completed": false}
// Step ids (not numbers) are stored, so progress survives steps being added to a lesson later.
// All storage access goes through lib/storage.ts (try/catch): if storage is blocked, progress
// simply is not remembered.
//
// Components read progress with useLessonProgress(); when markStepSeen() changes it, every
// component using it re-renders (React's useSyncExternalStore).

import { useSyncExternalStore } from 'react';
import { STORAGE_KEYS } from '../config';
import { readStorage, writeStorage } from './storage';

export interface LessonProgress {
  seen: readonly string[];
  completed: boolean;
}

const LAST_STEP = 'dsa-notebook:last-step';

export function lastVisitedStep(): { lessonId: string; stepId: string } | null {
  const [lessonId, stepId] = readStorage(LAST_STEP)?.split('/') ?? [];
  return lessonId && stepId ? { lessonId, stepId } : null;
}

const EMPTY: LessonProgress = { seen: [], completed: false };

function parse(raw: string | null): LessonProgress {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return EMPTY;
    const { seen, completed } = data as { seen?: unknown; completed?: unknown };
    return {
      seen: Array.isArray(seen) ? seen.filter((id): id is string => typeof id === 'string') : [],
      completed: completed === true,
    };
  } catch {
    return EMPTY; // Corrupted entry: start fresh rather than crash.
  }
}

// --- a tiny store around localStorage ---

const listeners = new Set<() => void>();
let version = 0;
const cache = new Map<string, { raw: string | null; value: LessonProgress }>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Same object back while the stored text is unchanged (React needs a stable snapshot). */
export function getLessonProgress(lessonId: string): LessonProgress {
  const raw = readStorage(STORAGE_KEYS.progressPrefix + lessonId);
  const cached = cache.get(lessonId);
  if (cached && cached.raw === raw) return cached.value;
  const value = parse(raw);
  cache.set(lessonId, { raw, value });
  return value;
}

/** Records that a step was visited; visiting the last step marks the lesson complete. */
export function markStepSeen(lessonId: string, stepId: string, isLastStep: boolean): void {
  writeStorage(LAST_STEP, `${lessonId}/${stepId}`);
  const current = getLessonProgress(lessonId);
  const alreadySeen = current.seen.includes(stepId);
  const completed = current.completed || isLastStep;
  if (alreadySeen && completed === current.completed) return;

  const next: LessonProgress = {
    seen: alreadySeen ? current.seen : [...current.seen, stepId],
    completed,
  };
  writeStorage(STORAGE_KEYS.progressPrefix + lessonId, JSON.stringify(next));
  version++;
  listeners.forEach((listener) => listener());
}

/** Merge validated step IDs without moving the browser's last-visited step. */
export function mergeLessonBackup(lessonId: string, seen: readonly string[], lastStepId?: string): number {
  const current = getLessonProgress(lessonId);
  const merged = [...new Set([...current.seen, ...seen])];
  const added = merged.length - current.seen.length;
  const completed = current.completed || (lastStepId !== undefined && seen.includes(lastStepId));
  if (added === 0 && completed === current.completed) return 0;
  writeStorage(STORAGE_KEYS.progressPrefix + lessonId, JSON.stringify({ seen: merged, completed }));
  version++;
  listeners.forEach((listener) => listener());
  return added;
}

export function useLessonProgress(lessonId: string): LessonProgress {
  return useSyncExternalStore(subscribe, () => getLessonProgress(lessonId));
}

/** How many of `stepIds` have been seen (ignores ids of steps that no longer exist). */
export function countSeen(progress: LessonProgress, stepIds: readonly string[]): number {
  const seen = new Set(progress.seen);
  return stepIds.filter((id) => seen.has(id)).length;
}

/** Changes whenever any lesson's progress changes (for views that read several lessons). */
export function useProgressVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
