// Loads the practice question bank (src/practice/*.json), validated, in class order.
// Practice is written for this app, NOT from the class notes: every page labels it.

import type { PracticeFile, Question } from '../../types/practice';
import { loadLessons } from '../loadLessons';
import { validatePracticeData } from './schema';

const modules = import.meta.glob<unknown>('../../practice/*.json', { eager: true, import: 'default' });

export interface PracticeBank {
  files: PracticeFile[];
  questions: Question[];
  byId: Map<string, Question>;
  /** The lesson (class) of each question. */
  lessonOf: Map<string, string>;
  errors: string[];
}

let cache: PracticeBank | undefined;

export function loadPractice(): PracticeBank {
  if (cache) return cache;
  const order = new Map(loadLessons().lessons.map((l, k) => [l.id, k]));
  const files: PracticeFile[] = [];
  const errors: string[] = [];
  for (const [path, data] of Object.entries(modules)) {
    const r = validatePracticeData(data);
    if (r.ok) files.push(r.file);
    else errors.push(...r.errors.map((e) => `${path.split('/').pop()}: ${e}`));
  }
  files.sort((a, b) => (order.get(a.lesson) ?? 999) - (order.get(b.lesson) ?? 999));
  const questions = files.flatMap((f) => f.questions);
  const lessonOf = new Map(files.flatMap((f) => f.questions.map((q) => [q.id, f.lesson] as const)));
  cache = { files, questions, byId: new Map(questions.map((q) => [q.id, q])), lessonOf, errors };
  return cache;
}

/** Questions that list this lesson step in their topics ("Practise this: 2 questions"). */
export function questionsForStep(lessonId: string, stepId: string): Question[] {
  return loadPractice().questions.filter((q) => q.topics.some((t) => t.lesson === lessonId && t.step === stepId));
}

export function practiceFileFor(lessonId: string): PracticeFile | null {
  return loadPractice().files.find((f) => f.lesson === lessonId) ?? null;
}

export const KIND_LABEL: Record<Question['kind'], string> = { mcq: 'MCQ', numeric: 'Number', formula: 'Formula', output: 'Output', code: 'Code', think: 'Think' };
export const KIND_ICON: Record<Question['kind'], string> = { mcq: '◉', numeric: '#', formula: 'ƒ', output: '▤', code: '</>', think: '💭' };
