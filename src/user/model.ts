// My Notes, Bookmarks & Review: the data model and its pure rules (docs/MY_NOTES.md).
// Everything a student writes stays in THIS browser (see storage.ts); nothing is sent anywhere.
//
//   stepKey   "{lessonId}/{stepId}" (e.g. "class-01/opt-6"): the step ID, never its number,
//             because numbers change when a lesson is updated and ids don't
//   review    spacing 1 → 3 → 7 → 14 → 30 days (then stays 30); "Still unclear" → 1 day again
//   import    merges a backup: per note the newer updatedAt wins; nothing is ever deleted

export type QuoteSource = 'notes' | 'code' | 'guide' | 'ai';

export interface Quote {
  text: string;
  from: QuoteSource;
  stepKey: string;
}

export interface Note {
  id: string;
  /** The step it belongs to; none = a free page. */
  stepKey?: string;
  title?: string;
  /** Markdown (the safe subset). */
  body: string;
  quotes: Quote[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export type ReviewReason = 'revise' | 'doubt' | 'important';

export interface Review {
  reason: ReviewReason;
  /** "YYYY-MM-DD" */
  due: string;
  intervalDays: number;
  /** Dates it was reviewed. */
  history: string[];
}

export interface Mark {
  bookmarked: boolean;
  review?: Review;
}

export interface UserData {
  version: 1;
  notes: Note[];
  marks: Record<string, Mark>;
  /** "Guess first" answers per step key: the option index, or -1 for "Show answer". */
  predictions: Record<string, number>;
  settings: { lastBackupAt?: string };
}

export const EMPTY: UserData = { version: 1, notes: [], marks: {}, predictions: {}, settings: {} };

export const REVIEW_REASONS: Record<ReviewReason, { label: string; chip: string }> = {
  revise: { label: 'Revise later', chip: 'Revise' },
  doubt: { label: 'I have a doubt', chip: 'Doubt' },
  important: { label: 'Important for exams', chip: 'Important' },
};

export const stepKey = (lessonId: string, stepId: string) => `${lessonId}/${stepId}`;

export function splitStepKey(key: string): { lessonId: string; stepId: string } | null {
  const k = key.indexOf('/');
  return k > 0 ? { lessonId: key.slice(0, k), stepId: key.slice(k + 1) } : null;
}

// ---------- dates (local calendar days) ----------

export function today(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return today(new Date(y, m - 1, d + n));
}

// ---------- the review schedule ----------

export const INTERVALS = [1, 3, 7, 14, 30] as const;

/** A new review: due tomorrow. */
export function newReview(reason: ReviewReason, on: string): Review {
  return { reason, due: addDays(on, 1), intervalDays: 1, history: [] };
}

/** "Reviewed ✓": the next interval in 1 → 3 → 7 → 14 → 30 (then 30 again). */
export function reviewed(r: Review, on: string): Review {
  const k = INTERVALS.findIndex((x) => x === r.intervalDays);
  const next = k === -1 ? INTERVALS[0] : (INTERVALS[k + 1] ?? 30);
  return { ...r, intervalDays: next, due: addDays(on, next), history: [...r.history, on] };
}

/** "Still unclear": back to 1 day. */
export function stillUnclear(r: Review, on: string): Review {
  return { ...r, intervalDays: 1, due: addDays(on, 1), history: [...r.history, on] };
}

export const isDue = (r: Review, on: string) => r.due <= on;

export function dueCount(data: UserData, on: string): number {
  return Object.values(data.marks).filter((m) => m.review && isDue(m.review, on)).length;
}

// ---------- notes ----------

export function newId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `n-${random}`;
}

export function notesForStep(data: UserData, key: string): Note[] {
  return data.notes.filter((n) => n.stepKey === key).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function allTags(data: UserData): string[] {
  return [...new Set(data.notes.flatMap((n) => n.tags))].sort((a, b) => a.localeCompare(b));
}

/** Notes changed since the last backup (for the "Back up your notes?" banner). */
export function changedSinceBackup(data: UserData): number {
  const since = data.settings.lastBackupAt ?? '';
  return data.notes.filter((n) => n.updatedAt > since).length;
}

export function noteMatches(n: Note, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [n.title ?? '', n.body, ...n.quotes.map((x) => x.text), ...n.tags].some((t) => t.toLowerCase().includes(q));
}

/** A note is empty when nothing was written or saved in it. */
export const isEmptyNote = (n: Note) => n.body.trim() === '' && n.quotes.length === 0 && !n.title?.trim() && n.tags.length === 0;

// ---------- validation and import ----------

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === 'string';

function cleanNote(x: unknown): Note | null {
  if (!isObj(x) || !str(x.id) || !str(x.body) || !str(x.createdAt) || !str(x.updatedAt)) return null;
  const quotes = Array.isArray(x.quotes)
    ? x.quotes.filter((q): q is Quote => isObj(q) && str(q.text) && str(q.stepKey) && ['notes', 'code', 'guide', 'ai'].includes(q.from as string))
    : [];
  const tags = Array.isArray(x.tags) ? x.tags.filter(str) : [];
  return {
    id: x.id,
    ...(str(x.stepKey) ? { stepKey: x.stepKey } : {}),
    ...(str(x.title) ? { title: x.title } : {}),
    body: x.body,
    quotes: quotes.map((q) => ({ text: q.text, from: q.from, stepKey: q.stepKey })),
    tags,
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
  };
}

function cleanMark(x: unknown): Mark | null {
  if (!isObj(x)) return null;
  const mark: Mark = { bookmarked: x.bookmarked === true };
  const r = x.review;
  if (isObj(r) && ['revise', 'doubt', 'important'].includes(r.reason as string) && str(r.due) && typeof r.intervalDays === 'number') {
    mark.review = { reason: r.reason as ReviewReason, due: r.due, intervalDays: r.intervalDays, history: Array.isArray(r.history) ? r.history.filter(str) : [] };
  }
  return mark;
}

/** Reads stored / imported data; anything unreadable is left out (never crashes). */
export function parseUserData(raw: unknown): UserData | null {
  if (!isObj(raw) || raw.version !== 1) return null;
  const notes = Array.isArray(raw.notes) ? raw.notes.map(cleanNote).filter((n): n is Note => n !== null) : [];
  const marks: Record<string, Mark> = {};
  if (isObj(raw.marks)) for (const [k, v] of Object.entries(raw.marks)) {
    const m = cleanMark(v);
    if (m) marks[k] = m;
  }
  const predictions: Record<string, number> = {};
  if (isObj(raw.predictions)) for (const [k, v] of Object.entries(raw.predictions)) if (typeof v === 'number' && Number.isInteger(v)) predictions[k] = v;
  const settings = isObj(raw.settings) && str(raw.settings.lastBackupAt) ? { lastBackupAt: raw.settings.lastBackupAt } : {};
  return { version: 1, notes, marks, predictions, settings };
}

/**
 * Merges a backup into what is here. Notes: the newer updatedAt wins (by id), the rest are kept.
 * Marks: a bookmark on either side stays; a review on either side stays (the later due date wins).
 * Nothing is deleted.
 */
export function mergeUserData(here: UserData, backup: UserData): { data: UserData; added: number; updated: number } {
  const byId = new Map(here.notes.map((n) => [n.id, n]));
  let added = 0;
  let updated = 0;
  for (const n of backup.notes) {
    const mine = byId.get(n.id);
    if (!mine) {
      byId.set(n.id, n);
      added++;
    } else if (n.updatedAt > mine.updatedAt) {
      byId.set(n.id, n);
      updated++;
    }
  }
  const marks: Record<string, Mark> = { ...here.marks };
  for (const [k, m] of Object.entries(backup.marks)) {
    const mine = marks[k];
    if (!mine) {
      marks[k] = m;
      continue;
    }
    const review = !mine.review ? m.review : !m.review ? mine.review : m.review.due > mine.review.due ? m.review : mine.review;
    marks[k] = { bookmarked: mine.bookmarked || m.bookmarked, ...(review ? { review } : {}) };
  }
  // guesses: the ones here stay; the backup adds the others
  const predictions = { ...backup.predictions, ...here.predictions };
  return { data: { ...here, notes: [...byId.values()], marks, predictions }, added, updated };
}

/** A step key's mark, after a change; empty marks are dropped. */
export function setMark(data: UserData, key: string, change: (m: Mark) => Mark): UserData {
  const next = change(data.marks[key] ?? { bookmarked: false });
  const marks = { ...data.marks };
  if (!next.bookmarked && !next.review) delete marks[key];
  else marks[key] = next;
  return { ...data, marks };
}
