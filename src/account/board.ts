// The batch board (DESIGN-SPEC.md sections 3.2 and 4): loads the classmates who share a score and
// works out everything the account pages draw, in the browser, from the same rows for everyone:
// points = easy×1 + medium×3 + hard×6 (unique sheet problems), streaks, finished lessons, the last
// 7 days, and the rank, with the change since 7 days ago. Pure helpers + one loader.
import { canonicalId } from '../lib/registry';
import type { BatchId, PracticeRegistry, RegistryProblem } from '../types/registry';
import { addDays, currentStreak, localDay, maxStreak, type ProgressData } from '../progress/store';
import { accountClient } from './client';
import { chapterOf, type Chapter } from './chapters';

export type Difficulty = RegistryProblem['difficulty'];
export const POINTS: Record<Difficulty, number> = { easy: 1, medium: 3, hard: 6 };
export type Period = 'week' | 'month' | 'all';
export type LineFilter = 'both' | BatchId;

export interface BoardProblem { id: string; day: string | null }
export interface BoardPerson {
  key: string;
  name: string;
  isYou: boolean;
  /** Null when the old leaderboard function answered (no problem list): only `solvedOnly` is known. */
  problems: BoardProblem[] | null;
  solvedOnly?: number;
  /** Lesson id → viewed steps. */
  lessons: Record<string, number>;
  /** Their profile photo's path in storage (src/account/avatar.ts), or null: initials. */
  avatar?: string | null;
}
export interface Board {
  batch: string | null;
  members: number;
  sharing: boolean;
  /** False with the older backend (migration 008 not run yet): solves only, no points. */
  detailed: boolean;
  people: BoardPerson[];
}

// ---------------------------------------------------------------- the sheet, indexed once

export interface SheetEntry { key: string; difficulty: Difficulty; name: string; classTitle: string; lines: Set<BatchId>; chapter: Chapter }
export interface Sheet {
  byKey: Map<string, SheetEntry>;
  /** Problems per chapter, in sheet order (the memory map). */
  chapters: { chapter: Chapter; keys: string[] }[];
  totals: Record<Difficulty, number> & { all: number };
}

export function indexSheet(registry: PracticeRegistry): Sheet {
  const byKey = new Map<string, SheetEntry>();
  const groups = new Map<string, { chapter: Chapter; keys: string[] }>();
  for (const cls of registry.classes) {
    const chapter = chapterOf(cls);
    for (const p of cls.problems) {
      const key = canonicalId(p);
      const old = byKey.get(key);
      if (old) {
        old.lines.add(cls.batch);
        continue;
      }
      byKey.set(key, { key, difficulty: p.difficulty, name: p.name, classTitle: cls.title, lines: new Set([cls.batch]), chapter });
      const g = groups.get(chapter.id) ?? { chapter, keys: [] };
      g.keys.push(key);
      groups.set(chapter.id, g);
    }
  }
  const totals = { all: 0, easy: 0, medium: 0, hard: 0 };
  for (const e of byKey.values()) {
    totals.all += 1;
    totals[e.difficulty] += 1;
  }
  return { byKey, chapters: [...groups.values()], totals };
}

// ---------------------------------------------------------------- one person's numbers

export interface Stats {
  solved: number;
  easy: number;
  medium: number;
  hard: number;
  points: number;
  streak: number;
  best: number;
  lessonsDone: number;
  /** Solves on each of the last 7 days, oldest first (today last). */
  last7: number[];
}

/** A person's solves as progress data, so the My Progress helpers (streaks, badges, log) work for anyone. */
export function asProgress(problems: readonly BoardProblem[]): ProgressData {
  const solved: ProgressData['solved'] = {};
  for (const p of problems) if (!(p.id in solved)) solved[p.id] = { doneAt: `${p.day ?? '2000-01-01'}T12:00:00.000Z`, day: p.day, how: 'self' };
  return { version: 1, solved };
}

/** The first day of a period (local dates "YYYY-MM-DD"); null for all time. */
export function periodStart(period: Period, now: Date): string | null {
  const today = localDay(now);
  if (period === 'week') return addDays(today, -((now.getDay() + 6) % 7));
  if (period === 'month') return `${today.slice(0, 8)}01`;
  return null;
}

export interface ScoreOptions { period?: Period; line?: LineFilter; before?: string }

/** The problems that count: on the sheet, on the chosen line, dated in the period (or before a day). */
export function counted(problems: readonly BoardProblem[], sheet: Sheet, now: Date, opts: ScoreOptions = {}): SheetEntry[] {
  const from = periodStart(opts.period ?? 'all', now);
  const out: SheetEntry[] = [];
  const seen = new Set<string>();
  for (const p of problems) {
    const e = sheet.byKey.get(p.id);
    if (!e || seen.has(p.id)) continue;
    if (opts.line && opts.line !== 'both' && !e.lines.has(opts.line)) continue;
    if (from !== null && (p.day === null || p.day < from)) continue;
    if (opts.before !== undefined && p.day !== null && p.day >= opts.before) continue;
    seen.add(p.id);
    out.push(e);
  }
  return out;
}

export function pointsOf(entries: readonly SheetEntry[]): number {
  return entries.reduce((n, e) => n + POINTS[e.difficulty], 0);
}

