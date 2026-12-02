// Loads every lesson file in src/lessons, validates it, and sorts the valid ones by classNumber.
// Invalid files are NOT dropped silently: they are returned with their errors so the app can
// show a clear error for that lesson (CLAUDE.md rule 7).

import type { Lesson } from '../types/lesson';
import { validateLessonData } from './lessonSchema';

export interface InvalidLessonFile {
  /** File name without ".json", e.g. "class-01". */
  fileId: string;
  errors: string[];
}

export interface LoadedLessons {
  lessons: Lesson[];
  invalid: InvalidLessonFile[];
  /** Non-fatal problems, e.g. a diagram type the app cannot draw yet. */
  warnings: string[];
}

// Vite bundles every matching file at build time. `eager` = include them directly (no lazy loading).
const lessonModules = import.meta.glob<unknown>('../lessons/*.json', {
  eager: true,
  import: 'default',
});

function fileIdFromPath(path: string): string {
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.json$/, '');
}

function loadAll(): LoadedLessons {
  const lessons: Lesson[] = [];
  const invalid: InvalidLessonFile[] = [];
  const warnings: string[] = [];

  for (const [path, data] of Object.entries(lessonModules)) {
    const fileId = fileIdFromPath(path);
    const result = validateLessonData(fileId, data);
    if (result.ok) {
      lessons.push(result.lesson);
      warnings.push(...result.warnings.map((w) => `${fileId}: ${w}`));
    } else {
      invalid.push({ fileId, errors: result.errors });
    }
  }

  lessons.sort((a, b) => a.classNumber - b.classNumber);
  invalid.sort((a, b) => a.fileId.localeCompare(b.fileId));
  return { lessons, invalid, warnings };
}

let cache: LoadedLessons | undefined;

/** Returns all lessons (validated once, then cached). */
export function loadLessons(): LoadedLessons {
  cache ??= loadAll();
  return cache;
}
