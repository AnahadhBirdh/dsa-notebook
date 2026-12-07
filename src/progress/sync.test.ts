import { afterEach, describe, expect, it, vi } from 'vitest';
import gfgHandler, { gfgSlugs, gfgSolved } from '../../api/gfg-solved';
import { gfgCalendar } from '../../api/gfg-calendar';
import { leetcodeCalendar } from '../../api/leetcode-calendar';
import leetcodeHandler, { leetcodeRecent } from '../../api/leetcode-recent';
import { loadRegistry } from '../lib/registry';
import { applyGfg, applyLeetCode, gfgMatchReport, gfgSlug, leetcodeSlug, normalizeGfgSlug, runSync } from './sync';
import { emptyProgress, getProgress, localDay, switchAccount, canonicalId, resetProgressCache, STORAGE_KEY, type ProgressData } from './store';
import { onSyncToast, toastLines } from './toastBus';
import { combinedActivity, getCalendars, resetCalendarCache } from './calendar';

const reg = (() => {
  const r = loadRegistry();
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return r.registry;
})();

describe('slugs from real problem-sheet links', () => {
  it.each([
    ['https://www.geeksforgeeks.org/problems/number-of-factors1435/1', 'number-of-factors1435', null],
    ['https://www.geeksforgeeks.org/problems/power-using-recursion/1?page=1&category=Recursion&sortBy=difficulty', 'power-using-recursion', null],
    ['https://leetcode.com/problems/bulb-switcher/', null, 'bulb-switcher'],
    ['https://leetcode.com/problems/continuous-subarrays/description/', null, 'continuous-subarrays'],
    ['https://www.interviewbit.com/problems/loopcmpl/', null, null],
  ])('%s', (url, gfg, lc) => {
    expect(gfgSlug(url)).toBe(gfg);
    expect(leetcodeSlug(url)).toBe(lc);
  });

  it('normalises case and trailing slashes, and every sheet link on those sites has a slug', () => {
    expect(gfgSlug('https://www.geeksforgeeks.org/problems/Number-Of-Factors1435/1/')).toBe('number-of-factors1435');
    expect(leetcodeSlug('https://leetcode.com/problems/Bulb-Switcher')).toBe('bulb-switcher');
    const links = reg.classes.flatMap((c) => c.problems.map((p) => p.url ?? ''));
    expect(links.filter((u) => u.includes('geeksforgeeks.org') && !gfgSlug(u))).toEqual([]);
    expect(links.filter((u) => u.includes('leetcode.com') && !leetcodeSlug(u))).toEqual([]);
  });
});

describe('GFG matching (Phase 128)', () => {
  it('normalises both sides the same way: any GFG host, case, /0 /1, slashes, query, hash', () => {
    for (const u of [
      'https://www.geeksforgeeks.org/problems/prime-number2314/1',
      'https://geeksforgeeks.org/problems/prime-number2314/0',
      'https://practice.geeksforgeeks.org/problems/Prime-Number2314/1/?page=1#x',
    ])
      expect(gfgSlug(u)).toBe('prime-number2314');
    for (const s of ['prime-number2314', 'Prime-Number2314/1', 'prime-number2314/0/', '/problems/prime-number2314/1?x=1', 'https://practice.geeksforgeeks.org/problems/prime-number2314/1'])
      expect(normalizeGfgSlug(s)).toBe('prime-number2314');
  });

  it('reads every difficulty group GFG sends (School, Basic, Easy, Medium, Hard)', () => {
    const body = { status: 'success', count: 5, result: Object.fromEntries(['School', 'Basic', 'Easy', 'Medium', 'Hard'].map((g, i) => [g, { [i]: { slug: `p-${g.toLowerCase()}` } }])) };
    expect(gfgSlugs(body)).toEqual(['p-school', 'p-basic', 'p-easy', 'p-medium', 'p-hard']);
  });

  it('the match report: matches, sheet links without a slug, near misses (same text, other digits)', () => {
    const r = gfgMatchReport(reg, ['Prime-Number2314', 'prime-number999', 'not-on-sheet-at-all', 'number-of-factors1435/1']);
    expect(r.matched).toBe(2);
    expect(r.sheetWithoutSlug).toEqual([]);
    expect(r.nearMisses).toEqual([{ solved: 'prime-number999', sheet: ['prime-number2314'] }]);
    // every sheet GFG problem can be detected
    const gfgRows = reg.classes.flatMap((c) => c.problems).filter((p) => p.url?.includes('geeksforgeeks.org'));
    expect(gfgRows.every((p) => gfgSlug(p.url!))).toBe(true);
  });
});

