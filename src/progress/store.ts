// Practice progress on the problem sheet (PROMPTS-PART33.md, Phase 120): the single source of truth
// for which registry problems the student has solved, when, and how it was found out. Keyed by the
// problem's canonicalId (Phase 124), so a problem listed in several classes is one solve. Lives only in
// this browser (localStorage "dsa-progress-v1", always try/catch); never sent to a server.
// Pure helpers (all take the data and "now", so the streak maths is testable) + one shared store
// with a React hook, so every component that shows Done agrees.
import { useSyncExternalStore } from 'react';
import { canonicalId, loadRegistry, slugify } from '../lib/registry';
import type { PracticeRegistry } from '../types/registry';

export const STORAGE_KEY = 'dsa-progress-v1';
/** Phase 119's Done marks (a list of problem links, or "classId::name"), migrated once. */
export const OLD_DONE_KEY = 'dsa-notebook:problem-sheet-done:v1';
/** Older per-problem keys named in the Part 33 plan ("problem-done-<key>"), migrated once. */
export const OLD_KEY_PREFIX = 'problem-done-';

export type How = 'self' | 'leetcode' | 'gfg' | 'gfg-import';

export interface SolvedEntry {
  /** ISO timestamp of when it was marked done. */
  doneAt: string;
  /** Local date "YYYY-MM-DD" (the student's own timezone); null for gfg-import (not on the streak). */
  day: string | null;
  how: How;
}

export interface ProgressData {
  version: 1;
  solved: Record<string, SolvedEntry>;
  leetcodeUsername?: string;
  gfgUsername?: string;
  /** The GFG username whose first sync (the "gfg-import") is done; a new username imports again. */
  gfgImportedFor?: string;
  displayName?: string;
  /** Last sync attempt, used for the timeout between automatic retries. */
  syncedAt?: number;
  /** Last complete sync; kept separate from attempts, which can fail. */
  lastSuccessfulSyncAt?: number;
}

export const HOWS: readonly How[] = ['self', 'leetcode', 'gfg', 'gfg-import'];

export function emptyProgress(): ProgressData {
  return { version: 1, solved: {} };
}

// ---------------------------------------------------------------- keys and dates

export { canonicalId, slugify };

/**
 * Phases 120–123 keyed solves by row: `${class.id}::${slugify(name)}`, so a problem listed in two
 * classes counted twice. Only used to migrate those keys to canonicalId (Phase 124).
 */
