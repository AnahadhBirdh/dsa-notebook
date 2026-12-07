// Auto-detect solved problems (PROMPTS-PART33.md, Phase 121): the student's GeeksforGeeks solved
// list (/api/gfg-solved) and last 20 LeetCode accepted submissions (/api/leetcode-recent), matched
// to the problem sheet by the slug in each problem's link. Only the usernames go to our functions;
// progress itself never leaves the browser.
import { loadRegistry } from '../lib/registry';
import type { PracticeRegistry } from '../types/registry';
import { emitSyncToast } from './toastBus';
import { currentStreak, getProgress, localDay, problemKey, updateProgress, withDone, type ProgressData } from './store';

export const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;
export const SYNC_EVERY_MS = 10 * 60 * 1000;
export const LAST_SYNC_KEY = 'dsa-progress-last-sync-v1';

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

/** geeksforgeeks.org/problems/<slug>/1 → <slug>; null for any other link. */
export function gfgSlug(url: string): string | null {
  return slugAfterProblems(url, /(^|\.)geeksforgeeks\.org$/i);
}

/** leetcode.com/problems/<slug>/(description/) → <slug>; null for any other link. */
export function leetcodeSlug(url: string): string | null {
  return slugAfterProblems(url, /(^|\.)leetcode\.com$/i);
}

/** Every sheet problem key whose link has this site's slug (one link can be in several classes). */
function keysBySlug(registry: PracticeRegistry, slugOf: (url: string) => string | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const c of registry.classes)
    for (const p of c.problems) {
      const slug = p.url ? slugOf(p.url) : null;
      if (!slug) continue;
      out.set(slug, [...(out.get(slug) ?? []), problemKey(c.id, p.name)]);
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
  const bySlug = keysBySlug(registry, leetcodeSlug);
  let out = data;
  const added: string[] = [];
  for (const s of subs)
    for (const key of bySlug.get(s.slug.toLowerCase()) ?? []) {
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
export function applyGfg(data: ProgressData, registry: PracticeRegistry, slugs: readonly string[], now: Date): Applied {
  const bySlug = keysBySlug(registry, gfgSlug);
  const first = data.gfgImportedFor !== data.gfgUsername;
  let out = data;
  const added: string[] = [];
  for (const slug of new Set(slugs.map((s) => s.toLowerCase())))
    for (const key of bySlug.get(slug) ?? []) {
      if (key in out.solved) continue;
      out = withDone(out, key, first ? 'gfg-import' : 'gfg', now);
      added.push(key);
    }
  return { data: { ...out, gfgImportedFor: data.gfgUsername }, added };
}

// ---------------------------------------------------------------- running a sync

type Fetch = (url: string) => Promise<Response>;

async function getJson(fetcher: Fetch, url: string): Promise<unknown> {
  const r = await fetcher(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

function readLastSync(): number {
  try {
    return Number(window.localStorage.getItem(LAST_SYNC_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeLastSync(t: number): void {
  try {
    window.localStorage.setItem(LAST_SYNC_KEY, String(t));
  } catch {
    // not remembered: the next open syncs again
  }
}

export interface SyncResult {
  ran: boolean;
  added: number;
  failed: ('GeeksforGeeks' | 'LeetCode')[];
  streak: number;
}

let running: Promise<SyncResult> | null = null;

/**
 * Syncs both sites (each only when its username is set). Without `force`, at most once every
 * 10 minutes. A site that fails keeps the old data and is reported; nothing throws.
 */
export function runSync({ force = false, fetcher = (u: string) => fetch(u), now = () => new Date() }: { force?: boolean; fetcher?: Fetch; now?: () => Date } = {}): Promise<SyncResult> {
  if (running) return running;
  const start = getProgress();
  const none: SyncResult = { ran: false, added: 0, failed: [], streak: currentStreak(start, now()) };
  if (!start.gfgUsername && !start.leetcodeUsername) return Promise.resolve(none);
  if (!force && now().getTime() - readLastSync() < SYNC_EVERY_MS) return Promise.resolve(none);
  running = (async () => {
    const reg = loadRegistry();
    if (!reg.ok) return none;
    writeLastSync(now().getTime());
    const failed: SyncResult['failed'] = [];
    const [gfg, lc] = await Promise.all([
      start.gfgUsername && USERNAME.test(start.gfgUsername) ? getJson(fetcher, `/api/gfg-solved?u=${encodeURIComponent(start.gfgUsername)}`).catch(() => null) : Promise.resolve(undefined),
      start.leetcodeUsername && USERNAME.test(start.leetcodeUsername) ? getJson(fetcher, `/api/leetcode-recent?u=${encodeURIComponent(start.leetcodeUsername)}`).catch(() => null) : Promise.resolve(undefined),
    ]);
    let added = 0;
    if (gfg !== undefined) {
      const slugs = Array.isArray(gfg) ? gfg.flatMap((x: unknown) => (typeof (x as { slug?: unknown })?.slug === 'string' ? [(x as { slug: string }).slug] : [])) : null;
      if (slugs === null) failed.push('GeeksforGeeks');
      else
        updateProgress((d) => {
          const r = applyGfg(d, reg.registry, slugs, now());
          added += r.added.length;
          return r.data;
        });
    }
    if (lc !== undefined) {
      const subs = Array.isArray(lc)
        ? lc.flatMap((x: unknown) => {
            const s = x as { slug?: unknown; timestamp?: unknown };
            return typeof s?.slug === 'string' && typeof s.timestamp === 'number' ? [{ slug: s.slug, timestamp: s.timestamp }] : [];
          })
        : null;
      if (subs === null) failed.push('LeetCode');
      else
        updateProgress((d) => {
          const r = applyLeetCode(d, reg.registry, subs);
          added += r.added.length;
          return r.data;
        });
    }
    const result: SyncResult = { ran: true, added, failed, streak: currentStreak(getProgress(), now()) };
    emitSyncToast(result);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
