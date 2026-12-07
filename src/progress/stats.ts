// My Progress numbers (PROMPTS-PART33.md, Phase 122): totals from the registry, the year heatmap,
// badges (computed every time, never stored), recent solves and per-class progress. Pure helpers.
import { canonicalId, platformOf, PLATFORM_NAME } from '../lib/registry';
import type { BatchId, PracticeClass, PracticeRegistry, RegistryProblem } from '../types/registry';
import { lastYear, maxStreakOf, streakOf } from './calendar';
import { addDays, currentStreak, localDay, maxStreak, type How, type ProgressData } from './store';

export type Difficulty = RegistryProblem['difficulty'];

/**
 * Every sheet problem once (by canonicalId, Phase 124), with the first class that lists it. The
 * sheet has more rows than problems: some problems are listed in two or three classes.
 */
export function sheetProblems(registry: PracticeRegistry): { key: string; cls: PracticeClass; problem: RegistryProblem }[] {
  const seen = new Set<string>();
  const out: { key: string; cls: PracticeClass; problem: RegistryProblem }[] = [];
  for (const cls of registry.classes)
    for (const problem of cls.problems) {
      const key = canonicalId(problem);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, cls, problem });
    }
  return out;
}

let logged = false;
/** Logs the unique total once (so it can be checked in the browser console). */
export function logUniqueTotal(registry: PracticeRegistry): void {
  if (logged || typeof window === 'undefined') return;
  logged = true;
  const rows = registry.classes.reduce((n, c) => n + c.problems.length, 0);
  console.info(`Problem sheet: ${sheetProblems(registry).length} unique problems (${rows} rows)`);
}

export function totals(registry: PracticeRegistry): { all: number } & Record<Difficulty, number> {
  const out = { all: 0, easy: 0, medium: 0, hard: 0 };
  for (const { problem } of sheetProblems(registry)) {
    out.all += 1;
    out[problem.difficulty] += 1;
  }
  return out;
}

/** Solves dated in the current week (Monday to today, local). */
export function thisWeek(data: ProgressData, now: Date): number {
  const today = localDay(now);
  const monday = addDays(today, -((now.getDay() + 6) % 7));
  return Object.values(data.solved).filter((e) => e.day !== null && e.day >= monday && e.day <= today).length;
}

// ---------------------------------------------------------------- heatmap

export interface HeatCell {
  day: string;
  count: number;
  /** 0 (none), 1 (1), 2 (2–3), 3 (4–5), 4 (6+). */
  shade: 0 | 1 | 2 | 3 | 4;
  /** Before the first day (today − 364) or after today: kept for the grid's shape, never drawn. */
  outside: boolean;
  today: boolean;
}

export function shadeOf(count: number): HeatCell['shade'] {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

/** Month labels closer than this many columns to the previous one are skipped (they'd overlap). */
export const MIN_LABEL_GAP = 3;

/**
 * The year heatmap (PROMPTS-PART34.md, Phase 126): 7 rows (Sun..Sat) × one column per week, from the
 * week containing today − 364 days to the week containing today (53 or 54 columns). Days outside
 * that range are marked `outside` (not drawn). One label per month, at the first column whose week
 * contains the 1st of that month (skipped when < MIN_LABEL_GAP columns after the previous label).
 * `allActivity`: the combined calendar (calendar.ts combinedActivity), day → submissions.
 */
export function heatmap(allActivity: Map<string, number>, now: Date): { weeks: HeatCell[][]; total: number; months: { week: number; label: string }[] } {
  const today = localDay(now);
  const first = addDays(today, -364);
  const activity = lastYear(allActivity, now);
  const [fy, fm, fd] = first.split('-').map(Number) as [number, number, number];
  const firstSunday = addDays(first, -new Date(fy, fm - 1, fd).getDay());
  const weeks: HeatCell[][] = [];
  const months: { week: number; label: string }[] = [];
  for (let w = 0; ; w++) {
    const start = addDays(firstSunday, w * 7);
    if (start > today) break;
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, d);
      const outside = day < first || day > today;
      const count = outside ? 0 : (activity.get(day) ?? 0);
      col.push({ day, count, shade: shadeOf(count), outside, today: day === today });
      // the 1st of a month, inside the range: a label on this column
      if (!outside && day.endsWith('-01')) {
        const prev = months.at(-1);
        if (!prev || w - prev.week >= MIN_LABEL_GAP) months.push({ week: w, label: MONTHS[Number(day.slice(5, 7)) - 1] as string });
      }
    }
    weeks.push(col);
  }
  const total = [...activity.values()].reduce((a, b) => a + b, 0);
  return { weeks, total, months };
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "3 problems on 7 Dec 2026". */
export function cellLabel(c: HeatCell): string {
  const [y, m, d] = c.day.split('-').map(Number) as [number, number, number];
  return `${c.count === 0 ? 'No' : c.count} submission${c.count === 1 ? '' : 's'} on ${d} ${MONTHS[m - 1]} ${y}`;
}

// ---------------------------------------------------------------- badges

