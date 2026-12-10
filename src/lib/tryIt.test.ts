import { describe, expect, it } from 'vitest';
import { loadLessons } from './loadLessons';
import { flattenSteps } from './steps';
import { apply, knobsOf, measure, withN, type Knob } from './tryIt';

const lessons = loadLessons().lessons;
const step = (lessonId: string, stepId: string) => {
  const l = lessons.find((x) => x.id === lessonId)!;
  return flattenSteps(l).find((f) => f.step.id === stepId)!.step;
};
const limits = (knobs: Knob[]) => knobs.filter((k) => k.kind === 'limit');
const count = (s: ReturnType<typeof step>, values: Record<string, number>) => measure(apply(s, values)).count;

describe('tryIt: spot checks (the simulators’ own counts)', () => {
  it('class-04 n1: N is not used; the loop limits change the work', () => {
    const s = step('class-04', 'n1');
    const knobs = knobsOf(s);
    expect(knobs.find((k) => k.kind === 'input')).toMatchObject({ name: 'N', used: false });
    const [i, j] = limits(knobs);
    expect([i!.before, i!.value, j!.before, j!.value]).toEqual(['i<=', 4, 'j<=', 3]);
    expect(count(s, {})).toBe(16);
    expect(count(s, { [i!.id]: 5 })).toBe(20);
    expect(count(s, { [j!.id]: 6 })).toBe(28);
    const changed = apply(s, { [i!.id]: 5 });
    expect(changed.code!.content).toContain('i<=5');
    expect(s.code!.content).toContain('i<=4'); // the notes are never changed
    const swapped = withN(s, knobs)!;
    expect(swapped.step.code!.content).toContain('i<=N');
    expect(measure(apply(swapped.step, { N: 5 }, [])).count).toBe(20);
  });
  it('class-04 n3: N is used, N=3 → 12, N=5 → 30', () => {
    const s = step('class-04', 'n3');
    expect(knobsOf(s).find((k) => k.kind === 'input')).toMatchObject({ used: true });
    expect(count(s, { N: 3 })).toBe(12);
    expect(count(s, { N: 5 })).toBe(30);
  });
  it('class-03 it-2: start 3, limit 50 → 48; limit 60 → 58', () => {
    const s = step('class-03', 'it-2');
    const [start, bound] = limits(knobsOf(s));
    expect([start!.value, bound!.value]).toEqual([3, 50]);
    expect(count(s, {})).toBe(48);
    expect(count(s, { [bound!.id]: 60 })).toBe(58);
  });
  it('class-08 count digits: a big typed N, 10 digits → 10 iterations', () => {
    const s = step('class-08', 'cd-code');
    const n = knobsOf(s).find((k) => k.kind === 'input')!;
    expect(n).toMatchObject({ name: 'N', used: true, typed: true });
    expect(count(s, { [n.id]: 1000000000 })).toBe(10);
  });
  it('class-06 sc-2: space follows N (96 B at 10, 456 B at 100)', () => {
    const s = step('class-06', 'sc-2');
    expect(measure(s)).toMatchObject({ count: 96, unit: 'bytes' });
    expect(count(s, { N: 100 })).toBe(456);
  });
  it('class-06.5 nCr: both typed inputs are found by name', () => {
    const s = step('class-06-5', 'ncr-main');
    expect(knobsOf(s).filter((k) => k.kind === 'input').map((k) => (k.kind === 'input' ? k.name : ''))).toEqual(['N', 'R']);
  });
});

describe('tryIt: every code step in every lesson', () => {
  const all = lessons.flatMap((l) => flattenSteps(l).filter(({ step: s }) => s.code).map(({ step: s }) => ({ lesson: l.id, s })));
  it.each(all.map((x) => [`${x.lesson} ${x.s.id}`, x] as const))('%s', (_name, { s }) => {
    const knobs = knobsOf(s);
    for (const k of knobs) {
      expect(k.min).toBeLessThanOrEqual(k.value);
      expect(k.max).toBeGreaterThanOrEqual(k.value);
      // the top of every range still runs and still fits the animation
      if (k.kind === 'limit' || !k.typed) {
        const m = measure(apply(s, { [k.id]: k.max }, knobs));
        if (measure(s).count !== null) expect(m.count === null ? m.message : 'ok').toBe('ok');
      }
      // an input called unused really gives the same work for other values
      if (k.kind === 'input' && !k.used && !k.typed) expect(measure(apply(s, { [k.id]: k.value + 3 }, knobs))).toEqual(measure(s));
    }
  });
});
