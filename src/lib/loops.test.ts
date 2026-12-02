import { describe, expect, it } from 'vitest';
import type { Loop } from '../types/lesson';
import { simulateLoops } from './loops';
import { loopRun } from './narration';

const loop = (v: string, start: number | string, cond: Loop['cond'], bound: number | string, update: Loop['update'], extra: Partial<Loop> = {}): Loop => ({
  var: v, start, cond, bound, update, ...extra,
});
const run = (n: number, loops: Loop[], m?: number) => simulateLoops({ n, m, loops });

describe('loop-run simulator: single loops (Class 3, pages 5-8)', () => {
  it('i = 1 … 100 → 100', () => expect(run(100, [loop('i', 1, '<=', 100, '++')]).counts).toEqual([100]));
  it('i = 3 … 50 → 48', () => expect(run(50, [loop('i', 3, '<=', 50, '++')]).counts).toEqual([48]));
  it('i = 1 … N, N = 6 → 6', () => expect(run(6, [loop('i', 1, '<=', 'N', '++')]).counts).toEqual([6]));
  it('i = 0; i < N, N = 6 → 6', () => expect(run(6, [loop('i', 0, '<', 'N', '++')]).counts).toEqual([6]));
  it('two loops, N = 4 and M = 3 → 4 then 3', () =>
    expect(run(4, [loop('i', 1, '<=', 'N', '++'), loop('i', 1, '<=', 'M', '++')], 3).counts).toEqual([4, 3]));
  it('while (i > 1) i /= 2 from N = 16 → 4', () => {
    const r = run(16, [loop('i', 'N', '>', 1, '/2')]);
    expect(r.counts).toEqual([4]);
    expect(r.frames.filter((f) => f.kind === 'update').map((f) => f.value)).toEqual([8, 4, 2, 1]);
  });
  it('for (i = 0; i < N; i *= 2), N = 10 → infinite', () => {
    const r = run(10, [loop('i', 0, '<', 'N', '*2')]);
    expect(r.infinite).toBe(true);
    expect(r.frames.at(-1)?.kind).toBe('infinite');
    // the update changes nothing: 3 more identical rounds, then the ∞ frame (the 4th update)
    expect(r.frames.filter((f) => f.kind === 'check-true')).toHaveLength(1 + 3);
    expect(r.frames.filter((f) => f.kind === 'update')).toHaveLength(3);
  });
  it('for (i = 1; i < N; i *= 2): N = 10 → 4, N = 8 → 3', () => {
    expect(run(10, [loop('i', 1, '<', 'N', '*2')]).counts).toEqual([4]);
    expect(run(8, [loop('i', 1, '<', 'N', '*2')]).counts).toEqual([3]);
  });
  it('a long loop is compressed: first 3, a gap, last 2', () => {
    const r = run(100, [loop('i', 1, '<=', 100, '++')]);
    const round = ['check-true', 'update'];
    expect(r.frames.map((f) => f.kind)).toEqual(['init', ...round, ...round, ...round, 'gap', ...round, ...round, 'check-false']);
    const gap = r.frames.find((f) => f.kind === 'gap');
    expect(gap?.skipped).toBe(95);
    expect(gap?.vars.i).toBe(99); // the next shown check tests i = 99
  });
});

