// The content check (docs/UI_V2_4.md section 5, docs/AUTHORING_V2_4.md, the [checked] rules):
// added (Extra) text is short and pointed (intro ≤ 120, answer / extra items ≤ 220, every answer
// item with a short lead), an answer always sits behind a Guess first, and app comments are not in
// `notes`. The mentor's own lines are never measured, shortened or changed.
import type { Lesson } from '../types/lesson';

export const MAX_INTRO = 120;
export const MAX_ITEM = 220;

const textOf = (x: string | { text: string }) => (typeof x === 'string' ? x : x.text);

export const MAX_LEAD = 40;
/** "Outer loop: …" / "Count → …": a short lead before the first ":" or "→". */
export const hasLead = (s: string) => {
  const m = /^(.+?)\s*[:→]/.exec(s);
  return m !== null && (m[1] ?? '').length < MAX_LEAD;
};
/** "(The i-table … are left blank in the notes.)": the app talking about the notes. */
const isAppComment = (line: string) => /^\(.*\)$/.test(line.trim()) && /\bnotes?\b/i.test(line);

/** Every problem in one lesson, as "step id: message". */
export function contentProblems(lesson: Lesson): string[] {
  const out: string[] = [];
  for (const section of lesson.sections)
    for (const step of section.steps) {
      if (step.intro && step.intro.length > MAX_INTRO) out.push(`${step.id}: intro has ${step.intro.length} characters (at most ${MAX_INTRO})`);
      (step.answer ?? []).forEach((a, k) => {
        if (a.length > MAX_ITEM) out.push(`${step.id}: answer[${k}] has ${a.length} characters (at most ${MAX_ITEM})`);
        if (!hasLead(a)) out.push(`${step.id}: answer[${k}] has no short lead ending in ":" or "→" (under ${MAX_LEAD} characters)`);
      });
      if (step.answer && step.interaction?.type !== 'predict') out.push(`${step.id}: has an answer but no Guess first (predict)`);
      step.notes.forEach((n, k) => {
        if (isAppComment(n)) out.push(`${step.id}: notes[${k}] is an app comment; it belongs in source.note`);
      });
      (step.extra ?? []).forEach((e, k) => {
        const t = textOf(e);
        if (t.length > MAX_ITEM) out.push(`${step.id}: extra[${k}] has ${t.length} characters (at most ${MAX_ITEM})`);
      });
    }
  return out;
}
