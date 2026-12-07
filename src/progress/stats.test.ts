import { describe, expect, it } from 'vitest';
import { loadRegistry } from '../lib/registry';
import { badges, cellLabel, countBreakdown, totals, undetectedLeetCode, MIN_LABEL_GAP, MONTHS, sheetProblems, classProgress, classesComplete, heatmap, recentSolves, shadeOf, thisWeek, timeAgo } from './stats';
import { combinedActivity } from './calendar';
import { emptyProgress, canonicalId, withDone, type ProgressData } from './store';

const reg = (() => {
  const r = loadRegistry();
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.registry;
})();
const now = new Date(2026, 11, 7, 15); // Monday 7 Dec 2026
const at = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h);

describe('My Progress numbers', () => {
  it('totals come from the registry (each problem once)', () => {
    const t = totals(reg);
    expect(t.easy + t.medium + t.hard).toBe(t.all);
    // 528 rows, 504 problems: some are listed in two or three classes (one problem, one count)
    expect(t.all).toBe(504);
  });

  it('this week: Monday to today, local', () => {
    let d = withDone(emptyProgress(), 'a', 'self', at(12, 6)); // Sunday: last week
    d = withDone(d, 'b', 'self', at(12, 7, 9));
    expect(thisWeek(d, now)).toBe(1);
    expect(thisWeek(d, new Date(2026, 11, 13, 12))).toBe(1); // Sunday 13 Dec still in the week of the 7th
  });

  it('heatmap (Phase 126): Sun..Sat rows, week of today − 364 to week of today, outside days not drawn', () => {
    let d: ProgressData = emptyProgress();
    for (let i = 0; i < 3; i++) d = withDone(d, `t${i}`, 'self', at(12, 7, 9 + i));
    d = withDone(d, 'old', 'self', at(1, 2));
    const h = heatmap(combinedActivity(d, {}), now);
    // today = Mon 7 Dec 2026; first day = Mon 8 Dec 2025, in the week starting Sun 7 Dec 2025
    expect(h.weeks).toHaveLength(53);
    expect(h.weeks.every((w) => w.length === 7)).toBe(true);
    expect(h.weeks[0]![0]).toMatchObject({ day: '2025-12-07', outside: true });
    expect(h.weeks[0]![1]).toMatchObject({ day: '2025-12-08', outside: false });
    expect(h.weeks.at(-1)!.map((c) => c.outside)).toEqual([false, false, true, true, true, true, true]);
    const today = h.weeks.flat().filter((c) => c.today);
    expect(today).toEqual([expect.objectContaining({ day: '2026-12-07', count: 3, shade: 2 })]);
    expect(h.total).toBe(4);
    expect([0, 1, 2, 3, 4, 5, 6, 40].map(shadeOf)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
    expect(cellLabel(today[0]!)).toBe('3 submissions on 7 Dec 2026');
    // one label per month, at the column whose week holds the 1st; evenly spaced (4–5 columns)
    expect(h.months.map((m) => m.label)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
    for (const m of h.months) {
      const firstOfMonth = h.weeks[m.week]!.find((c) => c.day.endsWith('-01'));
      expect(firstOfMonth?.day.slice(5, 7)).toBe(String(MONTHS.indexOf(m.label) + 1).padStart(2, '0'));
    }
    const gaps = h.months.slice(1).map((m, i) => m.week - h.months[i]!.week);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(5);
  });

  it('heatmap: 54 columns when the year spans 54 weeks; a label too close to the previous is skipped', () => {
    // today = Sat 2 Jan 2027; the first day (364 days before) = Sat 3 Jan 2026
    const h = heatmap(new Map(), new Date(2027, 0, 2, 12));
    expect(h.weeks[0]!.find((c) => !c.outside)!.day).toBe('2026-01-03');
    expect(h.weeks.at(-1)!.find((c) => c.today)!.day).toBe('2027-01-02');
    expect(h.weeks.length).toBeGreaterThanOrEqual(53);
    // 1 Jan 2026 is before the first day, so the first label is Feb
    expect(h.months[0]!.label).toBe('Feb');
    const close = heatmap(new Map(), new Date(2026, 11, 3, 12)); // 1 Dec is in the last column's week
    const last = close.months.at(-1)!;
    expect(last.week - close.months.at(-2)!.week).toBeGreaterThanOrEqual(MIN_LABEL_GAP);
  });

  it('badges are computed: first solve, streaks, counts, class complete', () => {
    expect(badges(emptyProgress(), reg, now).every((b) => !b.earned)).toBe(true);
    const cls = reg.classes.find((c) => c.problems.length === 3)!;
    let d = emptyProgress();
    cls.problems.forEach((p, i) => (d = withDone(d, canonicalId(p), 'self', at(12, 5 + i))));
    const b = Object.fromEntries(badges(d, reg, now).map((x) => [x.id, x]));
    expect(b.first!.earned).toBe(true);
    expect(b['streak-3']!.earned).toBe(true);
    expect(b['streak-7']!.earned).toBe(false);
    expect(b['solved-10']!.need).toBe('Solve 10 problems');
    expect(b['class-complete']).toMatchObject({ earned: true, count: 1 });
    expect(classesComplete(d, reg)).toBe(1);
  });

  it('recent: newest first, at most 20, with class and site', () => {
    let d = emptyProgress();
    const all = sheetProblems(reg).map((x) => x.key);
    all.slice(0, 25).forEach((k, i) => (d = withDone(d, k, i === 24 ? 'leetcode' : 'self', new Date(2026, 11, 1, 0, i))));
    const r = recentSolves(d, reg);
    expect(r).toHaveLength(20);
    expect(r[0]!.key).toBe(all[24]);
    expect(r[0]!.how).toBe('leetcode');
    expect(r[0]!.classTitle).toMatch(/^Class /);
  });

  it('time ago', () => {
    expect(timeAgo(new Date(now.getTime() - 30_000).toISOString(), now)).toBe('just now');
    expect(timeAgo(new Date(now.getTime() - 2 * 3600_000).toISOString(), now)).toBe('2 h ago');
    expect(timeAgo(new Date(now.getTime() - 3 * 86400_000).toISOString(), now)).toBe('3 days ago');
    expect(timeAgo(new Date(2026, 0, 2, 12).toISOString(), now)).toBe('2 Jan 2026');
  });

  it('by class: every class of the batch, in order, done / total', () => {
    const prev = classProgress(emptyProgress(), reg, 'prev');
    expect(prev).toHaveLength(66);
    expect(prev[0]).toMatchObject({ done: 0, total: 0 });
    expect(classProgress(emptyProgress(), reg, 'curr')).toHaveLength(44);
  });
});

describe('how the count is made (Phase 129)', () => {
  it('totals per site come from the registry by link host', () => {
    const b = countBreakdown(emptyProgress(), reg);
    expect([b.gfg.total, b.leetcode.total, b.other.total]).toEqual([272, 212, 20]);
    expect(b.gfg.total + b.leetcode.total + b.other.total).toBe(totals(reg).all);
  });

  it('detected vs ticked, and the LeetCode catch-up list leaves out what is solved', () => {
    let d = withDone(emptyProgress(), 'gfg:prime-number2314', 'gfg-import', now);
    d = withDone(d, 'leetcode:bulb-switcher', 'leetcode', now);
    d = withDone(d, 'leetcode:reverse-integer', 'self', now);
    d = withDone(d, 'interviewbit:loopcmpl', 'self', now);
    const b = countBreakdown(d, reg);
    expect(b.gfg).toMatchObject({ detected: 1, ticked: 0 });
    expect(b.leetcode).toMatchObject({ detected: 1, ticked: 1 });
    expect(b.other).toMatchObject({ detected: 0, ticked: 1 });
    const left = undetectedLeetCode(d, reg).flatMap((g) => g.problems.map((p) => p.key));
    expect(left).toHaveLength(212 - 2);
    expect(left).not.toContain('leetcode:bulb-switcher');
    expect(new Set(left).size).toBe(left.length);
  });
});
