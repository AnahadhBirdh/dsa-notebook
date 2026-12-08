import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadRegistry } from '../lib/registry';
import {
  activeDays,
  activityByDay,
  addDays,
  currentStreak,
  emptyProgress,
  exportJSON,
  getProgress,
  importJSON,
  localDay,
  markDone,
  markUndone,
  maxStreak,
  mergeProgress,
  migrateOld,
  OLD_DONE_KEY,
  parseProgress,
  canonicalId,
  legacyKey,
  migrateKeys,
  mergeEntries,
  resetProgressCache,
  slugify,
  solvedByDifficulty,
  solvedCount,
  STORAGE_KEY,
  ACTIVE_KEY,
  activeAccount,
  resetAutoDetected,
  storageKeyFor,
  switchAccount,
  syncedLine,
  withDone,
  withoutDone,
  type ProgressData,
} from './store';

const reg = (() => {
  const r = loadRegistry();
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.registry;
})();

/** Local time (the student's timezone), like the app. */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);
const solveOn = (data: ProgressData, key: string, when: Date) => withDone(data, key, 'self', when);

describe('keys and dates', () => {
  it('slugify, canonicalId and the old row keys', () => {
    expect(slugify('Count Odd and Even')).toBe('count-odd-and-even');
    expect(slugify('G.F Series')).toBe('g-f-series');
    expect(slugify('  REC_CMPL1 ')).toBe('rec-cmpl1');
    expect(legacyKey('prev-class-12-c-to-c-2', 'Count Odd and Even')).toBe('prev-class-12-c-to-c-2::count-odd-and-even');
    const pn = (url: string) => ({ name: 'Prime Number', type: 'classwork', difficulty: 'easy', platform: '', url }) as const;
    expect(canonicalId(pn('https://www.geeksforgeeks.org/problems/prime-number2314/1'))).toBe('gfg:prime-number2314');
    expect(canonicalId(pn('https://www.geeksforgeeks.org/problems/Prime-Number2314/1/?page=1'))).toBe('gfg:prime-number2314');
    expect(canonicalId(pn('https://leetcode.com/problems/bulb-switcher/description/'))).toBe('leetcode:bulb-switcher');
    expect(canonicalId(pn('https://www.hackerrank.com/challenges/print-the-elements-of-a-linked-list/problem?isFullScreen=true'))).toBe('hackerrank:print-the-elements-of-a-linked-list');
    expect(canonicalId({ name: 'Sum Of Digits', type: 'classwork', difficulty: 'easy', platform: '' })).toBe('other:sum-of-digits');
  });

  it('localDay is the local date, not UTC', () => {
    expect(localDay(at(2026, 12, 7, 23, 59))).toBe('2026-12-07');
    expect(localDay(at(2026, 12, 8, 0, 1))).toBe('2026-12-08');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('streak maths', () => {
  const now = at(2026, 12, 7, 15);

  it('empty: streak 0, max 0, no active days', () => {
    const d = emptyProgress();
    expect(currentStreak(d, now)).toBe(0);
    expect(maxStreak(d)).toBe(0);
    expect(activeDays(d)).toBe(0);
    expect(activityByDay(d, now).size).toBe(0);
  });

  it('solved today only: streak 1', () => {
    const d = solveOn(emptyProgress(), 'a', at(2026, 12, 7, 9));
    expect(currentStreak(d, now)).toBe(1);
    expect(maxStreak(d)).toBe(1);
  });

  it('a gap yesterday breaks the streak', () => {
    let d = solveOn(emptyProgress(), 'a', at(2026, 12, 5));
    d = solveOn(d, 'b', at(2026, 12, 7));
    expect(currentStreak(d, now)).toBe(1);
    expect(maxStreak(d)).toBe(1);
    expect(activeDays(d)).toBe(2);
  });

  it('a streak ending yesterday still counts (nothing solved yet today)', () => {
    let d = solveOn(emptyProgress(), 'a', at(2026, 12, 4));
    d = solveOn(d, 'b', at(2026, 12, 5));
    d = solveOn(d, 'c', at(2026, 12, 6));
    expect(currentStreak(d, now)).toBe(3);
    // two days ago is too late
    expect(currentStreak(d, at(2026, 12, 8, 10))).toBe(0);
  });

  it('3 solves on one day count as 1 day', () => {
    let d = solveOn(emptyProgress(), 'a', at(2026, 12, 7, 8));
    d = solveOn(d, 'b', at(2026, 12, 7, 12));
    d = solveOn(d, 'c', at(2026, 12, 7, 20));
    expect(currentStreak(d, now)).toBe(1);
    expect(activeDays(d)).toBe(1);
    expect(activityByDay(d, now).get('2026-12-07')).toBe(3);
  });

  it('23:59 and 00:01 local are two days in a row', () => {
    let d = solveOn(emptyProgress(), 'a', at(2026, 12, 6, 23, 59));
    d = solveOn(d, 'b', at(2026, 12, 7, 0, 1));
    expect(Object.values(d.solved).map((e) => e.day)).toEqual(['2026-12-06', '2026-12-07']);
    expect(currentStreak(d, at(2026, 12, 7, 0, 2))).toBe(2);
  });

  it('max streak finds the longest run, across months', () => {
    let d = emptyProgress();
    for (const day of [28, 29, 30]) d = solveOn(d, `n${day}`, at(2026, 11, day));
    d = solveOn(d, 'd1', at(2026, 12, 1));
    d = solveOn(d, 'd5', at(2026, 12, 5));
    expect(maxStreak(d)).toBe(4);
  });

  it('gfg-import solves count but are not on the heatmap or streak', () => {
    const d = withDone(emptyProgress(), canonicalId(reg.classes[1]!.problems[0]!), 'gfg-import', now);
    expect(Object.values(d.solved)[0]!.day).toBeNull();
    expect(currentStreak(d, now)).toBe(0);
    expect(activityByDay(d, now).size).toBe(0);
    expect(solvedCount(d, reg)).toBe(1);
  });

  it('activity covers exactly the last 365 days', () => {
    let d = solveOn(emptyProgress(), 'old', new Date(2025, 11, 7, 12)); // 365 days ago: out
    d = solveOn(d, 'edge', new Date(2025, 11, 8, 12)); // 364 days ago: in
    expect([...activityByDay(d, now).keys()]).toEqual(['2025-12-08']);
  });
});

describe('updates, counts, import', () => {
  it('never overwrites an earlier doneAt; undo removes', () => {
    let d = solveOn(emptyProgress(), 'a', at(2026, 12, 1));
    d = withDone(d, 'a', 'leetcode', at(2026, 12, 5));
    expect(d.solved.a).toMatchObject({ day: '2026-12-01', how: 'self' });
    d = withDone(d, 'a', 'leetcode', at(2026, 11, 20));
    expect(d.solved.a).toMatchObject({ day: '2026-11-20', how: 'leetcode' });
    expect(withoutDone(d, 'a').solved).toEqual({});
  });

  it('counts only registry problems, by registry difficulty', () => {
    const c = reg.classes.find((x) => x.problems.length >= 2)!;
    let d = solveOn(emptyProgress(), canonicalId(c.problems[0]!), at(2026, 12, 7));
    d = solveOn(d, canonicalId(c.problems[1]!), at(2026, 12, 7));
    d = solveOn(d, 'not-a-class::ghost', at(2026, 12, 7));
    expect(solvedCount(d, reg)).toBe(2);
    const by = solvedByDifficulty(d, reg);
    expect(by.easy + by.medium + by.hard).toBe(2);
  });

  it('export → import round trip; merge keeps the earliest doneAt', () => {
    let a = solveOn(emptyProgress(), 'x', at(2026, 12, 5));
    a = { ...a, leetcodeUsername: 'someone' };
    expect(parseProgress(exportJSON(a))).toEqual(a);
    const b = solveOn(solveOn(emptyProgress(), 'x', at(2026, 12, 1)), 'y', at(2026, 12, 2));
    const m = mergeProgress(a, b);
    expect(m.solved.x!.day).toBe('2026-12-01');
    expect(Object.keys(m.solved).sort()).toEqual(['x', 'y']);
    expect(m.leetcodeUsername).toBe('someone');
  });

  it('import rejects files that are not progress, and drops bad entries', () => {
    expect(parseProgress('nope')).toBeNull();
    expect(parseProgress('{"version":2,"solved":{}}')).toBeNull();
    const p = parseProgress(JSON.stringify({ version: 1, solved: { ok: { doneAt: '2026-12-07T10:00:00.000Z', day: '2026-12-07', how: 'self' }, bad: { doneAt: 'x', day: null, how: 'self' }, bad2: { doneAt: '2026-12-07T10:00:00.000Z', day: '7 Dec', how: 'self' } } }));
    expect(Object.keys(p!.solved)).toEqual(['ok']);
  });

  it('migrates Phase 119 Done marks (links) to class keys', () => {
    const c = reg.classes.find((x) => x.problems.some((p) => p.url))!;
    const p = c.problems.find((x) => x.url)!;
    const d = migrateOld(emptyProgress(), [p.url!], [], reg, at(2026, 12, 7));
    expect(d.solved[canonicalId(p)]).toMatchObject({ how: 'self', day: '2026-12-07' });
  });
});

describe('the shared store (localStorage)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetProgressCache();
  });

  function fakeWindow(initial: Record<string, string>) {
    const m = new Map(Object.entries(initial));
    const localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    };
    vi.stubGlobal('window', { localStorage, addEventListener() {}, removeEventListener() {} });
    return m;
  }

  it('migrates old keys once, deletes them, then saves every change', () => {
    const c = reg.classes.find((x) => x.problems.length > 0)!;
    const p = c.problems[0]!;
    const key = canonicalId(p);
    const m = fakeWindow({ [OLD_DONE_KEY]: JSON.stringify([p.url]), [`problem-done-${key}`]: '1' });
    resetProgressCache();
    expect(getProgress().solved[key]?.how).toBe('self');
    expect(m.has(OLD_DONE_KEY)).toBe(false);
    expect([...m.keys()].some((k) => k.startsWith('problem-done-'))).toBe(false);
    markUndone(key);
    const own = storageKeyFor('|');
    expect(JSON.parse(m.get(own)!).solved).toEqual({});
    markDone(key);
    expect(Object.keys(JSON.parse(m.get(own)!).solved)).toEqual([key]);
    expect(importJSON('not json')).toBe(false);
  });

  // Phase 127: progress belongs to the usernames
  it('the one store of Phases 120–126 becomes its account: auto-detected dropped, own ticks kept', () => {
    const m = fakeWindow({
      [STORAGE_KEY]: JSON.stringify({
        version: 1,
        gfgUsername: 'akashwakfij6',
        leetcodeUsername: 'Akash_7890',
        gfgImportedFor: 'akashwakfij6',
        solved: {
          'gfg:a': { doneAt: '2026-12-01T10:00:00.000Z', day: null, how: 'gfg-import' },
          'leetcode:b': { doneAt: '2026-12-01T10:00:00.000Z', day: '2026-12-01', how: 'leetcode' },
          'interviewbit:c': { doneAt: '2026-12-02T10:00:00.000Z', day: '2026-12-02', how: 'self' },
        },
      }),
    });
    expect(Object.keys(getProgress().solved)).toEqual(['interviewbit:c']);
    expect(activeAccount()).toBe('akashwakfij6|akash_7890');
    expect(m.get(ACTIVE_KEY)).toBe('akashwakfij6|akash_7890');
    expect(m.has(STORAGE_KEY)).toBe(false);
    expect(getProgress().gfgImportedFor).toBeUndefined();
  });

  it('A → B → A: each account keeps its own numbers; ticks stay where they were made', () => {
    const m = fakeWindow({});
    expect(switchAccount('anahadh', 'AnahadhBirdh')).toBe(true);
    markDone('gfg:prime-number2314', 'gfg', new Date(2026, 1, 18, 12), '2026-02-18');
    markDone('interviewbit:loopcmpl', 'self');
    expect(solvedCount(getProgress(), reg)).toBe(2);

    expect(switchAccount('akashwakfij6', 'Akash_7890')).toBe(true);
    expect(getProgress().solved).toEqual({});
    expect(getProgress()).toMatchObject({ gfgUsername: 'akashwakfij6', leetcodeUsername: 'Akash_7890' });
    for (const k of ['gfg:number-of-factors1435', 'leetcode:bulb-switcher', 'leetcode:two-sum-not-on-sheet']) markDone(k, 'leetcode');
    expect(solvedCount(getProgress(), reg)).toBe(2);

    expect(switchAccount('ANAHADH', 'anahadhbirdh')).toBe(true);
    expect(Object.keys(getProgress().solved).sort()).toEqual(['gfg:prime-number2314', 'interviewbit:loopcmpl']);
    expect(solvedCount(getProgress(), reg)).toBe(2);
    // same usernames, other case: same account, names updated
    expect(switchAccount('anahadh', 'AnahadhBirdh')).toBe(false);
    expect(getProgress().gfgUsername).toBe('anahadh');
    expect(m.get(ACTIVE_KEY)).toBe('anahadh|anahadhbirdh');
    expect(m.has(storageKeyFor('akashwakfij6|akash_7890'))).toBe(true);

    // a reload reads the active account
    resetProgressCache();
    expect(Object.keys(getProgress().solved).length).toBe(2);

    // reset auto-detected: own ticks stay
    resetAutoDetected();
    expect(Object.keys(getProgress().solved)).toEqual(['interviewbit:loopcmpl']);
  });

  it('the synced line', () => {
    expect(syncedLine({ ...emptyProgress(), gfgUsername: 'anahadh', leetcodeUsername: 'AnahadhBirdh', lastSuccessfulSyncAt: new Date(2026, 11, 7, 23, 10).getTime() })).toBe('Synced as anahadh · AnahadhBirdh — 23:10');
    expect(syncedLine({ ...emptyProgress(), leetcodeUsername: 'x', lastSuccessfulSyncAt: new Date(2026, 11, 7, 9, 5).getTime() })).toBe('Synced as x — 09:05');
    expect(syncedLine(emptyProgress())).toBeNull();
    expect(syncedLine({ ...emptyProgress(), gfgUsername: 'x', syncedAt: 1000 })).toBeNull();
  });
});

