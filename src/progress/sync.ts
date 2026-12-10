// Auto-detect solved problems (PROMPTS-PART33.md, Phase 121): the student's GeeksforGeeks solved
// list (/api/gfg-solved) and last 20 LeetCode accepted submissions (/api/leetcode-recent), matched
// to the problem sheet by the slug in each problem's link. Only the usernames go to our functions;
// progress itself never leaves the browser.
import { canonicalId, loadRegistry, platformOf } from '../lib/registry';
import type { PracticeRegistry } from '../types/registry';
import { emitSyncToast } from './toastBus';
import { combinedActivity, getCalendars, saveCalendar, streakOf } from './calendar';
import { activeAccount, getProgress, localDay, updateProgress, withDone, type ProgressData } from './store';

export const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;
export const SYNC_EVERY_MS = 10 * 60 * 1000;

// ---------------------------------------------------------------- slugs

/** The slug in a problem link: lowercase, without "/1", trailing slashes, query or hash. */
function slugAfterProblems(url: string, host: RegExp): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!host.test(u.hostname)) return null;
  const m = /^\/problems\/([^/]+)/i.exec(u.pathname.replace(/\/+$/, ''));
  return m ? decodeURIComponent(m[1] as string).toLowerCase() : null;
}

/**
 * geeksforgeeks.org/problems/<slug>/1 → <slug>; null for any other link. Any GFG host counts
 * (geeksforgeeks.org, www., practice.): only the slug matters.
 */
export function gfgSlug(url: string): string | null {
  return slugAfterProblems(url, /(^|\.)geeksforgeeks\.org$/i);
}

/**
 * A GFG slug as the solved list gives it → the same form as gfgSlug (Phase 128): lowercase, no
 * trailing "/0" or "/1", slashes, query or hash; a whole link is reduced to its slug.
 */