export function legacyKey(classId: string, name: string): string {
  return `${classId}::${slugify(name)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar date of a moment, "YYYY-MM-DD" (not UTC). */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The local date `delta` days after `day` (DST-safe: calendar arithmetic, not milliseconds). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return localDay(new Date(y, m - 1, d + delta));
}

// ---------------------------------------------------------------- pure updates

/** Marks a problem done at `now`. Never overwrites an earlier doneAt (the first solve wins). */
export function withDone(data: ProgressData, key: string, how: How, now: Date, day: string | null = localDay(now)): ProgressData {
  const old = data.solved[key];
  const entry: SolvedEntry = { doneAt: now.toISOString(), day: how === 'gfg-import' ? null : day, how };
  if (old && old.doneAt <= entry.doneAt) return data;
  return { ...data, solved: { ...data.solved, [key]: entry } };
}

export function withoutDone(data: ProgressData, key: string): ProgressData {
  if (!(key in data.solved)) return data;
  const solved = { ...data.solved };
  delete solved[key];
  return { ...data, solved };
}

// ---------------------------------------------------------------- counts

function registryKeys(registry: PracticeRegistry): Map<string, PracticeRegistry['classes'][number]['problems'][number]> {
  const out = new Map<string, PracticeRegistry['classes'][number]['problems'][number]>();
  for (const c of registry.classes) for (const p of c.problems) out.set(canonicalId(p), p);
  return out;
}

/** Solved problems that are on the sheet (a key the registry no longer has isn't counted). */
export function solvedCount(data: ProgressData, registry: PracticeRegistry): number {
  const keys = registryKeys(registry);
  return Object.keys(data.solved).filter((k) => keys.has(k)).length;
}

export function solvedByDifficulty(data: ProgressData, registry: PracticeRegistry): { easy: number; medium: number; hard: number } {
  const out = { easy: 0, medium: 0, hard: 0 };
  const keys = registryKeys(registry);
  for (const k of Object.keys(data.solved)) {
    const p = keys.get(k);
    if (p) out[p.difficulty] += 1;
  }
  return out;
}

/** Problems solved on each day of the last 365 days (today included); days without a date skipped. */
export function activityByDay(data: ProgressData, now: Date): Map<string, number> {
  const today = localDay(now);
  const first = addDays(today, -364);
  const out = new Map<string, number>();
  for (const e of Object.values(data.solved)) {
    if (!e.day || e.day < first || e.day > today) continue;
    out.set(e.day, (out.get(e.day) ?? 0) + 1);
  }
  return out;
}

/** The distinct days with at least one solve (any time), sorted. */
function solveDays(data: ProgressData): string[] {
  return [...new Set(Object.values(data.solved).flatMap((e) => (e.day ? [e.day] : [])))].sort();
}

/**
 * Consecutive days with ≥ 1 solve, ending today or yesterday (yesterday counts, so the streak
 * doesn't drop to 0 in the morning before today's first solve).
 */
export function currentStreak(data: ProgressData, now: Date): number {
  const days = new Set(solveDays(data));
  const today = localDay(now);
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export function maxStreak(data: ProgressData): number {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of solveDays(data)) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function activeDays(data: ProgressData): number {
  return solveDays(data).length;
}

// ---------------------------------------------------------------- export / import

export function exportJSON(data: ProgressData): string {
  return JSON.stringify(data, null, 2);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads progress JSON; null when it isn't a version-1 progress file. Bad entries are dropped. */
export function parseProgress(text: string): ProgressData | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.solved)) return null;
  const solved: Record<string, SolvedEntry> = {};
  for (const [k, v] of Object.entries(raw.solved)) {
    if (!isObj(v) || typeof v.doneAt !== 'string' || Number.isNaN(Date.parse(v.doneAt))) continue;
    if (!HOWS.includes(v.how as How)) continue;
    if (!(v.day === null || (typeof v.day === 'string' && DAY.test(v.day)))) continue;
    solved[k] = { doneAt: v.doneAt, day: v.day, how: v.how as How };
  }
  const out: ProgressData = { version: 1, solved };
  for (const f of ['leetcodeUsername', 'gfgUsername', 'gfgImportedFor', 'displayName'] as const) if (typeof raw[f] === 'string') out[f] = raw[f];
  if (typeof raw.syncedAt === 'number' && Number.isFinite(raw.syncedAt)) out.syncedAt = raw.syncedAt;
  if (typeof raw.lastSuccessfulSyncAt === 'number' && Number.isFinite(raw.lastSuccessfulSyncAt)) out.lastSuccessfulSyncAt = raw.lastSuccessfulSyncAt;
  return out;
}

/** How sure we are a problem was solved: a site's own record beats an import, beats a manual tick. */
const STRENGTH: Record<How, number> = { self: 0, 'gfg-import': 1, gfg: 2, leetcode: 2 };

/** Two records of one problem → one: the earliest doneAt, the strongest how, the earliest known day. */
export function mergeEntries(a: SolvedEntry, b: SolvedEntry): SolvedEntry {
  const days = [a.day, b.day].filter((d): d is string => d !== null).sort();
  return {
    doneAt: a.doneAt <= b.doneAt ? a.doneAt : b.doneAt,
    how: STRENGTH[b.how] > STRENGTH[a.how] ? b.how : a.how,
    day: days[0] ?? null,
  };
}

/** Merges two progress files: every key from both; a key in both → mergeEntries. */
export function mergeProgress(a: ProgressData, b: ProgressData): ProgressData {
  const solved = { ...a.solved };
  for (const [k, e] of Object.entries(b.solved)) {
    const old = solved[k];
    solved[k] = old ? mergeEntries(old, e) : e;
  }
  return {
    ...a,
    leetcodeUsername: a.leetcodeUsername ?? b.leetcodeUsername,
    gfgUsername: a.gfgUsername ?? b.gfgUsername,
    gfgImportedFor: a.gfgImportedFor ?? b.gfgImportedFor,
    displayName: a.displayName ?? b.displayName,
    solved,
  };
}

// ---------------------------------------------------------------- migration

/** True when progress still has Phase 120–123 row keys ("classId::name"). */
export function hasLegacyKeys(data: ProgressData): boolean {
  return Object.keys(data.solved).some((k) => k.includes('::'));
}

/**
 * Row keys → canonicalId (Phase 124). A problem ticked in two classes becomes one entry
 * (mergeEntries). Keys the registry doesn't know are kept as they are (never silently dropped).
 */
export function migrateKeys(data: ProgressData, registry: PracticeRegistry): ProgressData {
  if (!hasLegacyKeys(data)) return data;
  const toId = new Map<string, string>();
  for (const c of registry.classes) for (const p of c.problems) toId.set(legacyKey(c.id, p.name), canonicalId(p));
  const solved: Record<string, SolvedEntry> = {};
  for (const [k, e] of Object.entries(data.solved)) {
    const id = toId.get(k) ?? k;
    const old = solved[id];
    solved[id] = old ? mergeEntries(old, e) : e;
  }
  return { ...data, solved };
}

/**
 * Old Done marks → entries (how "self", day today). `oldList` is Phase 119's list of links (or
 * "classId::name"); `oldKeys` are "problem-done-<suffix>" keys. Marks the registry doesn't know are
 * dropped.
 */
export function migrateOld(data: ProgressData, oldList: readonly string[], oldKeys: readonly string[], registry: PracticeRegistry, now: Date): ProgressData {
  let out = data;
  const marks = new Set(oldList);
  const suffixes = new Set(oldKeys.map((k) => k.slice(OLD_KEY_PREFIX.length)));
  for (const c of registry.classes)
    for (const p of c.problems) {
      const key = canonicalId(p);
      const hit = (p.url && marks.has(p.url)) || marks.has(`${c.id}::${p.name}`) || suffixes.has(key) || suffixes.has(legacyKey(c.id, p.name)) || (p.url !== undefined && suffixes.has(p.url));
      if (hit) out = withDone(out, key, 'self', now);
    }
  return out;
}

// ---------------------------------------------------------------- accounts (Phase 127)

/**
 * Progress belongs to an account: the GFG and LeetCode usernames, lowercased ("" when blank).
 * Each account has its own store "dsa-progress-v1::<gfg>|<leetcode>"; the active account id is
 * saved in "dsa-progress-active". Switching usernames switches stores, so one student's numbers
 * never show under another's names. Manual ticks stay with the account they were made in.
 */
export const ACTIVE_KEY = 'dsa-progress-active';

export function accountId(gfg?: string, leetcode?: string): string {
  return `${(gfg ?? '').trim().toLowerCase()}|${(leetcode ?? '').trim().toLowerCase()}`;
}

export function storageKeyFor(id: string): string {
  return `${STORAGE_KEY}::${id}`;
}

/** Keeps only the manual ticks (auto-detected solves are found again by the next sync). */
export function onlySelf(data: ProgressData): ProgressData {
  const solved = Object.fromEntries(Object.entries(data.solved).filter(([, e]) => e.how === 'self'));
  const out: ProgressData = { ...data, solved };
  delete out.gfgImportedFor;
  delete out.syncedAt;
  delete out.lastSuccessfulSyncAt;
  return out;
}

// ---------------------------------------------------------------- the shared store

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let activeId: string | null = null;

function readActiveId(): string {
  try {
    return storage()?.getItem(ACTIVE_KEY) ?? accountId();
  } catch {
    return accountId();
  }
}

function save(data: ProgressData): void {
  try {
    storage()?.setItem(storageKeyFor(activeId ?? readActiveId()), JSON.stringify(data));
  } catch {
    // storage full or blocked: progress just isn't remembered
  }
}

function readAccount(id: string): ProgressData {
  const raw = storage()?.getItem(storageKeyFor(id)) ?? null;
  return (raw && parseProgress(raw)) || emptyProgress();
}

function loadFromStorage(): ProgressData {
  const ls = storage();
  if (!ls) return emptyProgress();
  let data: ProgressData = emptyProgress();
  try {
    // Phase 127: the one store of Phases 120–126 → the account of its usernames. Auto-detected
    // entries are dropped (the next sync finds them again); manual ticks are kept.
    const single = ls.getItem(STORAGE_KEY);
    if (single !== null && ls.getItem(ACTIVE_KEY) === null) {
      const old = parseProgress(single);
      const id = accountId(old?.gfgUsername, old?.leetcodeUsername);
      if (old) ls.setItem(storageKeyFor(id), JSON.stringify(onlySelf(old)));
      ls.setItem(ACTIVE_KEY, id);
    }
    if (single !== null) ls.removeItem(STORAGE_KEY);
    activeId = readActiveId();
    data = readAccount(activeId);
    // Phase 124: row keys → one key per problem
    if (hasLegacyKeys(data)) {
      const reg = loadRegistry();
      if (reg.ok) {
        data = migrateKeys(data, reg.registry);
        save(data);
      }
    }
    // one-time migration of older Done marks
    const oldRaw = ls.getItem(OLD_DONE_KEY);
    const oldKeys: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k?.startsWith(OLD_KEY_PREFIX)) oldKeys.push(k);
    }
    if (oldRaw !== null || oldKeys.length) {
      let list: string[] = [];
      try {
        const parsed: unknown = oldRaw ? JSON.parse(oldRaw) : [];
        if (Array.isArray(parsed)) list = parsed.filter((x): x is string => typeof x === 'string');
      } catch {
        // unreadable old marks: nothing to migrate
      }
      const reg = loadRegistry();
      if (reg.ok) data = migrateOld(data, list, oldKeys, reg.registry, new Date());
      save(data);
      ls.removeItem(OLD_DONE_KEY);
      for (const k of oldKeys) ls.removeItem(k);
    }
  } catch {
    // ignore: start from what we have
  }
  return data;
}

const EMPTY = emptyProgress();
let state: ProgressData | null = null;
const listeners = new Set<() => void>();

function current(): ProgressData {
  state ??= loadFromStorage();
  return state;
}

function notify(): void {
  listeners.forEach((l) => l());
}

function set(next: ProgressData): void {
  if (next === state) return;
  state = next;
  save(next);
  notify();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  // another tab changed this account's progress, or switched account
  const onStorage = (e: StorageEvent) => {
    if (e.key === ACTIVE_KEY || (activeId !== null && e.key === storageKeyFor(activeId))) {
      state = null;
      activeId = null;
      l();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function getProgress(): ProgressData {
  return current();
}

/** The active account's id ("<gfg>|<leetcode>", lowercased). */
export function activeAccount(): string {
  current();
  return activeId ?? accountId();
}

/**
 * Saves usernames. Different usernames switch to that account's own store (created empty if new);
 * the same ones (any case) only update how they are written. Returns true when the account changed.
 */
export function switchAccount(gfg: string | undefined, leetcode: string | undefined): boolean {
  const now = current();
  const id = accountId(gfg, leetcode);
  const withNames = (d: ProgressData): ProgressData => {
    const out = { ...d };
    if (gfg?.trim()) out.gfgUsername = gfg.trim();
    else delete out.gfgUsername;
    if (leetcode?.trim()) out.leetcodeUsername = leetcode.trim();
    else delete out.leetcodeUsername;
    return out;
  };
  if (id === activeAccount()) {
    set(withNames(now));
    return false;
  }
  activeId = id;
  try {
    storage()?.setItem(ACTIVE_KEY, id);
  } catch {
    // not remembered: the next visit opens the previous account
  }
  let next: ProgressData;
  try {
    next = readAccount(id);
  } catch {
    next = emptyProgress();
  }
  state = withNames(next);
  save(state);
  notify();
  return true;
}


/** "Synced as anahadh · AnahadhBirdh — 23:10" (local time), or null before the first sync. */
export function syncedLine(d: ProgressData): string | null {
  if (!d.lastSuccessfulSyncAt || (!d.gfgUsername && !d.leetcodeUsername)) return null;
  const t = new Date(d.lastSuccessfulSyncAt);
  const names = [d.gfgUsername, d.leetcodeUsername].filter(Boolean).join(' · ');
  return `Synced as ${names} — ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}

