import { describe, expect, it } from 'vitest';
import { loadRegistry, canonicalId } from '../lib/registry';
import { CHAPTERS, chapterOf } from './chapters';
import { indexSheet, parseBoard, parseOldBoard, rankBoard, statsOf, type Board } from './board';

const reg = loadRegistry();
if (!reg.ok) throw new Error('registry');
const registry = reg.registry;
const sheet = indexSheet(registry);
const byDiff = (d: 'easy' | 'medium' | 'hard') => [...sheet.byKey.values()].filter((e) => e.difficulty === d).map((e) => e.key);
const [e1, e2, e3] = byDiff('easy');
const [m1, m2] = byDiff('medium');
const [h1] = byDiff('hard');
const now = new Date(2026, 11, 9, 15, 0); // Wed 9 Dec 2026, local
const steps = new Map([['class-00', 4], ['class-01', 2]]);
const person = (key: string, name: string, problems: { id: string; day: string | null }[], isYou = false, lessons: Record<string, number> = {}) => ({ key, name, isYou, problems, lessons });

describe('chapters', () => {
  it('puts every sheet class in one of the 25 chapters, on the right line', () => {
    expect(CHAPTERS).toHaveLength(25);
    for (const c of registry.classes) expect(chapterOf(c).line).toBe(c.batch);
    expect(chapterOf({ title: 'Class 20 : 2D Mat 2', batch: 'prev' }).name).toBe('2D Matrix');
    expect(chapterOf({ title: 'Class 9 : Adv Deque 1', batch: 'curr' }).name).toBe('Queues');
    expect(chapterOf({ title: 'Class 21 : BT Problems 1', batch: 'curr' }).name).toBe('BT Problems');
    expect(chapterOf({ title: 'Class 12 : C to C++ 2', batch: 'prev' }).name).toBe('Basics');
  });
  it('counts each problem once, however many classes list it', () => {
    const unique = new Set(registry.classes.flatMap((c) => c.problems.map(canonicalId)));
    expect(sheet.totals.all).toBe(unique.size);
    expect(sheet.chapters.reduce((n, g) => n + g.keys.length, 0)).toBe(unique.size);
  });
});

describe('statsOf', () => {
  it('scores easy×1 + medium×3 + hard×6, ignores ids not on the sheet and duplicates', () => {
    const s = statsOf([{ id: e1!, day: '2026-12-09' }, { id: m1!, day: '2026-12-08' }, { id: h1!, day: null }, { id: 'gfg:not-on-sheet', day: '2026-12-09' }, { id: e1!, day: '2026-12-01' }], {}, steps, sheet, now);
    expect(s).toMatchObject({ solved: 3, easy: 1, medium: 1, hard: 1, points: 10, streak: 2 });
    expect(s.last7).toEqual([0, 0, 0, 0, 0, 1, 1]);
  });
  it('a lesson counts as done only when every step was viewed', () => {
    expect(statsOf([], { 'class-00': 4, 'class-01': 1 }, steps, sheet, now).lessonsDone).toBe(1);
  });
  it('this week starts on Monday; undated solves never count in a period', () => {
    const s = statsOf([{ id: e1!, day: '2026-12-07' }, { id: e2!, day: '2026-12-06' }, { id: e3!, day: null }], {}, steps, sheet, now, { period: 'week' });
    expect(s.solved).toBe(1);
    expect(statsOf([{ id: e1!, day: '2026-12-01' }, { id: e2!, day: '2026-11-30' }], {}, steps, sheet, now, { period: 'month' }).solved).toBe(1);
  });
});

describe('rankBoard', () => {
  const board: Board = {
    batch: '25B', members: 5, sharing: true, detailed: true,
    people: [
      person('a', 'Asha', [{ id: h1!, day: '2026-12-09' }]),                          // 6 pts, solved this week
      person('b', 'Bilal', [{ id: m1!, day: '2026-11-01' }, { id: m2!, day: '2026-11-02' }]), // 6 pts, 2 solved
      person('c', 'Chen', [{ id: e1!, day: null }], true),                             // 1 pt
      person('d', 'Dev', [{ id: e2!, day: '2026-11-01' }]),                            // 1 pt
    ],
  };
  it('orders by points, then solved; equal score and solved share a position', () => {
    const r = rankBoard(board, sheet, steps, now);
    expect(r.map((x) => [x.person.name, x.score, x.position])).toEqual([['Bilal', 6, 1], ['Asha', 6, 2], ['Chen', 1, 3], ['Dev', 1, 3]]);
  });
  it('the move is the rank change since 7 days ago', () => {
    const r = rankBoard(board, sheet, steps, now);
    expect(r.find((x) => x.person.name === 'Asha')?.move).toBe(2); // 0 pts a week ago → 4th, now 2nd
    expect(r.find((x) => x.person.name === 'Bilal')?.move).toBe(0);
  });
  it('the semester filter only counts problems listed on that line', () => {
    const r = rankBoard(board, sheet, steps, now, 'all', 'curr');
    for (const x of r) expect(x.score).toBeLessThanOrEqual(rankBoard(board, sheet, steps, now).find((y) => y.person.key === x.person.key)!.score);
  });
});

describe('parse', () => {
  it('reads my_batch_board and drops malformed rows', () => {
    const b = parseBoard({ batch: '25B', members: 3, sharing: true, people: [
      { key: 'k1', name: ' Asha ', is_you: true, problems: [{ id: 'x', day: '2026-12-01' }, { id: 'y', day: 'bad' }, 5], lessons: { 'class-00': 3, bad: 'x' } },
      { key: 2, name: 'Nope', problems: [] },
    ] });
    expect(b?.people).toEqual([{ key: 'k1', name: 'Asha', isYou: true, problems: [{ id: 'x', day: '2026-12-01' }], lessons: { 'class-00': 3 }, avatar: null }]);
    // a photo path is kept only in its exact "<id>/avatar?v=<time>" form
    const id = '00000000-0000-4000-8000-000000000001';
    const photo = (avatar: unknown) => parseBoard({ people: [{ key: id, name: 'A', problems: [], lessons: {}, avatar }] })?.people[0]?.avatar;
    expect(photo(`${id}/avatar?v=123`)).toBe(`${id}/avatar?v=123`);
    expect(photo('https://evil.example/x.png')).toBeNull();
    expect(photo(undefined)).toBeNull();
    expect(parseBoard({ nope: true })).toBeNull();
  });
  it('falls back to the old answer: solved only, no points', () => {
    const b = parseOldBoard({ batch: '25B', sharing: false, entries: [{ name: 'A', solved: 4, is_you: false, position: 1 }] });
    expect(b?.detailed).toBe(false);
    const r = rankBoard(b!, sheet, steps, now);
    expect(r[0]).toMatchObject({ score: 4, move: null });
  });
});