describe('Phase 124: each problem counted once', () => {
  const rows = reg.classes.flatMap((c) => c.problems.map((p) => ({ c, p })));
  const prime = rows.filter(({ p }) => p.url?.includes('/problems/prime-number2314'));

  it('the same link in two classes is one problem: solved 1, both rows done, both classes move', () => {
    expect(prime.map(({ c }) => c.id)).toEqual(['prev-class-1-intro-to-datastructures-algorithms-and-optimisations', 'prev-class-10-loops-3']);
    const d = withDone(emptyProgress(), canonicalId(prime[0]!.p), 'gfg-import', new Date(2026, 11, 7));
    expect(solvedCount(d, reg)).toBe(1);
    const by = solvedByDifficulty(d, reg);
    expect(by.easy + by.medium + by.hard).toBe(1);
    for (const { c, p } of prime) {
      expect(canonicalId(p) in d.solved).toBe(true);
      expect(c.problems.filter((x) => canonicalId(x) in d.solved).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('migrates row keys to canonical ids, merging duplicates (earliest doneAt, strongest how)', () => {
    const [a, b] = prime;
    const old: ProgressData = {
      version: 1,
      solved: {
        [legacyKey(a!.c.id, a!.p.name)]: { doneAt: '2026-12-05T10:00:00.000Z', day: '2026-12-05', how: 'self' },
        [legacyKey(b!.c.id, b!.p.name)]: { doneAt: '2026-12-07T10:00:00.000Z', day: null, how: 'gfg-import' },
        'not-on-the-sheet::x': { doneAt: '2026-12-01T10:00:00.000Z', day: '2026-12-01', how: 'self' },
      },
    };
    const m = migrateKeys(old, reg);
    expect(m.solved).toEqual({
      'gfg:prime-number2314': { doneAt: '2026-12-05T10:00:00.000Z', day: '2026-12-05', how: 'gfg-import' },
      'not-on-the-sheet::x': { doneAt: '2026-12-01T10:00:00.000Z', day: '2026-12-01', how: 'self' },
    });
    expect(migrateKeys(m, reg)).toEqual(m);
    expect(mergeEntries({ doneAt: 'b', day: null, how: 'leetcode' }, { doneAt: 'a', day: '2026-01-01', how: 'self' })).toEqual({ doneAt: 'a', day: '2026-01-01', how: 'leetcode' });
  });

  it('every sheet row has a canonical id; 504 unique problems', () => {
    const ids = new Set(rows.map(({ p }) => canonicalId(p)));
    expect(ids.size).toBe(504);
    expect([...ids].filter((id) => id.startsWith('other:'))).toEqual([]);
  });
});
