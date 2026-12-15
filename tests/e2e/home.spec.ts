/// <reference lib="dom" />
// The home page (docs/HOME_V3.md): first visit "Start with Class 0" and no Continue card; with
// progress the Continue card; the class count is counted from the content; DSA 1 topics are
// buttons (aria-pressed) that show their classes, topics with no classes are disabled; the 3D
// pages show the mentor's own Class 1 lines and a loop computed with n % i; M opens the class map.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const lessons = readdirSync(join(process.cwd(), 'src', 'lessons')).filter((f) => f.endsWith('.json'));
const practice = readdirSync(join(process.cwd(), 'src', 'practice'))
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + (JSON.parse(readFileSync(join(process.cwd(), 'src', 'practice', f), 'utf8')) as { questions: unknown[] }).questions.length, 0);
const class1 = JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', 'class-01.json'), 'utf8')) as { sections: { steps: { id: string; notes: string[] }[] }[] };
const cf1 = class1.sections.flatMap((s) => s.steps).find((s) => s.id === 'cf-1');

test.use({ viewport: { width: 1440, height: 1000 } });

test('first visit: Start with Class 0, no Continue card, numbers from the content', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('link', { name: /Start with Class 0/ })).toHaveAttribute('href', '#/lesson/class-00/1');
  await expect(page.locator('.home3-resume')).toHaveCount(0);
  await expect(page.locator('.home3-pill')).toContainText(`${lessons.length} classes ready`);
  await expect(page.locator('.home3-tool').first()).toContainText(`${practice} questions`);
  await expect(page.locator('.home3-badge', { hasText: 'Start here' })).toHaveCount(1);
});

test('with progress: the Continue card names Class 6 · Chapter 2 · step 5 of 5', async ({ page }) => {
  for (let k = 1; k <= 7; k++) {
    await page.goto(`/#/lesson/class-06/${k}`);
    await page.locator('#step-title').waitFor();
    await page.waitForTimeout(100);
  }
  await page.goto('/#/');
  const resume = page.locator('.home3-resume');
  await expect(resume).toHaveAttribute('href', '#/lesson/class-06/8');
  await expect(resume).toContainText('Continue where you stopped');
  await expect(resume).toContainText('Class 6 · Chapter 2 · step 5 of 5');
  await expect(page.getByRole('link', { name: /Start with Class 0/ })).toHaveCount(0);
  // the course opens on the topic of the class in progress (TC), its card says In progress
  await expect(page.locator('.home3-topic.is-on')).toContainText('TC');
  await expect(page.locator('.home3-class.is-current')).toContainText('CLASS 6');
});

test('the course: topics are buttons that show their classes; topics with none are disabled', async ({ page }) => {
  await page.goto('/#/');
  const topics = page.locator('.home3-topic');
  await expect(topics.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home3-class')).toHaveCount(3);
  await topics.nth(1).click();
  await expect(topics.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home3-classes')).toContainText('CLASS 3.5');
  await expect(topics.nth(3)).toBeDisabled();
  await expect(page.locator('.home3-later')).toContainText('DSA 2');
  await page.locator('.home3-class', { hasText: 'CLASS 4' }).click();
  await expect(page).toHaveURL(/#\/class\/class-04$/);
});

test('the 3D pages: the mentor\'s Class 1 lines, and the loop computed for N = 24', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const pages = page.locator('.home3-pages');
  await expect(pages).toContainText(cf1?.notes[0] ?? 'missing');
  await expect(pages).toContainText('Class 1 · page 4');
  // reduced motion: the last frame, all 8 factors of 24 found
  await expect(page.locator('.home3-run__count')).toHaveText('c = 8');
  await expect(page.locator('.home3-cell.is-factor')).toHaveCount(8);
});

test('M on the home page opens the Class page (UI v3: the chapters of the current class)', async ({ page }) => {
  await page.goto('/#/');
  await page.locator('.home3-title').click();
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/\/class\/class-00$/);
  await expect(page.locator('.v3-chapter').first()).toBeVisible();
});

test('a phone: no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#/');
  await page.locator('.home3-title').waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
