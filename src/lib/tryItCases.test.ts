// Writes tests/try-fit/cases.json for check:try-fit: every lesson step with a "Change the numbers"
// control, the control's place in the panel, and the values to try (the notes', the lowest, the
// highest). Run by `npm run check:try-fit` before the browser check; a normal unit test otherwise.
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadLessons } from './loadLessons';
import { flattenSteps } from './steps';
import { knobsOf } from './tryIt';

it('lists every step with a control', () => {
  const cases = loadLessons().lessons.flatMap((l) => flattenSteps(l).flatMap(({ step, number }) => {
    const knobs = knobsOf(step).filter((k) => k.kind === 'limit' || k.used);
    return knobs.map((k, index) => ({ lesson: l.id, step: step.id, number, index, label: k.kind === 'input' ? k.name : k.before, values: [...new Set([k.min, k.max].filter((v) => v !== k.value))].filter((v) => !(k.kind === 'input' && k.typed) || v <= 1_000_000_000) }));
  }));
  expect(cases.length).toBeGreaterThan(40);
  if (process.env.WRITE_TRY_CASES) writeFileSync('tests/try-fit/cases.json', JSON.stringify(cases, null, 1));
});
