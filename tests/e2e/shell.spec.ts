/// <reference lib="dom" />
// UI v2 app shell (docs/UI_V2.md sections 2, 4, 5; PROMPTS-PART21.md Phase 78): the header nav,
// the three columns (step column under the lesson below 1100px, sidebar drawer below 760px), the
// step strip (aria-current="step", the current card in view), the step card's "Next: {title} →",
// and the keys: ← → move steps, Space plays / pauses.

import { expect, test } from '@playwright/test';

test('header: logo, the five nav pills, Learn / Revise, Ask', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/8');
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const name of ['Lessons', 'Practice', 'Playground', 'Theory']) await expect(nav.getByRole('link', { name })).toBeVisible();
  await expect(nav.getByRole('link', { name: /My Notes/ })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Lessons' })).toHaveClass(/is-active/);
  await expect(page.getByRole('group', { name: 'Mode' })).toBeVisible();
  const ask = page.locator('.app-header .ask-fab');
  await expect(ask).toBeVisible();
  await expect(ask).toHaveAccessibleName(/AI helper · not your mentor · can make mistakes/);
  // one header row: nothing overlaps
  const boxes = await page.evaluate(() =>
    ['.brand', '.main-nav', '.mode-switch', '.ask-fab'].map((s) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? [r.left, r.right, r.top, r.bottom] : null;
    }),
  );
  for (let a = 0; a < boxes.length; a++)
    for (let b = a + 1; b < boxes.length; b++) {
      const A = boxes[a] as number[];
      const B = boxes[b] as number[];
      const overlap = Math.min(A[1] as number, B[1] as number) > Math.max(A[0] as number, B[0] as number) && Math.min(A[3] as number, B[3] as number) > Math.max(A[2] as number, B[2] as number);
      expect(overlap, `header parts ${a} and ${b} overlap`).toBe(false);
    }
});

for (const [width, layout] of [
  [1440, 'three'],
  [1024, 'two'],
  [375, 'one'],
] as const) {
  test(`columns at ${width}px: ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#/lesson/class-06/8');
    await page.locator('#step-title').waitFor();
    const r = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect() ?? null;
      const course = box('.course');
      return { main: box('.lesson-main'), step: box('.step-col'), course, courseVisible: course !== null && getComputedStyle(document.querySelector('.course') as Element).visibility !== 'hidden' };
    });
    const main = r.main as DOMRect;
    const step = r.step as DOMRect;
    if (layout === 'three') expect(step.left).toBeGreaterThanOrEqual(main.right);
    else expect(step.top).toBeGreaterThanOrEqual(main.bottom - 1);
    if (layout === 'one') {
      expect(r.courseVisible).toBe(false);
      await page.getByRole('button', { name: 'Course' }).click();
      await expect(page.locator('.course')).toBeVisible();
      await expect(page.locator('.course .course__class.is-current')).toContainText('Class 6');
      await page.keyboard.press('Escape');
      await expect(page.locator('.course')).toBeHidden();
    } else {
      expect(r.courseVisible).toBe(true);
      expect((r.course as DOMRect).right).toBeLessThanOrEqual(main.left);
    }
    // nothing wider than the window
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('step strip: the current card has aria-current="step", the bar has one segment per step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/8');
  const strip = page.locator('.strip');
  await expect(strip.locator('[aria-current="step"]')).toContainText('Try it: will it TLE?');
  const cards = await strip.locator('.strip__card:not(.is-next)').count();
  await expect(strip.locator('.strip__seg')).toHaveCount(cards);
  await expect(strip.locator('.strip__card.is-next')).toContainText('NEXT SECTION');
});

test('step card: STEP n / N and "Next: {next title} →"; ← → move steps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/7');
  await expect(page.locator('.step-panel__count')).toHaveText('STEP 7 / 18');
  await expect(page.locator('.nav-btn--primary')).toContainText('Next: Try it: will it TLE?');
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/\/lesson\/class-06\/8$/);
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(/\/lesson\/class-06\/7$/);
});

test('Space plays and pauses the step animation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-03/5');
  await page.locator('.anim-counter').first().waitFor();
  const playBtn = page.locator('.diagram-panel .anim-btn--play').first();
  if ((await playBtn.getAttribute('aria-label')) === 'Pause') await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await page.keyboard.press(' ');
  await expect(playBtn).toHaveAttribute('aria-label', 'Pause');
  await page.keyboard.press(' ');
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
});
