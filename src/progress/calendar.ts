// Activity calendars (PROMPTS-PART34.md, Phase 125): each site's own submissions per day (real
// dates), cached in this browser and refreshed by the 10-minute sync. The heatmap, the streaks and
// the active days come from the combined calendar: GFG + LeetCode + problems ticked here.
import { useSyncExternalStore } from 'react';
import { addDays, localDay, type ProgressData } from './store';

export const CALENDAR_KEY = 'dsa-progress-calendar-v1';

export interface SiteCalendar {
  /** The username these days belong to (a changed username ignores the old calendar). */
  user: string;
  /** "YYYY-MM-DD" → submissions that day. */
  days: Record<string, number>;
  fetchedAt: number;
  /** The site's own total of solved problems, when it shares one (LeetCode, Phase 129). */
  totalSolved?: number;
}

export interface Calendars {
  gfg?: SiteCalendar;
  leetcode?: SiteCalendar;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function cleanDays(v: unknown): Record<string, number> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [d, n] of Object.entries(v as Record<string, unknown>)) if (DAY.test(d) && Number.isInteger(n) && (n as number) > 0) out[d] = n as number;
  return out;
}

export function parseCalendars(text: string | null): Calendars {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    const out: Calendars = {};
    for (const site of ['gfg', 'leetcode'] as const) {
      const c = raw?.[site] as Partial<SiteCalendar> | undefined;
      const days = cleanDays(c?.days);
      if (c && typeof c.user === 'string' && days && typeof c.fetchedAt === 'number') {
        out[site] = { user: c.user, days, fetchedAt: c.fetchedAt };
        if (typeof c.totalSolved === 'number') out[site].totalSolved = c.totalSolved;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** The sites whose calendar belongs to the saved username (a calendar for another user is ignored). */
export function liveCalendars(data: ProgressData, cals: Calendars): Calendars {
  const out: Calendars = {};
  if (cals.gfg && data.gfgUsername && cals.gfg.user === data.gfgUsername) out.gfg = cals.gfg;
  if (cals.leetcode && data.leetcodeUsername && cals.leetcode.user.toLowerCase() === data.leetcodeUsername.toLowerCase()) out.leetcode = cals.leetcode;
  return out;
}

/**
 * The combined calendar, all time: GFG submissions + LeetCode submissions + problems ticked here
 * (how "self"). A site without a calendar (no username, or never fetched) falls back to the dated
 * solves found on it, so nothing disappears.
 */
export function combinedActivity(data: ProgressData, cals: Calendars): Map<string, number> {
  const live = liveCalendars(data, cals);
  const out = new Map<string, number>();
  const add = (day: string, n: number) => out.set(day, (out.get(day) ?? 0) + n);
  for (const site of ['gfg', 'leetcode'] as const) for (const [d, n] of Object.entries(live[site]?.days ?? {})) add(d, n);
  for (const e of Object.values(data.solved)) {
    if (!e.day) continue;
    if (e.how === 'self') add(e.day, 1);
    else if ((e.how === 'gfg' && !live.gfg) || (e.how === 'leetcode' && !live.leetcode)) add(e.day, 1);
  }
  return out;
}

/** The last 365 days (today included) of an activity map. */
export function lastYear(activity: Map<string, number>, now: Date): Map<string, number> {
  const today = localDay(now);
  const first = addDays(today, -364);
  return new Map([...activity].filter(([d]) => d >= first && d <= today));
}

/** Consecutive active days ending today or yesterday (yesterday counts, so it isn't 0 in the morning). */
export function streakOf(activity: Map<string, number>, now: Date): number {
  const today = localDay(now);
  let day = activity.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (activity.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export function maxStreakOf(activity: Map<string, number>): number {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...activity.keys()].sort()) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

// ---------------------------------------------------------------- the cache (localStorage)

let state: Calendars | null = null;
const listeners = new Set<() => void>();

function read(): Calendars {
  try {
    return parseCalendars(window.localStorage.getItem(CALENDAR_KEY));
  } catch {
    return {};
  }
}

export function getCalendars(): Calendars {
  state ??= read();
  return state;
}

/** Saves one site's calendar (only after a good answer: a failed site keeps its last good data). */
export function saveCalendar(site: 'gfg' | 'leetcode', cal: SiteCalendar): void {
  state = { ...getCalendars(), [site]: cal };
  try {
    window.localStorage.setItem(CALENDAR_KEY, JSON.stringify(state));
  } catch {
    // not remembered: fetched again on the next sync
  }
  listeners.forEach((l) => l());
}

export function resetCalendarCache(): void {
  state = null;
}

const EMPTY: Calendars = {};

export function useCalendars(): Calendars {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getCalendars,
    () => EMPTY,
  );
}
