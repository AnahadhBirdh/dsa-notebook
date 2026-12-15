// A class read like a chapter of the notes (docs/UI_V3.md): the Intro ("Today's content") and then
// Chapter 1, 2, 3 … — one chapter per section of the lesson. Step numbers stay the global ones from
// flattenSteps (the number in the URL), so old links, progress and notes keep working.

import type { Lesson, Section } from '../types/lesson.js';
import { flattenSteps } from './steps.js';

export interface Chapter {
  /** Position of the section in the lesson (0-based). */
  index: number;
  /** The class's "Today's content" section: shown as the Intro, not a numbered chapter. */
  isIntro: boolean;
  /** 1, 2, 3 … for chapters; 0 for the Intro. */
  number: number;
  /** "Intro" or "Chapter 2". */
  label: string;
  section: Section;
  title: string;
  /** Global step numbers (as in the URL) of the chapter's first and last step. */
  firstStep: number;
  lastStep: number;
  stepCount: number;
}

export interface ChapterPlace {
  chapter: Chapter;
  /** 1-based position of the step inside its chapter. */
  stepInChapter: number;
  stepsInChapter: number;
}

/** The first section is the Intro when it is "Today's content" or only shows the agenda. */
export function isIntroSection(section: Section, sectionIndex: number): boolean {
  if (sectionIndex !== 0) return false;
  if (/today.?s content/i.test(section.title)) return true;
  return section.steps.length > 0 && section.steps.every((s) => s.diagram.type === 'agenda');
}

export function listChapters(lesson: Lesson): Chapter[] {
  const flat = flattenSteps(lesson);
  let n = 0;
  return lesson.sections.map((section, index) => {
    const mine = flat.filter((f) => f.sectionIndex === index);
    const isIntro = isIntroSection(section, index);
    const number = isIntro ? 0 : ++n;
    return {
      index,
      isIntro,
      number,
      label: isIntro ? 'Intro' : `Chapter ${number}`,
      section,
      title: section.title,
      firstStep: mine[0]?.number ?? 0,
      lastStep: mine.at(-1)?.number ?? 0,
      stepCount: mine.length,
    };
  }).filter((c) => c.stepCount > 0);
}

/** The chapter a step (global number) is in, and where in it. */
export function chapterOf(lesson: Lesson, stepNumber: number): ChapterPlace | null {
  const chapter = listChapters(lesson).find((c) => stepNumber >= c.firstStep && stepNumber <= c.lastStep);
  if (!chapter) return null;
  return { chapter, stepInChapter: stepNumber - chapter.firstStep + 1, stepsInChapter: chapter.stepCount };
}

/** URL path of a class's page (its intro and chapters). `search` keeps flags such as "?review=1". */
export function classPath(lessonId: string, search = ''): string {
  return `/class/${lessonId}${search}`;
}
