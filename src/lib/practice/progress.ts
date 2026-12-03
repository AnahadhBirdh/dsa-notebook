// Practice progress (docs/PRACTICE.md "Progress, review and notes"), in localStorage
// "dsa-notebook:practice:v1" (versioned, try/catch through lib/storage.ts). Nothing is sent anywhere.
//   status    new → solved (first correct answer; "I had it" for think) or wrong
//   review    a wrong answer: due tomorrow; then 3, 7, 14, 30 days after each later correct answer
//   streak    the days with at least one correct answer
// Bookmarks and notes are NOT here: they use the My Notes store (key "practice/{id}").

import { useSyncExternalStore } from 'react';
import { STORAGE_KEYS } from '../../config';
import { addDays, INTERVALS, today } from '../../user/model';
import { readStorage, writeStorage } from '../storage';

export type PracticeStatus = 'new' | 'solved' | 'wrong';

export interface QuestionProgress {
  status: PracticeStatus;
  attempts: number;
  hintsUsed: number;
  lastAt?: string;
  /** Code questions: the student's code. */
  draft?: string;
  /** The solution was shown (after a correct answer, 2 wrong tries, or "Show solution"). */
  solutionSeen?: boolean;
  review?: { due: string; interval: number };
}

export interface PracticeData {
  version: 1;
  questions: Record<string, QuestionProgress>;
  streak: { days: string[] };
}

export const EMPTY_PRACTICE: PracticeData = { version: 1, questions: {}, streak: { days: [] } };
const NEW: QuestionProgress = { status: 'new', attempts: 0, hintsUsed: 0 };

export function parsePractice(raw: unknown): PracticeData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<PracticeData>;
  if (r.version !== 1 || typeof r.questions !== 'object' || r.questions === null) return null;
  const days = Array.isArray(r.streak?.days) ? r.streak.days.filter((d): d is string => typeof d === 'string') : [];
  const questions: Record<string, QuestionProgress> = {};
  for (const [id, q] of Object.entries(r.questions)) {
    if (typeof q !== 'object' || q === null) continue;
    const p = q as Partial<QuestionProgress>;
    questions[id] = {
      status: p.status === 'solved' || p.status === 'wrong' ? p.status : 'new',
      attempts: typeof p.attempts === 'number' ? p.attempts : 0,
      hintsUsed: typeof p.hintsUsed === 'number' ? p.hintsUsed : 0,
      ...(typeof p.lastAt === 'string' ? { lastAt: p.lastAt } : {}),
      ...(typeof p.draft === 'string' ? { draft: p.draft } : {}),
      ...(p.solutionSeen === true ? { solutionSeen: true } : {}),
      ...(p.review && typeof p.review.due === 'string' && typeof p.review.interval === 'number' ? { review: { due: p.review.due, interval: p.review.interval } } : {}),
    };
  }
  return { version: 1, questions, streak: { days } };
}

// ---------- pure rules ----------

export const progressOf = (d: PracticeData, id: string): QuestionProgress => d.questions[id] ?? NEW;

const put = (d: PracticeData, id: string, change: (q: QuestionProgress) => QuestionProgress): PracticeData => ({ ...d, questions: { ...d.questions, [id]: change(progressOf(d, id)) } });

/** An answer was checked. */
export function recordAnswer(d: PracticeData, id: string, correct: boolean, now = new Date()): PracticeData {
  const day = today(now);
  const next = put(d, id, (q) => {
    const base = { ...q, attempts: q.attempts + 1, lastAt: now.toISOString() };
    if (!correct) return { ...base, status: q.status === 'solved' ? 'solved' : 'wrong', review: { due: addDays(day, 1), interval: 1 } };
    // a correct answer after a mistake: the review moves further out (1 → 3 → 7 → 14 → 30)
    const review = q.review ? (() => {
      const k = INTERVALS.indexOf(q.review.interval as (typeof INTERVALS)[number]);
      const interval = INTERVALS[Math.min(INTERVALS.length - 1, k + 1)] ?? 30;
      return { due: addDays(day, interval), interval };
    })() : undefined;
    const { review: _old, ...rest } = base;
    void _old;
    return review ? { ...rest, status: 'solved', review } : { ...rest, status: 'solved' };
  });
  return correct && !next.streak.days.includes(day) ? { ...next, streak: { days: [...next.streak.days, day].sort() } } : next;
}

export const recordHint = (d: PracticeData, id: string, shown: number) => put(d, id, (q) => ({ ...q, hintsUsed: Math.max(q.hintsUsed, shown) }));
export const recordSolution = (d: PracticeData, id: string) => put(d, id, (q) => ({ ...q, solutionSeen: true }));
export const saveDraft = (d: PracticeData, id: string, draft: string | null) =>
  put(d, id, (q) => {
    const { draft: _d, ...rest } = q;
    void _d;
    return draft === null ? rest : { ...rest, draft };
  });

/** Days in a row with a correct answer, ending today (or yesterday: the streak is still alive). */
export function streakLength(d: PracticeData, now = new Date()): number {
  const days = new Set(d.streak.days);
  let day = today(now);
  if (!days.has(day)) day = addDays(day, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Mistakes due for review today (in the given order). */
export function dueForReview(d: PracticeData, ids: string[], now = new Date()): string[] {
  const day = today(now);
  return ids.filter((id) => {
    const r = d.questions[id]?.review;
    return r !== undefined && r.due <= day;
  });
}

/** Keeps the further-along of two progress records (for importing a backup). */
export function mergePractice(here: PracticeData, backup: PracticeData): PracticeData {
  const rank = { new: 0, wrong: 1, solved: 2 } as const;
  const questions = { ...here.questions };
  for (const [id, b] of Object.entries(backup.questions)) {
    const h = questions[id];
    if (!h) questions[id] = b;
    else questions[id] = { ...h, status: rank[b.status] > rank[h.status] ? b.status : h.status, attempts: Math.max(h.attempts, b.attempts), hintsUsed: Math.max(h.hintsUsed, b.hintsUsed), ...(h.draft ?? b.draft ? { draft: h.draft ?? b.draft } : {}) };
  }
  return { version: 1, questions, streak: { days: [...new Set([...here.streak.days, ...backup.streak.days])].sort() } };
}

// ---------- the store ----------

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: PracticeData } | null = null;

export function getPractice(): PracticeData {
  const raw = readStorage(STORAGE_KEYS.practice);
  if (cached && cached.raw === raw) return cached.value;
  let value: PracticeData;
  try {
    value = (raw && parsePractice(JSON.parse(raw))) || EMPTY_PRACTICE;
  } catch {
    value = EMPTY_PRACTICE;
  }
  cached = { raw, value };
  return value;
}

export function updatePractice(change: (d: PracticeData) => PracticeData): void {
  writeStorage(STORAGE_KEYS.practice, JSON.stringify(change(getPractice())));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEYS.practice) l();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePractice(): PracticeData {
  return useSyncExternalStore(subscribe, getPractice, () => EMPTY_PRACTICE);
}
