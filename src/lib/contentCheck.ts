// The content check (docs/UI_V2_4.md section 5, docs/AUTHORING_V2_4.md): added (Extra) text is
// short so the step panel can show it as points. Only Extra text is checked; the mentor's notes
// are never measured or changed.
import type { Lesson } from '../types/lesson';

export const MAX_INTRO = 120;
export const MAX_ITEM = 220;

const textOf = (x: string | { text: string }) => (typeof x === 'string' ? x : x.text);

/** Every problem in one lesson, as "step id: message". */
export function contentProblems(lesson: Lesson): string[] {
  const out: string[] = [];
  for (const section of lesson.sections)
    for (const step of section.steps) {
      if (step.intro && step.intro.length > MAX_INTRO) out.push(`${step.id}: intro has ${step.intro.length} characters (at most ${MAX_INTRO})`);
      (step.answer ?? []).forEach((a, k) => {
        if (a.length > MAX_ITEM) out.push(`${step.id}: answer[${k}] has ${a.length} characters (at most ${MAX_ITEM})`);
      });
      (step.extra ?? []).forEach((e, k) => {
        const t = textOf(e);
        if (t.length > MAX_ITEM) out.push(`${step.id}: extra[${k}] has ${t.length} characters (at most ${MAX_ITEM})`);
      });
    }
  return out;
}
