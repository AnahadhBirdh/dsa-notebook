import { describe, expect, it } from 'vitest';
import { runBeginnerTrace } from './beginnerTrace';
import { experimentResult, notesN, withLessonInput } from './lessonExperiment';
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