export function normalizeGfgSlug(s: string): string {
  const t = s.trim();
  if (/^https?:\/\//i.test(t)) return gfgSlug(t) ?? '';
  return t
    .replace(/[?#].*$/, '')
    .replace(/^\/?problems\//i, '')
    .replace(/(\/(0|1))?\/*$/, '')
    .split('/')[0]!
    .toLowerCase();
}

/** Drops trailing digits ("prime-number2314" → "prime-number"): only to find near misses. */
const stem = (slug: string) => slug.replace(/[-_]?\d+$/, '');

/**
 * How the student's GFG solves meet the sheet (Phase 128): how many match, the sheet's GFG links
 * without a /problems/ slug (they can never be detected), and solved slugs that look like a sheet
 * slug but didn't match (same text without trailing digits).
 */
export function gfgMatchReport(registry: PracticeRegistry, solvedSlugs: readonly string[]): { matched: number; sheetWithoutSlug: string[]; nearMisses: { solved: string; sheet: string[] }[] } {
  const sheet = new Set<string>();
  const sheetWithoutSlug: string[] = [];
  for (const c of registry.classes)
    for (const p of c.problems) {
      if (!p.url || platformOf(p) !== 'gfg') continue;
      const slug = gfgSlug(p.url);
      if (slug) sheet.add(slug);
      else sheetWithoutSlug.push(p.url);
    }
  const byStem = new Map<string, string[]>();
  for (const s of sheet) byStem.set(stem(s), [...(byStem.get(stem(s)) ?? []), s]);
  const solved = new Set(solvedSlugs.map(normalizeGfgSlug).filter(Boolean));
  const nearMisses = [...solved].filter((s) => !sheet.has(s) && byStem.has(stem(s))).map((s) => ({ solved: s, sheet: byStem.get(stem(s)) as string[] }));
  return { matched: [...solved].filter((s) => sheet.has(s)).length, sheetWithoutSlug, nearMisses };
}

/** leetcode.com/problems/<slug>/(description/) → <slug>; null for any other link. */
export function leetcodeSlug(url: string): string | null {
  return slugAfterProblems(url, /(^|\.)leetcode\.com$/i);
}

/** The sheet's problem ids (canonicalId) for one site, by the slug in their links. */
function idsBySlug(registry: PracticeRegistry, slugOf: (url: string) => string | null): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of registry.classes)
    for (const p of c.problems) {
      const slug = p.url ? slugOf(p.url) : null;
      if (slug) out.set(slug, canonicalId(p));
    }
  return out;
}

// ---------------------------------------------------------------- applying a sync (pure)

export interface Applied {
  data: ProgressData;
  /** Problem keys newly marked done. */
  added: string[];
}

/** LeetCode accepted submissions → done, dated by the submission (local date of its timestamp). */
export function applyLeetCode(data: ProgressData, registry: PracticeRegistry, subs: readonly { slug: string; timestamp: number }[]): Applied {
  const bySlug = idsBySlug(registry, leetcodeSlug);
  let out = data;
  const added: string[] = [];
  for (const s of subs) {
    const key = bySlug.get(s.slug.toLowerCase());
    if (!key) continue;
    const when = new Date(s.timestamp * 1000);
    const had = key in out.solved;
    out = withDone(out, key, 'leetcode', when, localDay(when));
    if (!had && key in out.solved) added.push(key);
  }
  return { data: out, added };
}

/**
 * GFG solved slugs → done. GFG gives no dates: the first sync for a username imports what is
 * already solved (how "gfg-import", no day: counted, not on the streak); later syncs date new solves
 * today (how "gfg"). An earlier doneAt is never overwritten.
 */
export function applyGfg(data: ProgressData, registry: PracticeRegistry, solves: readonly (string | { slug: string; date?: string })[], now: Date): Applied {
  const bySlug = idsBySlug(registry, gfgSlug);
  const first = data.gfgImportedFor !== data.gfgUsername;
  let out = data;
  const added: string[] = [];
  for (const s of solves) {
    const { slug, date } = typeof s === 'string' ? { slug: s, date: undefined } : s;
    const key = bySlug.get(normalizeGfgSlug(slug));
    if (!key) continue;
    const had = key in out.solved;
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      // GFG shows the solve's date (Phase 125): use it, on any sync (an earlier doneAt still wins)
      const [y, m, d] = date.split('-').map(Number) as [number, number, number];
      out = withDone(out, key, 'gfg', new Date(y, m - 1, d, 12), date);
    } else if (!had) out = withDone(out, key, first ? 'gfg-import' : 'gfg', now);
    if (!had && key in out.solved) added.push(key);
  }
  return { data: { ...out, gfgImportedFor: data.gfgUsername }, added };
}

// ---------------------------------------------------------------- running a sync

type Fetch = (url: string) => Promise<Response>;

/** A calendar answer { "YYYY-MM-DD": count } → the same, checked; null when it isn't one. */
function calendarDays(v: unknown): Record<string, number> | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [d, n] of Object.entries(v as Record<string, unknown>)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isInteger(n) && (n as number) > 0) out[d] = n as number;
  return out;
}

async function getJson(fetcher: Fetch, url: string): Promise<unknown> {
  const r = await fetcher(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export interface SyncResult {
  ran: boolean;
  added: number;
  failed: ('GeeksforGeeks' | 'LeetCode')[];
  streak: number;
}

/** The sync in progress and its account (a switch starts a new one; the old one is dropped). */
let running: { account: string; promise: Promise<SyncResult> } | null = null;

/**
 * Syncs both sites (each only when its username is set). Without `force`, at most once every
 * 10 minutes. A site that fails keeps the old data and is reported; nothing throws.
 */
export function runSync({ force = false, fetcher = (u: string) => fetch(u), now = () => new Date() }: { force?: boolean; fetcher?: Fetch; now?: () => Date } = {}): Promise<SyncResult> {
  if (running && running.account === activeAccount()) return running.promise;
  const start = getProgress();
  const none: SyncResult = { ran: false, added: 0, failed: [], streak: streakOf(combinedActivity(start, getCalendars()), now()) };
  if (!start.gfgUsername && !start.leetcodeUsername) return Promise.resolve(none);
  if (!force && now().getTime() - (start.syncedAt ?? 0) < SYNC_EVERY_MS) return Promise.resolve(none);
  const account = activeAccount();
  // a sync answers for the account it started in: if the student switches meanwhile, it's dropped
  const same = () => activeAccount() === account;
  const promise = (async () => {
    const reg = loadRegistry();
    if (!reg.ok) return none;
    updateProgress((d) => ({ ...d, syncedAt: now().getTime() }));
    const failed: SyncResult['failed'] = [];
    const gfgUser = start.gfgUsername && USERNAME.test(start.gfgUsername) ? start.gfgUsername : null;
    const lcUser = start.leetcodeUsername && USERNAME.test(start.leetcodeUsername) ? start.leetcodeUsername : null;
    const year = now().getFullYear();
    const get = (url: string) => getJson(fetcher, url).catch(() => null);
    const [gfg, lc, gfgThis, gfgLast, lcCal] = await Promise.all([
      gfgUser ? get(`/api/gfg-solved?u=${encodeURIComponent(gfgUser)}`) : Promise.resolve(undefined),
      lcUser ? get(`/api/leetcode-recent?u=${encodeURIComponent(lcUser)}`) : Promise.resolve(undefined),
      gfgUser ? get(`/api/gfg-calendar?u=${encodeURIComponent(gfgUser)}&year=${year}`) : Promise.resolve(undefined),
      gfgUser ? get(`/api/gfg-calendar?u=${encodeURIComponent(gfgUser)}&year=${year - 1}`) : Promise.resolve(undefined),
      lcUser ? get(`/api/leetcode-calendar?u=${encodeURIComponent(lcUser)}`) : Promise.resolve(undefined),
    ]);
    if (!same()) return none;
    const fail = (site: SyncResult['failed'][number]) => {
      if (!failed.includes(site)) failed.push(site);
    };
    // calendars: saved only when good, so a failing site keeps its last good data
    if (gfgUser) {
      const a = calendarDays(gfgThis);
      const b = calendarDays(gfgLast);
      if (a && b) saveCalendar('gfg', { user: gfgUser, days: { ...b, ...a }, fetchedAt: now().getTime() });
      else fail('GeeksforGeeks');
    }
    if (lcUser) {
      // { days, totalSolved } (Phase 129); a plain { day: count } map is read the same way
      const wrapped = typeof lcCal === 'object' && lcCal !== null && 'days' in lcCal;
      const c = calendarDays(wrapped ? (lcCal as { days: unknown }).days : lcCal);
      const total = wrapped ? (lcCal as { totalSolved?: unknown }).totalSolved : undefined;
      if (c) saveCalendar('leetcode', { user: lcUser, days: c, fetchedAt: now().getTime(), ...(typeof total === 'number' ? { totalSolved: total } : {}) });
      else fail('LeetCode');
    }
    let added = 0;
    if (gfg !== undefined) {
      const slugs = Array.isArray(gfg)
        ? gfg.flatMap((x: unknown) => {
            const r = x as { slug?: unknown; date?: unknown };
            return typeof r?.slug === 'string' ? [typeof r.date === 'string' ? { slug: r.slug, date: r.date } : { slug: r.slug }] : [];
          })
        : null;
      if (slugs === null) fail('GeeksforGeeks');
      else {
        if (import.meta.env.DEV) {
          // dev only: what didn't match, so the sheet or the matching can be fixed (never usernames)
          const r = gfgMatchReport(reg.registry, slugs.map((x) => x.slug));
          console.info(`GFG matching: ${r.matched} of ${slugs.length} solves are on the sheet`, { sheetLinksWithoutSlug: r.sheetWithoutSlug, nearMisses: r.nearMisses });
        }
        updateProgress((d) => {
          const r = applyGfg(d, reg.registry, slugs, now());
          added += r.added.length;
          return r.data;
        });
      }
    }
    if (lc !== undefined) {
      const subs = Array.isArray(lc)
        ? lc.flatMap((x: unknown) => {
            const s = x as { slug?: unknown; timestamp?: unknown };
            return typeof s?.slug === 'string' && typeof s.timestamp === 'number' ? [{ slug: s.slug, timestamp: s.timestamp }] : [];
          })
        : null;
      if (subs === null) fail('LeetCode');
      else
        updateProgress((d) => {
          const r = applyLeetCode(d, reg.registry, subs);
          added += r.added.length;
          return r.data;
        });
    }
    if (failed.length === 0) updateProgress((d) => ({ ...d, lastSuccessfulSyncAt: now().getTime() }));
    const result: SyncResult = { ran: true, added, failed, streak: streakOf(combinedActivity(getProgress(), getCalendars()), now()) };
    emitSyncToast(result);
    return result;
  })().finally(() => {
    if (running?.promise === promise) running = null;
  });
  running = { account, promise };
  return promise;
}
