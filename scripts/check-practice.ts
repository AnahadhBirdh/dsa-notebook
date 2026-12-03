// Validates the practice question bank (src/practice/*.json) from the command line:
// npm run check:practice   (exit code 1 on any problem). The same check runs in `npm test`.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonData } from '../src/lib/lessonSchema';
import { checkBank } from '../src/lib/practice/check';
import type { Lesson } from '../src/types/lesson';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir: string) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((name) => ({ name, data: JSON.parse(readFileSync(join(root, dir, name), 'utf8')) as unknown }));

const lessons = read('src/lessons').flatMap(({ name, data }) => {
  const r = validateLessonData(name.replace(/\.json$/, ''), data);
  return r.ok ? [r.lesson as Lesson] : [];
});
const report = checkBank(read('src/practice'), lessons);
for (const f of report.files) console.log(`  ${f.name}: ${f.questions} questions (${f.code} code)`);
const total = report.files.reduce((n, f) => n + f.questions, 0);
if (report.errors.length) {
  console.log(`\nFAIL: ${report.errors.length} problems`);
  for (const e of report.errors) console.log(`  ${e}`);
  process.exit(1);
}
console.log(`\nPASS: ${report.files.length} files, ${total} questions`);
