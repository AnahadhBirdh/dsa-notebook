// Chapters (src/lib/chapters.ts, docs/UI_V3.md): every step is in exactly one chapter, in order,
// and chapterOf agrees with flattenSteps. Prints the table of every class (Intro yes / no, steps
// per chapter) so the Intro rule can be checked by eye.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chapterOf, classPath, listChapters } from '../src/lib/chapters';
import { validateLessonData } from '../src/lib/lessonSchema';
import { flattenSteps } from '../src/lib/steps';
import type { Lesson } from '../src/types/lesson';

const dir = join(process.cwd(), 'src/lessons');
const lessons = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
  const r = validateLessonData(f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown);
  return r.ok ? [r.lesson as Lesson] : [];
});

describe('chapters', () => {
  it('reads every lesson file', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(10);
  });

  for (const lesson of lessons)
    it(`${lesson.id}: every step in exactly one chapter, in order`, () => {
      const chapters = listChapters(lesson);
      const steps = flattenSteps(lesson);
      let next = 1;
      for (const c of chapters) {
        expect(c.firstStep).toBe(next);
        expect(c.lastStep - c.firstStep + 1).toBe(c.stepCount);
        next = c.lastStep + 1;
      }
      expect(next - 1).toBe(steps.length);
      // only the first can be the Intro; numbers count up from 1
      chapters.forEach((c, i) => {
        if (i > 0) expect(c.isIntro).toBe(false);
      });
      expect(chapters.filter((c) => !c.isIntro).map((c) => c.number)).toEqual(chapters.filter((c) => !c.isIntro).map((_, i) => i + 1));
      for (const f of steps) {
        const place = chapterOf(lesson, f.number);
        expect(place?.chapter.index).toBe(f.sectionIndex);
        expect(place?.chapter.section).toBe(f.section);
        expect(place && place.chapter.firstStep + place.stepInChapter - 1).toBe(f.number);
      }
      expect(chapterOf(lesson, 0)).toBeNull();
      expect(chapterOf(lesson, steps.length + 1)).toBeNull();
    });

  it('classPath keeps the query', () => {
    expect(classPath('class-03')).toBe('/class/class-03');
    expect(classPath('class-03', '?review=1')).toBe('/class/class-03?review=1');
  });

  it('prints the chapters of every class', () => {
    const rows = lessons.map((l) => {
      const ch = listChapters(l);
      const intro = ch[0]?.isIntro ? `yes (${ch[0].stepCount})` : 'no';
      return `| ${l.id} | ${intro} | ${ch.filter((c) => !c.isIntro).length} | ${ch.filter((c) => !c.isIntro).map((c) => c.stepCount).join(', ')} |`;
    });
    console.log(['| class | intro (steps) | chapters | steps per chapter |', '|---|---|---|---|', ...rows].join('\n'));
    // every class in the course today starts with "Today's content"
    expect(lessons.every((l) => listChapters(l)[0]?.isIntro)).toBe(true);
  });
});
