/// <reference lib="dom" />
// The home page (docs/HOME_V2_2.md, PROMPTS-PHASE91.md): first visit "Start Class 0 →" and no resume
// card; with progress "Continue Class N · step M →" and the resume card; the four numbers are
// counted from the content; stations are buttons (aria-pressed) that show their classes; the live
// tray demo uses the lesson's numbers; M anywhere opens the course map.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const lessons = readdirSync(join(process.cwd(), 'src', 'lessons')).filter((f) => f.endsWith('.json'));
const practice = readdirSync(join(process.cwd(), 'src', 'practice'))
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + (JSON.parse(readFileSync(join(process.cwd(), 'src', 'practice', f), 'utf8')) as { questions: unknown[] }).questions.length, 0);

test.use({ viewport: { width: 1440, height: 1000 } });

test('first visit: Start Class 0, no resume card, numbers from the content', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('link', { name: /Start Class 0/ })).toHaveAttribute('href', '#/lesson/class-00/1');
  await expect(page.locator('.home2-resume')).toHaveCount(0);
  const stats = page.locator('.home2-stats__v');
  await expect(stats.nth(0)).toHaveText(String(lessons.length));
  await expect(stats.nth(2)).toHaveText(String(practice));
  await expect(page.locator('.home2-feature').nth(1)).toContainText(`${practice} questions`);
});

test('with progress: Continue Class 6 · step 8 and the resume card', async ({ page }) => {
  for (let k = 1; k <= 7; k++) {
    await page.goto(`/#/lesson/class-06/${k}`);
    await page.locator('#step-title').waitFor();
    await page.waitForTimeout(100);
  }
  await page.goto('/#/');
  await expect(page.getByRole('link', { name: /Continue Class 6 · step 8/ })).toBeVisible();
  const resume = page.locator('.home2-resume');
  // UI v3: the resume card says the chapter and the step in it (step 8 = Chapter 2, its 5th of 5)
  await expect(resume).toContainText('Chapter 2');
  await expect(resume).toContainText('Step 5 of 5');
  await expect(resume).toContainText('next up:');
});

test('the journey: stations are buttons that show their classes', async ({ page }) => {
  await page.goto('/#/');
  const intro = page.locator('.home2-station').first();
  await intro.click();
  await expect(intro).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home2-class')).toHaveCount(3);
  await page.locator('.home2-station').nth(3).click();
  await expect(page.locator('.home2-classes')).toContainText('coming soon');
});

test('the showcase tray: picking O(N²) at N = 10⁵ stops auto-play and says TLE', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await card.getByRole('button', { name: 'O(N²)', exact: true }).click();
  await expect(card.locator('.showcase__title')).toHaveText('WILL IT FIT IN ONE SECOND? · TLE');
  await expect(card.getByRole('button', { name: 'Play the animations' })).toBeVisible();
  await card.getByRole('button', { name: 'O(N)', exact: true }).click();
  await expect(card.locator('.showcase__title')).toHaveText('WILL IT FIT IN ONE SECOND? · WORKS');
  await expect(card.locator('.showcase__say')).toContainText('10⁵ iterations');
});

test('M on the home page opens the Class page (UI v3: the chapters of the current class)', async ({ page }) => {
  await page.goto('/#/');
  await page.locator('.home2-hero__title').click();
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/\/class\/class-00$/);
  await expect(page.locator('.v3-chapter').first()).toBeVisible();
});
