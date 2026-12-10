// The See it scene of a code step follows "Change the numbers" (sceneFollow.ts). For every code step
// that has a scene, every control is tried at its lowest, the notes', a middle and its highest value:
// when the scene follows, it passes the learn files' scene check, leaves no {placeholder} unfilled,
// has no quiz, and shows the same numbers as the box (the notes view's simulators and interpreter).
import { describe, expect, it } from 'vitest';
import { runScene } from '../scenes/engine';
import { learnStep } from './learn';
import { checkScene } from './learnCheck';
import { loadLessons } from './loadLessons';
import { followScene } from './sceneFollow';
import { flattenSteps } from './steps';
import { apply, knobsOf, measure, type KnobValues } from './tryIt';

const cases = loadLessons().lessons.flatMap((l) => flattenSteps(l).flatMap(({ step }) => {
  const scene = learnStep(l.id, step.id)?.scene;
  return scene && step.code ? [{ key: `${l.id}/${step.id}`, step, scene }] : [];
}));

describe('See it follows the changed numbers', () => {
  it('covers the code steps that have a scene', () => {
    expect(cases.map((c) => c.key)).toEqual(expect.arrayContaining(['class-03/cmp-4', 'class-03/it-4', 'class-06/sum4', 'class-06/con-try', 'class-06/sc-1', 'class-06/sc-2', 'class-06/sc-maxarr']));
  });

  for (const { key, step, scene } of cases) {
    it(key, () => {
      const knobs = knobsOf(step).filter((k) => k.kind === 'limit' || k.used);
      let followed = 0;
      for (const k of knobs) {
        for (const v of [...new Set([k.min, k.value, Math.min(k.max, k.value + 3), Math.floor((k.min + k.max) / 2), k.max])]) {
          const values: KnobValues = { [k.id]: v };
          const changed = apply(step, values, knobs);
          const m = measure(changed);
          if (m.count === null) continue; // the box refuses it (out of range …): nothing to follow
          const own = followScene(step, changed, scene);
          if (!own) continue; // shown in Notes view instead
          followed++;
          const where = `${key} ${k.id}=${v}`;
          expect(checkScene(own, where), where).toEqual([]);
          expect(own.beats.some((b) => b.checkpoint), where).toBe(false);
          const run = runScene(own);
          expect(run.says.join(' '), where).not.toMatch(/\{\w+(:\w+)?\}|NaN|undefined/);
          const last = run.states.at(-1) as Record<string, unknown>;
          switch (own.kind) {
            case 'loop-machine':
              expect(last.rounds, where).toBe(m.count);
              break;
            case 'race':
              expect(last['count:0'], where).toBe(m.count);
              break;
            case 'range-meter':
              // the int odometer shows what the C++ code prints
              expect(`prints ${String(last.odometer)}`, where).toBe(m.result);
              break;
            case 'memory':
              expect(last.aux, where).toBe(m.count);
              break;
          }
        }
      }
      // every scene follows at least the notes' own value
      if (knobs.length) expect(followed, key).toBeGreaterThan(0);
    });
  }
});