/** Clears this account's GFG / LeetCode entries (manual ticks stay); the caller then resyncs. */
export function resetAutoDetected(): void {
  set(onlySelf(current()));
}

export function markDone(key: string, how: How = 'self', now: Date = new Date(), day?: string | null): void {
  set(withDone(current(), key, how, now, day === undefined ? localDay(now) : day));
}

export function markUndone(key: string): void {
  set(withoutDone(current(), key));
}

export function isDone(key: string): boolean {
  return key in current().solved;
}

export function updateProgress(fn: (d: ProgressData) => ProgressData): void {
  set(fn(current()));
}

/** Imports a progress file, merged into the current account's progress. false: not a progress file. */
export function importJSON(text: string): boolean {
  let parsed = parseProgress(text);
  if (!parsed) return false;
  const reg = loadRegistry();
  if (reg.ok) parsed = migrateKeys(parsed, reg.registry);
  // the file's usernames don't switch the account: its solves join the one open now
  const cur = current();
  set({ ...mergeProgress(cur, parsed), gfgUsername: cur.gfgUsername, leetcodeUsername: cur.leetcodeUsername, gfgImportedFor: cur.gfgImportedFor });
  return true;
}

/** For tests: forget the in-memory copy (the next read loads from localStorage again). */
export function resetProgressCache(): void {
  state = null;
  activeId = null;
}

/** The current account's progress, re-rendering when it changes (in this tab or another). */
export function useProgress(): ProgressData {
  return useSyncExternalStore(subscribe, current, () => EMPTY);
}
