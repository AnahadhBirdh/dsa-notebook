import { describe, expect, it } from 'vitest';
import { combinedActivity, lastYear, liveCalendars, maxStreakOf, parseCalendars, streakOf, type Calendars } from './calendar';
import { emptyProgress, withDone, type ProgressData } from './store';

const now = new Date(2026, 11, 7, 15);
const cal = (user: string, days: Record<string, number>) => ({ user, days, fetchedAt: 1 });

describe('the combined activity calendar (Phase 125)', () => {
  const base: ProgressData = { ...emptyProgress(), gfgUsername: 'anahadh', leetcodeUsername: 'AnahadhBirdh' };

  it('GFG + LeetCode + ticks here, per day (the accounts in the plan: 1 + 8 on 18 Feb 2026)', () => {
    const cals: Calendars = { gfg: cal('anahadh', { '2026-02-18': 1 }), leetcode: cal('AnahadhBirdh', { '2026-02-18': 8 }) };
    let d = withDone(base, 'other:x', 'self', new Date(2026, 1, 18, 9));
    // a GFG solve is already in GFG's calendar: not counted twice
    d = withDone(d, 'gfg:prime-number2314', 'gfg', new Date(2026, 1, 18, 12), '2026-02-18');
    const a = combinedActivity(d, cals);
    expect(a.get('2026-02-18')).toBe(10);
    expect(lastYear(a, now).get('2026-02-18')).toBe(10);
  });

  it('a site without a calendar falls back to its dated solves; another user’s calendar is ignored', () => {
    const d = withDone(base, 'gfg:prime-number2314', 'gfg', new Date(2026, 1, 18, 12), '2026-02-18');
    expect(combinedActivity(d, {}).get('2026-02-18')).toBe(1);
    expect(liveCalendars(d, { gfg: cal('someone-else', { '2026-01-01': 5 }) })).toEqual({});
    // LeetCode usernames are not case-sensitive
    expect(liveCalendars(d, { leetcode: cal('anahadhbirdh', {}) }).leetcode).toBeDefined();
  });

  it('streak, max streak and active days come from the calendar', () => {
    const a = new Map([
      ['2026-12-05', 2],
      ['2026-12-06', 1],
      ['2026-02-17', 1],
      ['2026-02-18', 9],
      ['2026-02-19', 1],
    ]);
    expect(streakOf(a, now)).toBe(2); // ends yesterday (6 Dec): still counts
    expect(maxStreakOf(a)).toBe(3);
    expect(a.size).toBe(5);
    expect(streakOf(new Map(), now)).toBe(0);
  });

  it('cached calendars are checked when read', () => {
    expect(parseCalendars(null)).toEqual({});
    expect(parseCalendars('nope')).toEqual({});
    expect(parseCalendars(JSON.stringify({ gfg: { user: 'a', days: { '2026-02-18': 1, x: 2 }, fetchedAt: 5 }, leetcode: { user: 3 } }))).toEqual({ gfg: { user: 'a', days: { '2026-02-18': 1 }, fetchedAt: 5 } });
  });
});
