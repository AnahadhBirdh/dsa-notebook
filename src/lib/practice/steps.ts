// From a question's topic ("class-01" + "opt-6") to the lesson step as it is now.
import { loadLessons } from '../loadLessons';
import type { Lesson, Step } from '../../types/lesson';

export interface FoundStep {
  lesson: Lesson;
  step: Step;
  /** 1-based step number in the lesson (its URL). */
  number: number;
}

export function findStep(key: string): FoundStep | null {
  const [lessonId, stepId] = key.split('/');
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;
  const steps = lesson.sections.flatMap((s) => s.steps);
  const k = steps.findIndex((s) => s.id === stepId);
  return k < 0 ? null : { lesson, step: steps[k] as Step, number: k + 1 };
}