const keyOf = (slugPart: string) => {
  for (const c of reg.classes) for (const p of c.problems) if (p.url?.includes(`/problems/${slugPart}`)) return canonicalId(p);
  throw new Error(slugPart);
};

describe('applying a sync', () => {
  it('LeetCode: dated by the submission (local day), never overwriting an earlier solve', () => {
    const ts = new Date(2026, 11, 5, 23, 30).getTime() / 1000;
    const r = applyLeetCode(emptyProgress(), reg, [{ slug: 'bulb-switcher', timestamp: ts }, { slug: 'not-on-the-sheet', timestamp: ts }]);
    expect(r.added).toEqual([keyOf('bulb-switcher')]);
    expect(r.data.solved[keyOf('bulb-switcher')]).toMatchObject({ how: 'leetcode', day: '2026-12-05' });
    const later = applyLeetCode(r.data, reg, [{ slug: 'bulb-switcher', timestamp: ts + 86400 }]);
    expect(later.added).toEqual([]);
    expect(later.data.solved[keyOf('bulb-switcher')]!.day).toBe('2026-12-05');
  });

  it('GFG: the first sync imports (no day), later syncs date new solves today', () => {
    const now = new Date(2026, 11, 7, 10);
    const start: ProgressData = { ...emptyProgress(), gfgUsername: 'someone' };
    const first = applyGfg(start, reg, ['number-of-factors1435'], now);
    expect(first.data.solved[keyOf('number-of-factors1435')]).toMatchObject({ how: 'gfg-import', day: null });
    expect(first.data.gfgImportedFor).toBe('someone');
    const second = applyGfg(first.data, reg, ['number-of-factors1435', 'power-using-recursion'], now);
    expect(second.added).toEqual([keyOf('power-using-recursion')]);
    expect(second.data.solved[keyOf('power-using-recursion')]).toMatchObject({ how: 'gfg', day: '2026-12-07' });
    expect(second.data.solved[keyOf('number-of-factors1435')]!.how).toBe('gfg-import');
    // a new username imports again
    const other = applyGfg({ ...second.data, gfgUsername: 'other' }, reg, ['bulb-switcher'], now);
    expect(other.data.gfgImportedFor).toBe('other');
  });

  it('toast lines', () => {
    expect(toastLines({ added: 2, failed: [], streak: 6 })).toEqual(['🔥 2 new problems detected — streak 6 days']);
    expect(toastLines({ added: 0, failed: ['GeeksforGeeks'], streak: 0 })).toEqual(["Couldn't reach GeeksforGeeks right now"]);
    expect(toastLines({ added: 0, failed: [], streak: 3 })).toEqual([]);
    expect(toastLines({ added: 1, failed: [], streak: 0 })).toEqual(['1 new problem detected']);
  });
});