export function statsOf(problems: readonly BoardProblem[], lessons: Record<string, number>, lessonSteps: ReadonlyMap<string, number>, sheet: Sheet, now: Date, opts: ScoreOptions = {}): Stats {
  const entries = counted(problems, sheet, now, opts);
  const by = { easy: 0, medium: 0, hard: 0 };
  for (const e of entries) by[e.difficulty] += 1;
  const data = asProgress(problems.filter((p) => sheet.byKey.has(p.id)));
  const today = localDay(now);
  const days = new Map<string, number>();
  for (const e of Object.entries(data.solved)) if (e[1].day) days.set(e[1].day, (days.get(e[1].day) ?? 0) + 1);
  return {
    solved: entries.length,
    ...by,
    points: pointsOf(entries),
    streak: currentStreak(data, now),
    best: Math.max(maxStreak(data), currentStreak(data, now)),
    lessonsDone: [...lessonSteps].filter(([id, total]) => total > 0 && (lessons[id] ?? 0) >= total).length,
    last7: Array.from({ length: 7 }, (_, i) => days.get(addDays(today, i - 6)) ?? 0),
  };
}

// ---------------------------------------------------------------- ranking

export interface Ranked {
  person: BoardPerson;
  stats: Stats;
  /** The score the board is ordered by: points, or solves with the older backend. */
  score: number;
  position: number;
  /** Places gained since 7 days ago (all time only); null when unknown. */
  move: number | null;
}

/** Order: score, then solved, then streak, then name (DESIGN-SPEC.md 4). Ties share a position. */
function order(list: { person: BoardPerson; stats: Stats; score: number }[]) {
  const sorted = [...list].sort((a, b) => b.score - a.score || b.stats.solved - a.stats.solved || b.stats.streak - a.stats.streak || a.person.name.localeCompare(b.person.name));
  let position = 0;
  return sorted.map((x, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.score !== x.score || prev.stats.solved !== x.stats.solved) position = i + 1;
    return { ...x, position };
  });
}

export function rankBoard(board: Board, sheet: Sheet, lessonSteps: ReadonlyMap<string, number>, now: Date, period: Period = 'all', line: LineFilter = 'both'): Ranked[] {
  const empty: Stats = { solved: 0, easy: 0, medium: 0, hard: 0, points: 0, streak: 0, best: 0, lessonsDone: 0, last7: [0, 0, 0, 0, 0, 0, 0] };
  const scored = board.people.map((person) => {
    if (!person.problems) {
      const stats = { ...empty, solved: person.solvedOnly ?? 0 };
      return { person, stats, score: stats.solved };
    }
    const stats = statsOf(person.problems, person.lessons, lessonSteps, sheet, now, { period, line });
    return { person, stats, score: stats.points };
  });
  const ranked = order(scored);
  if (period !== 'all' || !board.detailed) return ranked.map((r) => ({ ...r, move: null }));
  const weekAgo = addDays(localDay(now), -6);
  const before = new Map(order(board.people.map((person) => {
    const entries = counted(person.problems ?? [], sheet, now, { line, before: weekAgo });
    return { person, stats: { ...empty, solved: entries.length }, score: pointsOf(entries) };
  })).map((r) => [r.person.key, r.position]));
  return ranked.map((r) => ({ ...r, move: (before.get(r.person.key) ?? r.position) - r.position }));
}

// ---------------------------------------------------------------- loading

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the my_batch_board() answer; anything malformed is dropped, never guessed. */
export function parseBoard(raw: unknown): Board | null {
  if (!isObj(raw) || !Array.isArray(raw.people)) return null;
  const people: BoardPerson[] = [];
  for (const p of raw.people) {
    if (!isObj(p) || typeof p.key !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.problems)) continue;
    const problems = p.problems.flatMap((x): BoardProblem[] => (isObj(x) && typeof x.id === 'string' && (x.day === null || (typeof x.day === 'string' && DAY.test(x.day))) ? [{ id: x.id, day: x.day as string | null }] : []));
    const lessons = isObj(p.lessons) ? Object.fromEntries(Object.entries(p.lessons).filter(([, n]) => typeof n === 'number')) as Record<string, number> : {};
    people.push({ key: p.key, name: p.name.trim() || 'Student', isYou: p.is_you === true, problems, lessons, avatar: typeof p.avatar === 'string' && /^[0-9a-f-]{36}\/avatar\?v=\d{1,16}$/.test(p.avatar) ? p.avatar : null });
  }
  return {
    batch: typeof raw.batch === 'string' ? raw.batch : null,
    members: typeof raw.members === 'number' ? raw.members : people.length,
    sharing: raw.sharing === true,
    detailed: true,
    people,
  };
}

/** The older answer (my_batch_leaderboard: name + solved only), used until migration 008 is run. */
export function parseOldBoard(raw: unknown): Board | null {
  if (!isObj(raw) || !Array.isArray(raw.entries)) return null;
  const people = raw.entries.flatMap((e, i): BoardPerson[] => (isObj(e) && typeof e.name === 'string' && typeof e.solved === 'number'
    ? [{ key: `rank-${i}`, name: e.name, isYou: e.is_you === true, problems: null, solvedOnly: e.solved, lessons: {} }] : []));
  return { batch: typeof raw.batch === 'string' ? raw.batch : null, members: people.length, sharing: raw.sharing === true, detailed: false, people };
}

export async function loadBoard(): Promise<Board> {
  if (!accountClient) throw new Error('Account setup is pending');
  const full = await accountClient.rpc('my_batch_board');
  if (!full.error) {
    const board = parseBoard(full.data);
    if (board) return board;
  }
  const old = await accountClient.rpc('my_batch_leaderboard');
  const board = old.error ? null : parseOldBoard(old.data);
  if (!board) throw new Error('Could not load the batch');
  return board;
}

// ---------------------------------------------------------------- small helpers for the pages

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '–';
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** A short, stable "commit hash" for a solve (FNV-1a of the problem id), for the git log. */
export function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}
