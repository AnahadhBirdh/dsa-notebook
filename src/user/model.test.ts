import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, EMPTY, isDue, mergeUserData, newReview, parseUserData, reviewed, setMark, stepKey, stillUnclear, today, type Note, type UserData } from './model';
import { loadUserData, saveUserData, USER_KEY } from './storage';

const note = (id: string, updatedAt: string, extra: Partial<Note> = {}): Note => ({
  id, body: `body ${id}`, quotes: [], tags: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt, ...extra,
});

describe('review schedule: 1 → 3 → 7 → 14 → 30 days', () => {
  const day = '2026-12-03';
  it('a new review is due tomorrow', () => {
    expect(newReview('revise', day)).toEqual({ reason: 'revise', due: '2026-12-04', intervalDays: 1, history: [] });
  });
  it('"Reviewed ✓" moves along the sequence, then stays at 30', () => {
    let r = newReview('important', day);
    const dues: string[] = [];
    for (let k = 0; k < 6; k++) {
      r = reviewed(r, day);
      dues.push(`${r.intervalDays}:${r.due}`);
    }
    expect(dues).toEqual(['3:2026-12-06', '7:2026-12-10', '14:2026-12-17', '30:2027-01-02', '30:2027-01-02', '30:2027-01-02']);
    expect(r.history).toHaveLength(6);
  });
  it('"Still unclear" goes back to 1 day', () => {
    const r = stillUnclear(reviewed(reviewed(newReview('doubt', day), day), day), day);
    expect(r).toMatchObject({ intervalDays: 1, due: '2026-12-04' });
  });
  it('due today or earlier', () => {
    expect(isDue(newReview('revise', day), day)).toBe(false);
    expect(isDue(newReview('revise', day), addDays(day, 1))).toBe(true);
  });
  it('dates across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(today(new Date(2026, 1, 3))).toBe('2026-02-03');
  });
});

describe('keys use the step id, never its number', () => {
  it('a note keeps its step when steps are inserted before it', () => {
    // The lesson changes: a new step is added at the start, so "opt-6" moves from step 20 to 21.
    const key = stepKey('class-01', 'opt-6');
    const before = ['a', 'b', 'opt-6'];
    const after = ['new', 'a', 'b', 'opt-6'];
    const find = (ids: string[]) => ids.findIndex((id) => stepKey('class-01', id) === key) + 1;
    expect(find(before)).toBe(3);
    expect(find(after)).toBe(4); // the number changed, the key still finds it
    expect(key).toBe('class-01/opt-6');
  });
});

describe('import: newer updatedAt wins, nothing deleted', () => {
  const here: UserData = {
    ...EMPTY,
    notes: [note('a', '2026-12-01T10:00:00.000Z'), note('b', '2026-12-03T10:00:00.000Z', { body: 'mine is newer' })],
    marks: { 'class-01/x': { bookmarked: true } },
  };
  const backup: UserData = {
    ...EMPTY,
    notes: [note('a', '2026-12-02T10:00:00.000Z', { body: 'backup is newer' }), note('b', '2026-12-02T10:00:00.000Z', { body: 'older' }), note('c', '2026-11-01T00:00:00.000Z')],
    marks: { 'class-01/x': { bookmarked: false, review: newReview('doubt', '2026-12-01') }, 'class-03/y': { bookmarked: true } },
  };
  it('merges', () => {
    const { data, added, updated } = mergeUserData(here, backup);
    const body = (id: string) => data.notes.find((n) => n.id === id)?.body;
    expect(body('a')).toBe('backup is newer');
    expect(body('b')).toBe('mine is newer');
    expect(body('c')).toBe('body c');
    expect(data.notes).toHaveLength(3);
    expect([added, updated]).toEqual([1, 1]);
    expect(data.marks['class-01/x']).toMatchObject({ bookmarked: true, review: { reason: 'doubt' } });
    expect(data.marks['class-03/y']?.bookmarked).toBe(true);
  });
  it('a broken backup is refused, not half-read', () => {
    expect(parseUserData({ version: 2 })).toBeNull();
    expect(parseUserData({ version: 1, notes: [{ id: 'x' }, note('ok', '2026-01-01')] })?.notes.map((n) => n.id)).toEqual(['ok']);
  });
  it('empty marks are dropped', () => {
    const d = setMark(setMark(EMPTY, 'k', (m) => ({ ...m, bookmarked: true })), 'k', (m) => ({ ...m, bookmarked: false }));
    expect(d.marks).toEqual({});
  });
});

describe('storage never crashes', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('round-trips, and reports a full storage', () => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => map.set(k, v) });
    const data = { ...EMPTY, notes: [note('a', '2026-12-01')] };
    expect(saveUserData(data)).toBe('ok');
    expect(map.has(USER_KEY)).toBe(true);
    expect(loadUserData().notes[0]?.id).toBe('a');
    vi.stubGlobal('localStorage', {
      getItem: () => '{broken',
      setItem: () => {
        throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      },
    });
    expect(loadUserData()).toEqual(EMPTY);
    expect(saveUserData(data)).toBe('full');
  });
});