describe('loop-run simulator: nested loops (pages 9-13)', () => {
  const nested = (n: number, outer: Loop, inner: Loop) => run(n, [{ ...outer, body: inner }]);
  it('i <= 4, j <= i → inner total 10', () =>
    expect(nested(4, loop('i', 1, '<=', 4, '++'), loop('j', 1, '<=', 'i', '++')).innerTotals).toEqual([10]));
  it('i <= 10, j <= N (N = 3) → 30', () =>
    expect(nested(3, loop('i', 1, '<=', 10, '++'), loop('j', 1, '<=', 'N', '++')).innerTotals).toEqual([30]));
  it('i <= N, j <= N (N = 3) → 9', () =>
    expect(nested(3, loop('i', 1, '<=', 'N', '++'), loop('j', 1, '<=', 'N', '++')).innerTotals).toEqual([9]));
  it('i <= N, j <= i (N = 4) → 10', () =>
    expect(nested(4, loop('i', 1, '<=', 'N', '++'), loop('j', 1, '<=', 'i', '++')).innerTotals).toEqual([10]));
  it('l declared outside, while (l <= 10), N = 3 → 10; rounds 2 and 3 run 0 times', () => {
    const r = nested(3, loop('i', 1, '<=', 'N', '++'), loop('l', 1, '<=', 10, '++', { declaredOutside: true }));
    expect(r.innerTotals).toEqual([10]);
    const rows = r.frames.at(-1)?.rows ?? [];
    expect(rows.map((x) => x.count)).toEqual([10, 0, 0]);
    expect(rows.map((x) => x.stale)).toEqual([false, true, true]);
  });
});

describe('loop-run narration (templates)', () => {
  it('halving: init, check, update, …, stop (one event per frame)', () => {
    const { say } = loopRun({ type: 'loop-run', n: 16, loops: [loop('i', 'N', '>', 1, '/2')] });
    expect(say.slice(0, 3)).toEqual([
      'i = N = **16**.',
      'Check: is i > 1? 16 > 1 → **yes**, so we run the body.',
      'i = i / 2 → i goes from 16 to **8**.',
    ]);
    expect(say.at(-1)).toBe('Check: is i > 1? 1 > 1 → **no**, the loop stops. It ran **4** times.');
  });
  it('body with a label', () => {
    const { say } = loopRun({ type: 'loop-run', n: 10, loops: [loop('i', 1, '<', 'N', '*2', { label: 'print(i)' })] });
    expect(say[2]).toBe('Body runs: print(i). That is iteration **1**.');
  });
  it('infinite loop', () => {
    const { say } = loopRun({ type: 'loop-run', n: 10, loops: [loop('i', 0, '<', 'N', '*2')] });
    expect(say.at(-1)).toBe('i = i * 2 → i is still **0**. It never changes, so i < N stays true forever. **Infinite loop**.');
  });
  it('nested (combined inner frames), never reset, and the summary', () => {
    const { say } = loopRun({ type: 'loop-run', n: 3, loops: [loop('i', 1, '<=', 'N', '++', { body: loop('l', 1, '<=', 10, '++', { declaredOutside: true }) })] });
    expect(say[0]).toBe('l starts at **1**.');
    expect(say[1]).toBe('i starts at **1**.');
    expect(say).toContain('Inside, for i = **1**: l runs 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 → **10** iterations.');
    expect(say).toContain('Inside, for i = **2**: l is already 11 (it was never reset), so the inner loop runs **0** times.');
    expect(say.at(-1)).toBe('Outer loop: **3**. Inner loop: **10** in total. Together: **13** iterations.');
  });
  it('nested with code and small N: inner events one by one', () => {
    const d = { type: 'loop-run' as const, n: 2, loops: [loop('i', 1, '<=', 'N', '++', { body: loop('j', 1, '<=', 'i', '++') })] };
    const { result } = loopRun(d, true);
    expect(result.frames.map((f) => `${f.level[0]}:${f.kind}`)).toEqual([
      'o:init',
      'o:check-true', 'i:init', 'i:check-true', 'i:update', 'i:check-false', 'o:update',
      'o:check-true', 'i:init', 'i:check-true', 'i:update', 'i:check-true', 'i:update', 'i:check-false', 'o:update',
      'o:check-false', 'o:summary',
    ]);
    expect(loopRun(d, false).result.frames.filter((f) => f.kind === 'inner')).toHaveLength(2);
  });
  it('the next top-level loop', () => {
    const { say } = loopRun({ type: 'loop-run', n: 4, m: 3, loops: [loop('i', 1, '<=', 'N', '++'), loop('i', 1, '<=', 'M', '++')] });
    expect(say).toContain('The first loop is done after 4 iterations. Now the next loop starts. i starts at **1**.');
  });
});
