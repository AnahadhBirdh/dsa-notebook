// From a stored step key ("class-01/opt-6") back to the step as it is NOW: its current number,
// title and link. A key whose step was removed from the lesson resolves to null (its notes are
// kept and shown under "Notes whose step was removed").

import { loadLessons } from '../lib/loadLessons';
import { loadPractice } from '../lib/practice/load';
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
  return index.get(key) ?? resolvePracticeKey(key);
}

/** "practice/c01-q6": a practice question's bookmark or notes (docs/PRACTICE.md), shown after its class. */
function resolvePracticeKey(key: string): StepRef | null {
  if (!key.startsWith('practice/')) return null;
  const id = key.slice('practice/'.length);
  const bank = loadPractice();
  const q = bank.byId.get(id);
  const lessonId = bank.lessonOf.get(id);
  const lessons = loadLessons().lessons;
  const lessonIndex = lessons.findIndex((l) => l.id === lessonId);
  const lesson = lessons[lessonIndex];
  if (!q || !lesson) return null;
  const number = (bank.files.find((f) => f.lesson === lessonId)?.questions.findIndex((x) => x.id === id) ?? 0) + 1;
  // a step-shaped description of the question (title and link are what the notes pages show)
  const step: Step = { id: q.id, title: `Practice: ${q.title}`, tag: 'PRACTICE', source: { page: 1 }, notes: [], diagram: { type: 'unsupported', originalType: 'practice' } };
  return {
    key,
    lessonId: `practice:${lesson.id}`,
    classNumber: lesson.classNumber,
    lessonTitle: `${lesson.title} · Practice (written for this app)`,
    lessonIndex: lessonIndex + 0.5,
    number,
    step,
    path: `/practice/${id}`,
    label: `Class ${lesson.classNumber} · practice ${q.id}`,
  };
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
