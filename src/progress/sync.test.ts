import { afterEach, describe, expect, it, vi } from 'vitest';
import gfgHandler, { gfgSlugs } from '../../api/gfg-solved';
import leetcodeHandler, { leetcodeRecent } from '../../api/leetcode-recent';
import { loadRegistry } from '../lib/registry';
import { applyGfg, applyLeetCode, gfgSlug, leetcodeSlug, runSync, LAST_SYNC_KEY } from './sync';
import { emptyProgress, getProgress, problemKey, resetProgressCache, STORAGE_KEY, type ProgressData } from './store';
import { onSyncToast, toastLines } from './toastBus';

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

const keyOf = (slugPart: string) => {
  for (const c of reg.classes) for (const p of c.problems) if (p.url?.includes(`/problems/${slugPart}`)) return problemKey(c.id, p.name);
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
    return m;
  }

  it('syncs both sites, toasts, then waits 10 minutes unless forced; a failing site keeps old data', async () => {
    const now = new Date(2026, 11, 7, 10);
    const m = fakeWindow({ [STORAGE_KEY]: JSON.stringify({ version: 1, solved: {}, gfgUsername: 'g_user', leetcodeUsername: 'l_user' }) });
    const fetcher = vi.fn(async (url: string) =>
      url.startsWith('/api/gfg-solved')
        ? new Response(JSON.stringify([{ slug: 'number-of-factors1435' }]))
        : new Response(JSON.stringify([{ slug: 'bulb-switcher', timestamp: now.getTime() / 1000 }])),
    );
    const toasts: string[][] = [];
    const off = onSyncToast((t) => toasts.push(toastLines(t)));
    const r = await runSync({ fetcher, now: () => now });
    expect(r).toMatchObject({ ran: true, added: 2, failed: [], streak: 1 });
    expect(fetcher).toHaveBeenCalledWith('/api/gfg-solved?u=g_user');
    expect(getProgress().solved[keyOf('bulb-switcher')]!.how).toBe('leetcode');
    expect(toasts).toEqual([['🔥 2 new problems detected — streak 1 day']]);
    expect(Number(m.get(LAST_SYNC_KEY))).toBe(now.getTime());

    expect((await runSync({ fetcher, now: () => new Date(now.getTime() + 5 * 60_000) })).ran).toBe(false);

    const failing = vi.fn(async (url: string) => (url.startsWith('/api/gfg-solved') ? new Response('{}', { status: 502 }) : new Response('[]')));
    const r2 = await runSync({ force: true, fetcher: failing, now: () => now });
    expect(r2.failed).toEqual(['GeeksforGeeks']);
    expect(getProgress().solved[keyOf('number-of-factors1435')]).toBeDefined();
    off();
  });

  it('does nothing without usernames', async () => {
    fakeWindow({});
    const fetcher = vi.fn();
    expect((await runSync({ force: true, fetcher })).ran).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
