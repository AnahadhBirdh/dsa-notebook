// Shape checks for src/practice/*.json (docs/PRACTICE.md "File format"). The deeper checks that run
// code (outputs, reference solutions, target complexity) are in check.ts.

import { z } from 'zod';
import type { PracticeFile } from '../../types/practice';
import { parseFormula } from './formula';

const text = z.string().trim().min(1);
const value: z.ZodType<number | string | boolean | number[] | number[][]> = z.union([z.number(), z.string(), z.boolean(), z.array(z.number()), z.array(z.array(z.number()))]);
const args = z.record(z.string(), value);

const base = {
  id: text,
  title: text,
  level: z.enum(['easy', 'medium', 'hard', 'thinking']),
  prompt: text,
  topics: z.array(z.strictObject({ lesson: text, step: text })).min(1),
  skills: z.array(text),
  hints: z.array(text).max(3),
  solution: z.array(text).min(1),
  reviewFlag: text.optional(),
};

const codeSpec = z.strictObject({
  entry: text,
  params: z.array(z.strictObject({ name: text, type: text })),
  returns: text,
  starter: text,
  reference: text,
  tests: z.array(z.strictObject({ args, expect: value })).min(1),
  constraints: z.record(z.string(), z.tuple([z.number(), z.number()])),
  target: z.strictObject({ time: text, space: text }),
  inputs: z.record(z.string(), z.array(z.enum(['random', 'sorted', 'reverse', 'equal', 'missing', 'max']))).optional(),
  requires: text.optional(),
  randomTests: z.number().int().min(0).max(200).optional(),
});

const question = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('mcq'), options: z.array(text).min(2), correct: z.number().int().nonnegative() }),
  z.strictObject({ ...base, kind: z.literal('numeric'), answer: z.number(), unit: text.optional() }),
  z.strictObject({ ...base, kind: z.literal('formula'), answer: text, variables: z.array(z.string().regex(/^[A-Za-z]$/)).min(1).optional() }),
  z.strictObject({ ...base, kind: z.literal('output'), code: text, answer: z.string(), args: args.optional() }),
  z.strictObject({ ...base, kind: z.literal('code'), code: codeSpec }),
  z.strictObject({ ...base, kind: z.literal('think') }),
]);

export const PracticeFileSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    lesson: text,
    label: text,
    note: text,
    questions: z.array(question).min(1),
  })
  .superRefine((f, ctx) => {
    f.questions.forEach((q, k) => {
      if (q.kind === 'mcq' && q.correct >= q.options.length) ctx.addIssue({ code: 'custom', path: ['questions', k, 'correct'], message: `${q.id}: correct is ${q.correct} but there are ${q.options.length} options` });
      if (q.kind === 'formula') {
        const parsed = parseFormula(q.answer, q.variables);
        if (!parsed.ok) ctx.addIssue({ code: 'custom', path: ['questions', k, 'answer'], message: `${q.id}: the answer formula doesn't parse: ${parsed.error}` });
      }
    });
  });

export type PracticeResult = { ok: true; file: PracticeFile } | { ok: false; errors: string[] };

export function validatePracticeData(data: unknown): PracticeResult {
  const r = PracticeFileSchema.safeParse(data);
  if (!r.success) return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.') || '(file)'}: ${i.message}`) };
  return { ok: true, file: r.data as PracticeFile };
}
