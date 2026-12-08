import { z } from 'zod';
import context from '../data/lesson-context.json';
import audit from '../data/n-audit.json';
import type { Lesson, Step } from '../types/lesson';

export const GoalSchema = z.strictObject({
  kind: z.enum(['problem', 'concept', 'about']),
  text: z.string().min(1),
  page: z.number().int().positive().optional(),
});
export const GlossarySchema = z.array(z.strictObject({ term: z.string().min(1), meaning: z.string().min(1) }));
export const NRoleSchema = z.enum(['size', 'number', 'unused', 'value', 'arraysize', 'stdin', 'none']);
export const NRangeSchema = z.tuple([z.number().int(), z.number().int()]).refine(([min, max]) => min <= max, 'min must be at most max');

const contexts = z.record(z.string(), z.record(z.string(), z.object({
  goal: GoalSchema, glossary: GlossarySchema.optional(),
}))).parse(context.lessons);
const entries = z.array(z.object({
  lesson: z.string(), step: z.string(), role: NRoleSchema, range: NRangeSchema.nullable(),
})).parse(audit.steps);
const audited = new Map(entries.map((row) => [`${row.lesson}/${row.step}`, row]));

export function addLessonContext(lesson: Lesson): Lesson {
  const sections = contexts[lesson.id];
  return {
    ...lesson,
    sections: lesson.sections.map((section) => ({
      ...sections?.[section.id],
      ...section,
      steps: section.steps.map((step) => {
        const entry = audited.get(`${lesson.id}/${step.id}`);
        return entry ? { nRole: entry.role, nRange: entry.range ?? undefined, ...step } : step;
      }),
    })),
  };
}

export function codeVariables(step: Step): Set<string> {
  const source = step.code?.content.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ') ?? '';
  const names = new Set(source.match(/\b[A-Za-z_]\w*\b/g)?.filter((name) => /^[A-Za-z]$|^arr?$/.test(name)));
  const d = step.diagram;
  if (d.type === 'loop-run') {
    for (const head of d.loops) for (let loop: typeof head | undefined = head; loop; loop = loop.body) names.add(loop.var);
  }
  if (d.type === 'code-run') {
    for (const args of [d.args, ...d.scenarios?.map((s) => s.args) ?? []]) {
      for (const name of Object.keys(args ?? {})) names.add(name);
    }
  }
  if (d.type === 'trace-table') {
    for (const title of d.columns) {
      const lead = /^(N|M|i|j|k|c|d|r|s|l|f|R|arr|ar|round)\b/i.exec(title.trim())?.[1];
      if (lead) names.add(lead.toLowerCase() === 'round' ? 'round' : lead);
    }
  }
  if (d.type === 'factor-scan' || d.type === 'factor-pairs' || d.type === 'space-tally' || d.type === 'pair-sum') names.add('N');
  return names;
}

export function lessonContextProblems(lesson: Lesson) {
  const problems: { section: string; step: string; missing: string }[] = [];
  for (const section of lesson.sections) {
    if (section.steps.every((step) => step.diagram.type === 'agenda')) continue;
    if (!section.goal) problems.push({ section: section.id, step: '—', missing: 'goal' });
    const terms = new Set(section.glossary?.map((entry) => entry.term.toLowerCase() === 'round' ? 'round' : entry.term));
    for (const step of section.steps) {
      for (const name of codeVariables(step)) {
        if (!terms.has(name)) problems.push({ section: section.id, step: step.id, missing: name });
      }
      if (/\b(?:int|long|short|unsigned|size_t)\s+N\b/.test(step.code?.content ?? '') && !step.nRole) {
        problems.push({ section: section.id, step: step.id, missing: 'nRole' });
      }
    }
  }
  return problems;
}
