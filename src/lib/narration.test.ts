import { describe, expect, it } from 'vitest';
import type { Diagram, GraphFireDiagram, Lesson, Step } from '../types/lesson';
import { validateLessonData } from './lessonSchema';
import {
  algoRace,
  cardSortInteractive,
  factorColumns,
  factorPairsTable,
  factorScanBrute,
  factorScanPairs,
  graphDistances,
  graphFire,
  graphStepFrames,
  graphSteps,
  narrationFrames,
  pairSum,
  poll,
  powerLadder,
  pollReveal,
} from './narration';

// ----- every lesson in src/lessons, loaded the same way the app loads them -----
const files = import.meta.glob<unknown>('../lessons/*.json', { eager: true, import: 'default' });
const lessons: Lesson[] = Object.entries(files).map(([path, data]) => {
  const result = validateLessonData((path.split('/').pop() ?? '').replace(/\.json$/, ''), data);
  if (!result.ok) throw new Error(`${path} is invalid: ${result.errors.join('; ')}`);
  return result.lesson;
});
const allSteps = lessons.flatMap((l) => l.sections.flatMap((s) => s.steps.map((step) => ({ lesson: l, step }))));
const stepById = (lessonId: string, id: string) => allSteps.find((s) => s.lesson.id === lessonId && s.step.id === id)?.step as Step;
const fire = (id: string) => stepById('class-02', id).diagram as GraphFireDiagram;

describe('factor-scan, brute (template wording)', () => {
  const { scan, say } = factorScanBrute(10);
  it('check frame at i = 3', () => {
    const k = scan.steps.findIndex((s) => s.phase === 'check' && s.i === 3);
    expect(say[k]).toBe('Check 10 % 3: 10 ÷ 3 = 3 with remainder **1**. Not 0, so 3 is not a factor. Nothing changes.');
  });
  it('last frame', () => {
    expect(say.at(-1)).toBe('return c → **4**. 10 has 4 factors, and the loop ran 10 times: N iterations.');
  });
  it('init, a factor check, count and loop end', () => {
    expect(say[0]).toBe('We start with **c = 0**. c will count the factors we find.');
    expect(say).toContain('Check 10 % 5: 10 ÷ 5 = 2 with remainder **0**. It divides exactly, so **5 is a factor**.');
    expect(say).toContain('c++ → c goes from **2** to **3**.');
    expect(say).toContain('i becomes 11. Is 11 <= 10? No, so the loop stops.');
  });
});

describe('factor-scan, pairs (template wording)', () => {
  const { scan, say } = factorScanPairs(36);
  it('stop frame', () => {
    const k = scan.steps.findIndex((s) => s.phase === 'stop');
    expect(say[k]).toBe('Next, i = 7: 7×7 = 49 > 36, so the loop stops. Every number above √36 has already been counted as a partner.');
  });
  it('the i = 6 check frame says the partner is the same number, then c goes up by 1', () => {
    const k = scan.steps.findIndex((s) => s.phase === 'check' && s.i === 6);
    expect(say[k]).toBe('36 % 6 = 0, and 36 / 6 = 6: the partner is the **same number**. Count it only once.');
    expect(say[k + 1]).toBe('c = c + 1 → c goes from **8** to **9** (counting 6 once).');
  });
  it('a two-factor round and the return', () => {
    expect(say).toContain('36 % 3 = 0, so 3 is a factor, and so is its partner 36 / 3 = **12**. Two factors found at once.');
    expect(say).toContain('c = c + 2 → c goes from **4** to **6** (counting 3 and 12).');
    expect(say.at(-1)).toBe('return c → **9**. Only 6 loop rounds instead of 36: that is the √N saving.');
  });
});

describe('graph-fire (Class 2)', () => {
  it('Example 3 fire: b5 changes 45 → 37 and 37 → 30', () => {
    const { say } = graphFire(fire('fire-5'));
    expect(say).toContain("A faster fire is coming to b5: 7 + 30 = **37**, earlier than 45. b5's time changes 45 → **37**.");
    expect(say).toContain("A faster fire is coming to b5: 25 + 5 = **30**, earlier than 37. b5's time changes 37 → **30**.");
    expect(say[0]).toBe('t = 0: **b1** blasts. Fire starts running into every pipe connected to it.');
    expect(say.at(-1)).toBe('All bunks have blasted. The table shows each blast time.');
  });
  it('Example 3 steps: short frames; round 2 blasts b4 (5), waiting bunks smallest first', () => {
    const frames = graphStepFrames(fire('fire-6'));
    const says = frames.map((f) => f.say);
    // round 2 = the blast frame, then one frame per neighbour of b4
    const r2 = frames.findIndex((f) => f.kind === 'blast' && f.round === 2);
    expect(says[r2]).toBe('Round 2. Waiting bunks and their times: b4 (5), b2 (10), b3 (15). The least time is **b4 (5)**, so we blast b4.');
    expect(frames[r2]?.blasting).toBe('b4');
    expect(says.slice(r2 + 1, r2 + 4)).toEqual([
      'Neighbour b1 is already blasted. Skip.',
      'Neighbour b2: 5 + 2 = 7, better than 10 → update b2 to **7**.',
      'Neighbour b5: 5 + 40 = 45, better than no time yet → update b5 to **45**.',
    ]);
    expect(frames[r2 + 2]?.neighbour).toBe('b2');
    expect(frames[r2 + 2]?.times.b2).toEqual([10, 7]);
    expect(says.at(-1)).toBe('Every bunk is blasted. Each time is now final.');
  });
  it('steps mode: a slower route gives a "no change" frame (test triangle, not lesson content)', () => {
    const triangle: GraphFireDiagram = {
      type: 'graph-fire',
      mode: 'steps',
      source: 'a',
      nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 50, y: 0 }, { id: 'c', x: 25, y: 50 }],
      edges: [{ from: 'a', to: 'b', w: 1 }, { from: 'a', to: 'c', w: 1 }, { from: 'b', to: 'c', w: 5 }],
    };
    expect(graphSteps(triangle)).toContain('Neighbour c: 1 + 5 = 6, not better than 1 → no change.');
  });
  it('steps mode: every frame says 1–3 short sentences', () => {
    for (const t of graphSteps(fire('fire-6'))) expect(t.split(/(?<=\.)\s+(?=[A-Z])/).length).toBeLessThanOrEqual(3);
  });
  it('distances: shortest route of P3', () => {
    expect(graphDistances(fire('fire-7'))).toContain('d(P3) = **7**: shortest route P1 → P4 → P3 (5 + 2).');
  });
});

