// From a stored step key ("class-01/opt-6") back to the step as it is NOW: its current number,
// title and link. A key whose step was removed from the lesson resolves to null (its notes are
// kept and shown under "Notes whose step was removed").

import { loadLessons } from '../lib/loadLessons';
import { flattenSteps, stepPath } from '../lib/steps';
import type { Step } from '../types/lesson';
import { splitStepKey } from './model';

export interface StepRef {
  key: string;
  lessonId: string;
  classNumber: number;
  lessonTitle: string;
  lessonIndex: number;
  number: number;
  step: Step;
  path: string;
  /** "Class 1 · step 20" */
  label: string;
}

let index: Map<string, StepRef> | undefined;

function buildIndex(): Map<string, StepRef> {
  const map = new Map<string, StepRef>();
  loadLessons().lessons.forEach((lesson, lessonIndex) => {
    for (const flat of flattenSteps(lesson)) {
      const key = `${lesson.id}/${flat.step.id}`;
      map.set(key, {
        key,
        lessonId: lesson.id,
        classNumber: lesson.classNumber,
        lessonTitle: lesson.title,
        lessonIndex,
        number: flat.number,
        step: flat.step,
        path: stepPath(lesson.id, flat.number),
        label: `Class ${lesson.classNumber} · step ${flat.number}`,
      });
    }
  });
  return map;
}

export function resolveStepKey(key: string): StepRef | null {
  index ??= buildIndex();
  return index.get(key) ?? null;
}

/** Sorting in course order: lesson, then step; removed steps last. */
export function courseOrder(key: string | undefined): number {
  if (!key) return Number.MAX_SAFE_INTEGER;
  const ref = resolveStepKey(key);
  return ref ? ref.lessonIndex * 10_000 + ref.number : Number.MAX_SAFE_INTEGER - 1;
}

/** The lesson a key belongs to, even when its step was removed. */
export function lessonOfKey(key: string): { lessonId: string; classNumber: number | null; title: string | null } {
  const parts = splitStepKey(key);
  const lesson = loadLessons().lessons.find((l) => l.id === parts?.lessonId);
  return { lessonId: parts?.lessonId ?? key, classNumber: lesson?.classNumber ?? null, title: lesson?.title ?? null };
}
