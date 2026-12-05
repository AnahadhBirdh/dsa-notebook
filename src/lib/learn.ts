// The learn layer (docs/LEARN_MODE.md "Files"): src/learn/<lessonId>.json gives a step its concepts
// and its scene; the lesson file itself is never changed.

import type { LearnFile, LearnStep } from './learnCheck';

const files = import.meta.glob<LearnFile>('../learn/*.json', { eager: true, import: 'default' });

const byLesson = new Map<string, LearnFile>(Object.values(files).map((f) => [f.lesson, f]));

export function learnStep(lessonId: string, stepId: string): LearnStep | null {
  return byLesson.get(lessonId)?.steps[stepId] ?? null;
}

/** Every step that names a concept: for a concept page's "Used in". */
export function stepsUsing(conceptId: string): { lessonId: string; stepId: string }[] {
  const out: { lessonId: string; stepId: string }[] = [];
  for (const f of byLesson.values()) for (const [stepId, s] of Object.entries(f.steps)) if (s.concepts?.includes(conceptId)) out.push({ lessonId: f.lesson, stepId });
  return out;
}

export const learnFiles = (): LearnFile[] => [...byLesson.values()];
