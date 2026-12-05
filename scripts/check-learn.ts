// Validates the learn layer (src/learn) from the command line: npm run check:learn
// (docs/LEARN_MODE.md "Validation"). The scene golden runs with `npm test` (tests/scene-golden.test.ts).

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLearn } from '../src/lib/learnCheck';
import { validateLessonData } from '../src/lib/lessonSchema';
import type { Lesson } from '../src/types/lesson';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(join(root, dir, f), 'utf8')) as unknown] as const);
const lessons = read('src/lessons').flatMap(([f, d]) => {
  const r = validateLessonData(f.replace(/\.json$/, ''), d);
  return r.ok ? [r.lesson as Lesson] : [];
});
const concepts = new Set(readdirSync(join(root, 'src/concepts')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')));
const files = Object.fromEntries(read('src/learn'));
const errors = checkLearn(files, lessons, concepts);
for (const e of errors) console.log(`FAIL  ${e}`);
const scenes = Object.values(files).reduce<number>((n, f) => n + Object.values((f as { steps: Record<string, { scene?: unknown }> }).steps).filter((s) => s.scene).length, 0);
console.log(`${Object.keys(files).length} learn files, ${scenes} scenes, ${errors.length} problems`);
process.exit(errors.length ? 1 : 0);
