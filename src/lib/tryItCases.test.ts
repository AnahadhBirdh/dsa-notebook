// Writes tests/try-fit/cases.json for check:try-fit: every lesson step with a "Change the numbers"
// control, the control's place in the panel, and the values to try (the notes', the lowest, the
// highest). Run by `npm run check:try-fit` before the browser check; a normal unit test otherwise.
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadLessons } from './loadLessons';
import { flattenSteps } from './steps';
import { knobsOf } from './tryIt';
import { buildOwn, changeOne, recipeFor, type Recipe } from './ownNumbers';
import { buildScene, SCENE_RECIPES } from './sceneNumbers';
import { learnStep } from './learn';

it('lists every step with a control', () => {
  const cases = loadLessons().lessons.flatMap((l) => flattenSteps(l).flatMap(({ step, number }) => {
    const knobs = knobsOf(step).filter((k) => k.kind === 'limit' || k.used);
    return knobs.map((k, index) => ({ lesson: l.id, step: step.id, number, index, label: k.kind === 'input' ? k.name : k.before, values: [...new Set([k.min, k.max].filter((v) => v !== k.value))].filter((v) => !(k.kind === 'input' && k.typed) || v <= 1_000_000_000) }));
  }));
  // steps without code: their recipe's inputs (ownNumbers.ts), at values the recipe accepts
  const own = loadLessons().lessons.flatMap((l) => flattenSteps(l).flatMap(({ step, number }) => {
    const r = recipeFor(l.id, step);
    if (!r) return [];
    return r.inputs.map((input, index) => {
      const mid = Math.floor((input.min + input.max) / 2);
      const values = [...new Set([input.min, input.max, mid, input.min + 1].filter((v) => v !== input.value))]
        .filter((v) => 'step' in buildOwn(r, step, changeOne(r, {}, input.id, v)));
      return { lesson: l.id, step: step.id, number, index, label: input.name, values };
    }).filter((c) => c.values.length > 0);
  }));
  expect(own.length).toBeGreaterThan(30);
  cases.push(...own);
  // See it scenes of steps without code (sceneNumbers.ts); `index` counts typed fields only
  const scenes = loadLessons().lessons.flatMap((l) => flattenSteps(l).flatMap(({ step, number }) => {
    const r = SCENE_RECIPES[`${l.id}/${step.id}`];
    const scene = learnStep(l.id, step.id)?.scene;
    if (!r || !scene || step.code) return [];
    const typed = r.inputs.filter((i) => !i.options);
    return typed.map((input, index) => {
      const mid = Math.floor((input.min + input.max) / 2);
      const values = [...new Set([input.min, input.max, mid].filter((v) => v !== input.value))]
        .filter((v) => 'scene' in buildScene(r, scene, changeOne(r as unknown as Recipe, {}, input.id, v)));
      return { lesson: l.id, step: step.id, number, index, label: input.name, values };
    }).filter((c) => c.values.length > 0);
  }));
  expect(scenes.length).toBeGreaterThan(5);
  cases.push(...scenes);
  expect(cases.length).toBeGreaterThan(40);
  if (process.env.WRITE_TRY_CASES) writeFileSync('tests/try-fit/cases.json', JSON.stringify(cases, null, 1));
});
