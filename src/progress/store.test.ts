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
  problemKey,
  resetProgressCache,
  slugify,
  solvedByDifficulty,
  solvedCount,
  STORAGE_KEY,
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
  it('slugify and problemKey', () => {
    expect(slugify('Count Odd and Even')).toBe('count-odd-and-even');
    expect(slugify('G.F Series')).toBe('g-f-series');
    expect(slugify('  REC_CMPL1 ')).toBe('rec-cmpl1');
    expect(problemKey('prev-class-12-c-to-c-2', 'Count Odd and Even')).toBe('prev-class-12-c-to-c-2::count-odd-and-even');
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
    const d = withDone(emptyProgress(), problemKey(reg.classes[1]!.id, reg.classes[1]!.problems[0]!.name), 'gfg-import', now);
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
    let d = solveOn(emptyProgress(), problemKey(c.id, c.problems[0]!.name), at(2026, 12, 7));
    d = solveOn(d, problemKey(c.id, c.problems[1]!.name), at(2026, 12, 7));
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
    expect(d.solved[problemKey(c.id, p.name)]).toMatchObject({ how: 'self', day: '2026-12-07' });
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
    const key = problemKey(c.id, p.name);
    const m = fakeWindow({ [OLD_DONE_KEY]: JSON.stringify([p.url]), [`problem-done-${key}`]: '1' });
    resetProgressCache();
    expect(getProgress().solved[key]?.how).toBe('self');
    expect(m.has(OLD_DONE_KEY)).toBe(false);
    expect([...m.keys()].some((k) => k.startsWith('problem-done-'))).toBe(false);
    markUndone(key);
    expect(JSON.parse(m.get(STORAGE_KEY)!).solved).toEqual({});
    markDone(key);
    expect(Object.keys(JSON.parse(m.get(STORAGE_KEY)!).solved)).toEqual([key]);
    expect(importJSON('not json')).toBe(false);
  });
});