describe('the server functions', () => {
  afterEach(() => vi.unstubAllGlobals());

  function fakeRes() {
    const r = { code: 0, body: undefined as unknown, headers: {} as Record<string, string> };
    const res = {
      status(c: number) {
        r.code = c;
        return res;
      },
      json(b: unknown) {
        r.body = b;
      },
      setHeader(n: string, v: string) {
        r.headers[n] = v;
      },
    };
    return { r, res };
  }

  it('read GFG and LeetCode answers, and refuse anything else', () => {
    expect(gfgSlugs({ status: 'success', result: { Easy: { 1: { slug: 'Number-Of-Factors1435', pname: 'x' } }, Medium: {} } })).toEqual(['number-of-factors1435']);
    expect(gfgSlugs({ status: 'failed', result: {} })).toBeNull();
    expect(gfgSolved({ status: 'success', result: { Easy: { 703954: { slug: 'prime-number2314', pname: 'Prime Number', lang: 'c', user_subtime: '2026-02-18 04:38:11' } } } })).toEqual([{ slug: 'prime-number2314', date: '2026-02-18' }]);
    expect(gfgCalendar({ status: 'success', result: { '2026-02-18': 1, bad: 3 } })).toEqual({ '2026-02-18': 1 });
    expect(gfgCalendar({ status: 'success', result: [] })).toEqual({});
    expect(gfgCalendar({ status: 'failed', result: {} })).toBeNull();
    // LeetCode's keys are UTC day starts: 1771372800 = 18 Feb 2026 00:00 UTC (8 submissions)
    expect(leetcodeCalendar({ data: { matchedUser: { userCalendar: { submissionCalendar: '{"1771372800": 8}' } } } })).toEqual({ '2026-02-18': 8 });
    expect(leetcodeCalendar({ data: { matchedUser: null } })).toBeNull();
    expect(leetcodeRecent({ data: { recentAcSubmissionList: [{ titleSlug: 'two-sum', timestamp: '1733500000' }] } })).toEqual([{ slug: 'two-sum', timestamp: 1733500000 }]);
    expect(leetcodeRecent({ data: { recentAcSubmissionList: null }, errors: [{}] })).toBeNull();
  });

  it('validate the username, cache good answers, 502 on failure', async () => {
    const bad = fakeRes();
    await gfgHandler({ method: 'GET', query: { u: 'a b/c' } }, bad.res);
    expect(bad.r.code).toBe(400);

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 'success', result: { Easy: { 9: { slug: 'abc' } } } }), { status: 200 })));
    const ok = fakeRes();
    await gfgHandler({ method: 'GET', query: { u: 'student_1' } }, ok.res);
    expect([ok.r.code, ok.r.body, ok.r.headers['Cache-Control']]).toEqual([200, [{ slug: 'abc' }], 's-maxage=600']);

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { recentAcSubmissionList: [{ titleSlug: 'two-sum', timestamp: '5' }] } }), { status: 200 })));
    const lc = fakeRes();
    await leetcodeHandler({ method: 'GET', query: { u: 'student_1' } }, lc.res);
    expect([lc.r.code, lc.r.body, lc.r.headers['Cache-Control']]).toEqual([200, [{ slug: 'two-sum', timestamp: 5 }], 's-maxage=300']);

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    const down = fakeRes();
    await leetcodeHandler({ method: 'GET', query: { u: 'student_1' } }, down.res);
    expect(down.r.code).toBe(502);
  });
});