describe('other templates', () => {
  it('factor-columns gcd(18, 24)', () => {
    const d = stepById('class-00', 'gcd-3').diagram;
    expect(d.type === 'factor-columns' && factorColumns(d)).toEqual([
      'Factors of 18: every number that divides 18 with no remainder: 1, 2, 3, 6, 9, 18.',
      'Factors of 24: 1, 2, 3, 4, 6, 8, 12, 24.',
      'Factors in both lists: 1, 2, 3, 6.',
      'The highest common factor is **6**, so gcd(18, 24) = **6**.',
    ]);
  });
  it('factor-pairs table rows', () => {
    const t = factorPairsTable(24);
    expect(t[0]).toBe('1 × 24 = 24. Is 1 <= 24? **Yes**: this row goes in the green block.');
    expect(t[4]).toBe('6 × 4 = 24. Is 6 <= 4? **No**. This pair is (4, 6) again, already found above, just reversed.');
  });
  it('poll, card-sort taps, algo-race', () => {
    expect(poll('Finite')).toBe('You picked **Finite**. Keep it in mind: the answer comes at the end of the proof.');
    expect(pollReveal('Infinite', 'Finite', 3)).toBe('The answer is **Infinite**. You picked Finite; the proof above shows why it is Infinite.');
    expect(cardSortInteractive({ picked: [], checked: true, right: 5, total: 7 })).toBe('**5 of 7** are in the right place. Green ones are right; tap Reset and try again.');
    expect(algoRace({ n: 36, i1: 36, c1: 9, i2: 6, c2: 9, done1: true, done2: true })).toBe('Both found **9** factors. Rounds: 36 vs 6.');
  });
});

describe('Class 3 templates', () => {
  it('powerLadder(2, 64): climbs 2, 4 … 64 and ends with log₂(64) = 6', () => {
    const t = powerLadder(2, 64);
    expect(t).toHaveLength(6);
    expect(t[0]).toBe('2^1 = **2**. Still less than 64, keep multiplying by 2.');
    expect(t.at(-1)).toBe('2^6 = 64 exactly. So log₂(64) = **6**: we raise 2 to 6 to get 64.');
  });
  it('powerLadder(2, 10): stops between 8 and 16, ≈ 3', () => {
    expect(powerLadder(2, 10).at(-1)).toBe('2^3 = 8 < 10 < 16 = 2^4. So log₂(10) is 3.something, **≈ 3**.');
  });
  it('pairSum(100) ends with S = 100 × 101 / 2 = 5050', () => {
    const t = pairSum(100);
    expect(t).toHaveLength(8);
    expect(t[2]).toBe('Add the first column: 1 + 100 = **101**.');
    expect(t[6]).toBe('There are 100 columns, each worth 101. Adding both rows: **2S = 100 × 101**.');
    expect(t.at(-1)).toBe('Divide by 2: **S = 100 × 101 / 2 = 5050**.');
  });
  it('pairSum("N") ends with S = N(N + 1) / 2', () => {
    expect(pairSum('N').at(-1)).toBe('Divide by 2: **S = N(N + 1) / 2**.');
    expect(pairSum('N')[3]).toBe('Second column: 2 + (N − 1) = **N + 1** again.');
  });
});

describe('no silent frames', () => {
  const animated = allSteps.filter(({ step }) => narrationFrames(step.diagram, step) !== null);
  it('finds the animated diagrams of every lesson', () => {
    expect(animated.length).toBeGreaterThan(30);
  });
  it.each(animated.map(({ lesson, step }) => [`${lesson.id} ${step.id} (${step.diagram.type})`, step] as const))(
    '%s: every frame has narration',
    (_name, step) => {
      const frames = narrationFrames(step.diagram as Diagram, step) ?? [];
      frames.forEach((text, k) => expect(text.trim(), `frame ${k + 1}`).not.toBe(''));
    },
  );
  it('the interactive diagrams always have something to say', () => {
    for (const { step } of allSteps) {
      const d = step.diagram;
      if (d.type === 'poll') expect(poll(null)).not.toBe('');
      if (d.type === 'card-sort' && d.interactive) {
        expect(cardSortInteractive({ picked: [], checked: false, right: 0, total: d.cards.length })).not.toBe('');
        expect(cardSortInteractive({ picked: [d.cards[0] ?? ''], checked: false, right: 0, total: d.cards.length })).not.toBe('');
      }
      if (d.type === 'algo-race') expect(algoRace({ n: d.defaultN, i1: 1, c1: 1, i2: 1, c2: 2, done1: false, done2: false })).not.toBe('');
    }
  });
});
