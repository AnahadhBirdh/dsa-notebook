/// <reference lib="dom" />
// UI v3 (docs/UI_V3.md): every lesson's Class page lists its chapters (the sections after the
// Intro), each button opens the right step, and Start / Continue / Review follow the progress.
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Lesson {
  id: string;
  classNumber: number;
  sections: { title: string; steps: { id: string; diagram: { type: string } }[] }[];
}
const lessons: Lesson[] = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);

const isIntro = (s: Lesson['sections'][number], k: number) => k === 0 && (/today.?s content/i.test(s.title) || s.steps.every((st) => st.diagram.type === 'agenda'));

test('every Class page: its chapters, in order, each opening its first step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const lesson of lessons) {
    await page.goto(`/#/class/${lesson.id}`);
    const chapters = lesson.sections.map((s, k) => ({ s, k })).filter(({ s, k }) => !isIntro(s, k));
    const cards = page.locator('.v3-chapter');
    await expect(cards, lesson.id).toHaveCount(chapters.length);
    let first = 1;
    const firsts: number[] = [];
    lesson.sections.forEach((s, k) => {
      if (!isIntro(s, k)) firsts.push(first);
      first += s.steps.length;
    });
    for (let c = 0; c < chapters.length; c++) {
      await expect(cards.nth(c), lesson.id).toContainText(chapters[c]?.s.title.slice(0, 12) ?? '');
      await expect(cards.nth(c), lesson.id).toHaveAttribute('href', `#/lesson/${lesson.id}/${firsts[c]}`);
      await expect(cards.nth(c).locator('.v3-chapter__btn'), lesson.id).toHaveText('Start');
    }
    if (isIntro(lesson.sections[0] as Lesson['sections'][number], 0)) await expect(page.locator('.v3-class__intro'), lesson.id).toBeVisible();
  }
});

test('Start → Continue → Review follow the progress', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Class 3, chapter 1 = steps 2–5: see steps 2 and 3
  await page.goto('/#/lesson/class-03/2');
  await page.locator('#step-title').waitFor();
  await page.goto('/#/lesson/class-03/3');
  await page.locator('#step-title').waitFor();
  await page.goto('/#/class/class-03');
  const ch1 = page.locator('.v3-chapter').first();
  await expect(ch1.locator('.v3-chapter__btn')).toHaveText('Continue →');
  await expect(ch1).toHaveClass(/is-current/);
  await expect(ch1).toHaveAttribute('href', '#/lesson/class-03/4');
  await expect(ch1).toHaveAccessibleName(/2 of 4 steps done/);
  // see the rest of the chapter
  for (const n of [4, 5]) {
    await page.goto(`/#/lesson/class-03/${n}`);
    await page.locator('#step-title').waitFor();
  }
  await page.goto('/#/class/class-03');
  await expect(ch1.locator('.v3-chapter__btn')).toHaveText('Review');
  await expect(ch1.locator('.v3-chapter__n')).toHaveText('✓');
  await expect(ch1).toHaveAttribute('href', '#/lesson/class-03/2');
  // the home page's class card opens the Class page
  await page.goto('/#/');
  await page.locator('.home2-class', { hasText: 'Time Complexity 1' }).first().click();
  await expect(page).toHaveURL(/#\/class\/class-03$/);
  // ← All classes goes back to the journey
  await page.getByRole('link', { name: '← All classes' }).click();
  await expect(page).toHaveURL(/#\/$/);
});

test('unknown class → not found', async ({ page }) => {
  await page.goto('/#/class/class-99');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/not found|doesn/i);
});