export interface Badge {
  id: string;
  title: string;
  /** The requirement, shown under a locked badge. */
  need: string;
  earned: boolean;
  /** For "Class complete": how many classes. */
  count?: number;
}

export function classesComplete(data: ProgressData, registry: PracticeRegistry): number {
  return registry.classes.filter((c) => c.problems.length > 0 && c.problems.every((p) => canonicalId(p) in data.solved)).length;
}

/** Streak badges use the combined calendar (`activity`); without one, the sheet's own solves. */
export function badges(data: ProgressData, registry: PracticeRegistry, now: Date, activity?: Map<string, number>): Badge[] {
  const keys = new Set(sheetProblems(registry).map((x) => x.key));
  const solved = Object.keys(data.solved).filter((k) => keys.has(k)).length;
  const best = activity ? Math.max(maxStreakOf(activity), streakOf(activity, now)) : Math.max(maxStreak(data), currentStreak(data, now));
  const complete = classesComplete(data, registry);
  return [
    { id: 'first', title: 'First Solve', need: 'Solve 1 problem', earned: solved >= 1 },
    ...[3, 7, 30, 100].map((n) => ({ id: `streak-${n}`, title: `${n}-day streak`, need: `Solve on ${n} days in a row`, earned: best >= n })),
    ...[10, 50, 100, 250].map((n) => ({ id: `solved-${n}`, title: `${n} solved`, need: `Solve ${n} problems`, earned: solved >= n })),
    { id: 'class-complete', title: 'Class complete', need: 'Solve every problem of one class', earned: complete > 0, count: complete },
  ];
}

// ---------------------------------------------------------------- lists

export interface RecentSolve {
  key: string;
  name: string;
  classTitle: string;
  site: string | null;
  doneAt: string;
  how: How;
}

/** The last `n` solves, newest first. */
export function recentSolves(data: ProgressData, registry: PracticeRegistry, n = 20): RecentSolve[] {
  const byKey = new Map(sheetProblems(registry).map((x) => [x.key, x]));
  return Object.entries(data.solved)
    .flatMap(([key, e]) => {
      const x = byKey.get(key);
      if (!x) return [];
      const site = platformOf(x.problem);
      return [{ key, name: x.problem.name, classTitle: x.cls.title, site: site ? PLATFORM_NAME[site] : null, doneAt: e.doneAt, how: e.how }];
    })
    .sort((a, b) => (a.doneAt < b.doneAt ? 1 : a.doneAt > b.doneAt ? -1 : 0))
    .slice(0, n);
}

/** "just now", "5 min ago", "2 h ago", "3 days ago", else the date. */
export function timeAgo(iso: string, now: Date): string {
  const s = Math.max(0, (now.getTime() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86400);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function classProgress(data: ProgressData, registry: PracticeRegistry, batch: BatchId): { cls: PracticeClass; done: number; total: number }[] {
  return registry.classes
    .filter((c) => c.batch === batch)
    .map((cls) => ({ cls, done: cls.problems.filter((p) => canonicalId(p) in data.solved).length, total: cls.problems.length }));
}

// ---------------------------------------------------------------- where the count comes from

export interface SiteCount {
  /** Sheet problems on this site (unique, by the link's host). */
  total: number;
  /** Found by the site's sync (gfg / gfg-import / leetcode). */
  detected: number;
  /** Ticked by the student (self). */
  ticked: number;
}

/**
 * "How your count is made" (PROMPTS-PART35.md, Phase 129): per site, how many sheet problems there
 * are (from the registry by link host, never hard-coded), how many were detected, how many ticked.
 */
export function countBreakdown(data: ProgressData, registry: PracticeRegistry): { gfg: SiteCount; leetcode: SiteCount; other: SiteCount } {
  const out = { gfg: { total: 0, detected: 0, ticked: 0 }, leetcode: { total: 0, detected: 0, ticked: 0 }, other: { total: 0, detected: 0, ticked: 0 } };
  for (const { key, problem } of sheetProblems(registry)) {
    const site = platformOf(problem);
    const bucket = site === 'gfg' ? out.gfg : site === 'leetcode' ? out.leetcode : out.other;
    bucket.total += 1;
    const e = data.solved[key];
    if (!e) continue;
    if (e.how === 'self') bucket.ticked += 1;
    else bucket.detected += 1;
  }
  return out;
}

/** The sheet's LeetCode problems not solved yet, grouped by the first class that lists each. */
export function undetectedLeetCode(data: ProgressData, registry: PracticeRegistry): { cls: PracticeClass; problems: { key: string; problem: RegistryProblem }[] }[] {
  const groups = new Map<string, { cls: PracticeClass; problems: { key: string; problem: RegistryProblem }[] }>();
  for (const { key, cls, problem } of sheetProblems(registry)) {
    if (platformOf(problem) !== 'leetcode' || key in data.solved) continue;
    const g = groups.get(cls.id) ?? { cls, problems: [] };
    g.problems.push({ key, problem });
    groups.set(cls.id, g);
  }
  return [...groups.values()];
}
