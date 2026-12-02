// Validates every lesson file in src/lessons from the command line.
// Run with: npm run check:lessons   (exit code 1 if any file fails)

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLessonData } from '../src/lib/lessonSchema';

const lessonsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lessons');
const files = readdirSync(lessonsDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

if (files.length === 0) {
  console.error(`No lesson files found in ${lessonsDir}`);
  process.exit(1);
}

let failed = 0;

for (const file of files) {
  const fileId = file.replace(/\.json$/, '');
  const relPath = `src/lessons/${file}`;

  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(lessonsDir, file), 'utf8'));
  } catch (error) {
    failed++;
    console.log(`FAIL  ${relPath}`);
    console.log(`      not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }

  const result = validateLessonData(fileId, data);
  if (!result.ok) {
    failed++;
    console.log(`FAIL  ${relPath}`);
    for (const error of result.errors) console.log(`      ${error}`);
    continue;
  }

  const { lesson, warnings } = result;
  const stepCount = lesson.sections.reduce((n, s) => n + s.steps.length, 0);
  console.log(
    `PASS  ${relPath}  (Class ${lesson.classNumber} · "${lesson.title}" · ${lesson.sections.length} sections, ${stepCount} steps)`,
  );
  for (const warning of warnings) console.log(`      WARNING ${warning}`);
}

console.log('');
console.log(`${files.length - failed} passed, ${failed} failed (${files.length} files)`);
process.exit(failed > 0 ? 1 : 0);
