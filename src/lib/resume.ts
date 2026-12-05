// Where the reader is (the home page's "Continue" button and resume card, docs/HOME_V2_2.md):
// the furthest class they have opened; in it, the first step they have not seen yet (the class's
// last step when they have seen them all). A finished class moves on to the next class's step 1.
// null on a first visit.
import { loadLessons } from './loadLessons';
import { countSeen, getLessonProgress } from './progress';
import { flattenSteps, type FlatStep } from './steps';
import type { Lesson } from '../types/lesson';

export interface Resume {
  lesson: Lesson;
  step: FlatStep;
  next: FlatStep | null;
  steps: FlatStep[];
  /** steps seen in this class, 0–1 */
  done: number;
}

export function resumePoint(): Resume | null {
  const { lessons } = loadLessons();
  let at = -1;
  lessons.forEach((l, k) => {
    if (getLessonProgress(l.id).seen.length > 0) at = k;
  });
  if (at < 0) return null;
  let lesson = lessons[at] as Lesson;
  if (getLessonProgress(lesson.id).completed && lessons[at + 1]) lesson = lessons[at + 1] as Lesson;
  const steps = flattenSteps(lesson);
  const progress = getLessonProgress(lesson.id);
  const seen = new Set(progress.seen);
  const step = steps.find((f) => !seen.has(f.step.id)) ?? (steps.at(-1) as FlatStep);
  const next = steps.find((f) => f.number > step.number) ?? null;
  return { lesson, step, next, steps, done: steps.length ? countSeen(progress, steps.map((f) => f.step.id)) / steps.length : 0 };
}
