// Turns a lesson's sections into one ordered list of steps, so every step has a single
// number (1, 2, 3, ...) counted across all sections. That number is what the URL uses:
// #/lesson/class-00/14 = the 14th step of the lesson, whatever section it is in.

import type { Lesson, Section, Step } from '../types/lesson.js';

export interface FlatStep {
  /** 1-based position across the whole lesson (the number in the URL). */
  number: number;
  step: Step;
  section: Section;
  /** Position of the section in the lesson (0-based). */
  sectionIndex: number;
}

export function flattenSteps(lesson: Lesson): FlatStep[] {
  const flat: FlatStep[] = [];
  lesson.sections.forEach((section, sectionIndex) => {
    for (const step of section.steps) {
      flat.push({ number: flat.length + 1, step, section, sectionIndex });
    }
  });
  return flat;
}

/**
 * Reads the step number from the URL. Returns null unless it is a whole number from 1 to
 * `total` written plainly ("14" is fine; "0", "23", "1.5", "abc", "014" are not).
 */
export function parseStepNumber(raw: string | undefined, total: number): number | null {
  if (raw === undefined || !/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return n <= total ? n : null;
}

/** URL path of one step. `search` keeps query flags such as "?review=1" when moving between steps. */
export function stepPath(lessonId: string, stepNumber: number, search = ''): string {
  return `/lesson/${lessonId}/${stepNumber}${search}`;
}
