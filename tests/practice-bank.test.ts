// `npm run check:practice` as part of `npm test` (docs/PRACTICE.md "Validation").
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { validateLessonData } from '../src/lib/lessonSchema';
import { checkBank } from '../src/lib/practice/check';
import type { Lesson } from '../src/types/lesson';

const read = (dir: string) =>
  readdirSync(join(process.cwd(), dir))
    .filter((f) => f.endsWith('.json'))
    .map((name) => ({ name, data: JSON.parse(readFileSync(join(process.cwd(), dir, name), 'utf8')) as unknown }));

it('the practice bank is valid: shapes, topics, outputs, references, targets', () => {
  const lessons = read('src/lessons').flatMap(({ name, data }) => {
    const r = validateLessonData(name.replace(/\.json$/, ''), data);
    return r.ok ? [r.lesson as Lesson] : [];
  });
  const report = checkBank(read('src/practice'), lessons);
  expect(report.errors).toEqual([]);
  expect(report.files.reduce((n, f) => n + f.questions, 0)).toBe(59);
});