describe('runSync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetProgressCache();
    resetCalendarCache();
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
    resetProgressCache();
    resetCalendarCache();
    return m;
  }

  /** The five /api answers (each can be swapped for a failure). */
  function apis(now: Date, over: Record<string, Response | undefined> = {}) {
    const today = localDay(now);
    const answers: Record<string, () => Response> = {
      '/api/gfg-solved': () => new Response(JSON.stringify([{ slug: 'number-of-factors1435' }, { slug: 'power-using-recursion', date: '2026-02-18' }])),
      '/api/leetcode-recent': () => new Response(JSON.stringify([{ slug: 'bulb-switcher', timestamp: now.getTime() / 1000 }])),
      '/api/gfg-calendar': () => new Response(JSON.stringify({ '2026-02-18': 1 })),
      '/api/leetcode-calendar': () => new Response(JSON.stringify({ '2026-02-18': 8, [today]: 1 })),
    };
    return vi.fn(async (url: string) => {
      const path = url.split('?')[0] as string;
      return over[path] ?? (answers[path] as () => Response)();
    });
  }

  it('syncs solves and calendars, toasts, then waits 10 minutes unless forced', async () => {
    const now = new Date(2026, 11, 7, 10);
    const m = fakeWindow({ [STORAGE_KEY]: JSON.stringify({ version: 1, solved: {}, gfgUsername: 'g_user', leetcodeUsername: 'l_user' }) });
    const fetcher = apis(now);
    const toasts: string[][] = [];
    const off = onSyncToast((t) => toasts.push(toastLines(t)));
    const r = await runSync({ fetcher, now: () => now });
    expect(r).toMatchObject({ ran: true, added: 3, failed: [], streak: 1 });
    expect(fetcher).toHaveBeenCalledWith('/api/gfg-solved?u=g_user');
    expect(fetcher).toHaveBeenCalledWith('/api/gfg-calendar?u=g_user&year=2026');
    expect(fetcher).toHaveBeenCalledWith('/api/gfg-calendar?u=g_user&year=2025');
    expect(fetcher).toHaveBeenCalledWith('/api/leetcode-calendar?u=l_user');
    const solved = getProgress().solved;
    expect(solved[keyOf('bulb-switcher')]!.how).toBe('leetcode');
    // GFG's own date is used when it gives one; without one, the first sync imports (no day)
    expect(solved[keyOf('power-using-recursion')]).toMatchObject({ how: 'gfg', day: '2026-02-18' });
    expect(solved[keyOf('number-of-factors1435')]).toMatchObject({ how: 'gfg-import', day: null });
    expect(toasts).toEqual([['🔥 3 new problems detected — streak 1 day']]);
    expect(getProgress().syncedAt).toBe(now.getTime());
    expect(m.get('dsa-progress-active')).toBe('g_user|l_user');
    const cals = getCalendars();
    expect(cals.gfg).toMatchObject({ user: 'g_user', days: { '2026-02-18': 1 } });
    expect(cals.leetcode!.days['2026-02-18']).toBe(8);
    expect(combinedActivity(getProgress(), cals).get('2026-02-18')).toBe(9);

    expect((await runSync({ fetcher, now: () => new Date(now.getTime() + 5 * 60_000) })).ran).toBe(false);
    off();
  });

  it('a failing site: reported, and its last good solves and calendar are kept', async () => {
    const now = new Date(2026, 11, 7, 10);
    fakeWindow({ [STORAGE_KEY]: JSON.stringify({ version: 1, solved: {}, gfgUsername: 'g_user', leetcodeUsername: 'l_user' }) });
    await runSync({ force: true, fetcher: apis(now), now: () => now });
    const down = () => new Response('{}', { status: 502 });
    const r = await runSync({ force: true, fetcher: apis(now, { '/api/gfg-solved': down(), '/api/gfg-calendar': down() }), now: () => now });
    expect(r.failed).toEqual(['GeeksforGeeks']);
    expect(getProgress().solved[keyOf('number-of-factors1435')]).toBeDefined();
    expect(getCalendars().gfg!.days).toEqual({ '2026-02-18': 1 });
  });

  it('switching account during a sync: the old answer is dropped; the new account syncs', async () => {
    const now = new Date(2026, 11, 7, 10);
    fakeWindow({});
    switchAccount('akashwakfij6', 'Akash_7890');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = vi.fn(async (url: string) => {
      await gate;
      return apis(now)(url);
    });
    const first = runSync({ force: true, fetcher: slow, now: () => now });
    switchAccount('anahadh', 'AnahadhBirdh');
    const second = runSync({ force: true, fetcher: apis(now, { '/api/gfg-solved': new Response('[]'), '/api/leetcode-recent': new Response('[]') }), now: () => now });
    expect(second).not.toBe(first);
    await second;
    release();
    expect((await first).ran).toBe(false);
    expect(getProgress().gfgUsername).toBe('anahadh');
    expect(getProgress().solved).toEqual({});
  });

  it('does nothing without usernames', async () => {
    fakeWindow({});
    const fetcher = vi.fn();
    expect((await runSync({ force: true, fetcher })).ran).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
