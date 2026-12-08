import { describe, expect, it } from 'vitest';
import { runBeginnerTrace } from './beginnerTrace';
import { experimentResult, notesN, withLessonInput } from './lessonExperiment';
import { learnStep } from './learn';
import { checkScene } from './learnCheck';
import { sceneWithLessonInput } from './lessonExperimentScene';
import { loadLessons } from './loadLessons';

const { lessons } = loadLessons();
const fixedWork = new Set(['mr-void-return', 'ps-bug']);
const traceSource: Record<string, string> = {
  'cd-dryrun': 'cd-code', 'rev-dryrun': 'rev-code', 'std-examples': 'std-code',
};

describe('lesson input audit', () => {
  for (const lesson of lessons) {
    const steps = lesson.sections.flatMap((section) => section.steps);
    for (const step of steps) {
      if (!step.nRange || notesN(step) === undefined ||
          !['unused', 'value', 'size', 'number'].includes(step.nRole ?? '')) continue;
      it(`${lesson.id}/${step.id}: ${step.nRole}`, () => {
        const [min, max] = step.nRange!;
        const source = steps.find((candidate) => candidate.id === traceSource[step.id]);
        const inputs = [...new Set([min, min + 1, Math.floor((min + max) / 2), max, notesN(step)!])];
        const results = inputs.map((n) => {
          if (source) {
            const trace = runBeginnerTrace(step, source, n);
            expect(trace).toBeDefined();
            return { count: trace?.iterations, result: trace?.result };
          }
          return experimentResult(withLessonInput(step, n, undefined, () => 0.5));
        });
        if (step.id === 'it-8' || step.id === 'q5') {
          expect(results.every((item) => item.count === null)).toBe(true);
        } else if (step.nRole === 'unused' || step.nRole === 'value') {
          expect(results[0]?.count).toEqual(expect.any(Number));
          expect(new Set(results.map((item) => item.count)).size).toBe(1);
        } else if (fixedWork.has(step.id)) {
          // Even/odd has no loop. The deliberately broken perfect-square code returns on round one.
          expect(new Set(results.map((item) => item.count)).size).toBe(1);
          expect(new Set(results.map((item) => item.result)).size).toBeGreaterThan(1);
        } else {
          expect(new Set(results.map((item) => item.count)).size).toBeGreaterThan(1);
        }
      });
    }
  }
});

it('experiment inputs keep the authored scene kind and valid beats', () => {
  for (const lesson of lessons) for (const { steps } of lesson.sections) for (const step of steps) {
    const scene = learnStep(lesson.id, step.id)?.scene;
    if (!scene || !step.nRange || notesN(step) === undefined) continue;
    const trial = withLessonInput(step, step.nRange[1], undefined, () => 0.5);
    const changed = sceneWithLessonInput(scene, trial);
    expect(changed.kind).toBe(scene.kind);
    expect(checkScene(changed, `${lesson.id}/${step.id}`)).toEqual([]);
  }
});
