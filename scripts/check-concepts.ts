// Validates the theory pages (src/concepts) from the command line: npm run check:concepts
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkConcept } from '../src/lib/conceptCheck';
import type { LearnFile } from '../src/lib/learnCheck';
import { validateLessonData } from '../src/lib/lessonSchema';
import type { Lesson } from '../src/types/lesson';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lessons = readdirSync(join(root, 'src/lessons'))
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => {
    const r = validateLessonData(f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(root, 'src/lessons', f), 'utf8')));
    return r.ok ? [r.lesson as Lesson] : [];
  });
const learn = readdirSync(join(root, 'src/learn')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(root, 'src/learn', f), 'utf8')) as LearnFile);
const pages = readdirSync(join(root, 'src/concepts')).filter((f) => f.endsWith('.md'));
const ids = new Set(pages.map((f) => f.replace(/\.md$/, '')));
const errors = pages.flatMap((f) => checkConcept(f, readFileSync(join(root, 'src/concepts', f), 'utf8'), lessons, learn, ids));
for (const e of errors) console.log(`FAIL  ${e}`);
console.log(`${pages.length} concept pages, ${errors.length} problems`);
process.exit(errors.length ? 1 : 0);
