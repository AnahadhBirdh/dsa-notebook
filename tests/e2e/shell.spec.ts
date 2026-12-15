/// <reference lib="dom" />
// The app shell around a lesson (docs/UI_V2.md sections 2, 5; UI_V2_1.md section 6; UI_V3.md):
// the header nav, the one column at every width, the chapter bar, M (the Class page), the
// footer's Next, and the keys: Space plays / pauses, ← → beats, Shift + ← → steps.

import { expect, test } from '@playwright/test';
import { restart } from './v25';

test('header: logo, the five nav pills, the moon, Ask (no Learn / Revise)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/8');
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const name of ['Lessons', 'Practice', 'Playground', 'Theory']) await expect(nav.getByRole('link', { name })).toBeVisible();
  await expect(nav.getByRole('link', { name: /My Notes/ })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Lessons' })).toHaveClass(/is-active/);
  await expect(page.getByRole('group', { name: 'Mode' })).toHaveCount(0);
  const ask = page.locator('.app-header .ask-fab');
  await expect(ask).toBeVisible();
  await expect(ask).toHaveAccessibleName(/AI helper · not your mentor · can make mistakes/);
  // one header row: nothing overlaps
  const boxes = await page.evaluate(() =>
    ['.brand', '.main-nav', '.theme-button', '.ask-fab'].map((s) => {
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

for (const width of [1440, 900, 375]) {
  test(`one column at ${width}px: chapter bar, the blocks in order, no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#/lesson/class-06/8');
    await page.locator('#step-title').waitFor();
    const r = await page.evaluate(() => {
      const top = (s: string) => document.querySelector(s)?.getBoundingClientRect().top ?? null;
      return { bar: top('.v3-bar'), title: top('#step-title'), read: top('.v3-read'), watch: top('.v3-watch'), foot: top('.v3-foot'), rail: document.querySelector('.rail, .rail-map, .nb-tab, .v25-side') !== null };
    });
    expect(r.rail).toBe(false);
    const order = [r.bar, r.title, r.read, r.watch, r.foot] as number[];
    for (let k = 1; k < order.length; k++) expect(order[k], `block ${k}`).toBeGreaterThan(order[k - 1] as number);
    await expect(page.locator('.v3-bar')).toContainText('Chapter 2');
    await expect(page.locator('.v3-bar__count')).toHaveText('Step 5 of 5');
    if (width < 760) await expect(page.locator('.v3-dots')).toBeHidden();
    else await expect(page.locator('.v3-dots a')).toHaveCount(5);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('M opens the Class page of the lesson on screen; ← Class N too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/lesson/class-06/8');
  await page.locator('#step-title').click();
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/#\/class\/class-06$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Time Complexity 4');
  await page.goBack();
  await page.locator('.v3-bar__class').click();
  await expect(page).toHaveURL(/#\/class\/class-06$/);
});

test('chapter bar and footer: "Next · Step k"; ← → beats, Shift + ← → steps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/lesson/class-06/7');
  await expect(page.locator('.v3-bar__count')).toHaveText('Step 4 of 5');
  await expect(page.locator('.v3-foot__next')).toContainText('Next · Step 5');
  await expect(page.locator('.v3-foot__next')).toContainText('Try it: will it TLE?');
  const counter = page.locator('.diagram-panel .anim-counter').first();
  await restart(page);
  if ((await page.locator('.anim-play').first().getAttribute('aria-label')) === 'Pause') await page.locator('.anim-play').first().click();
  await page.locator('#step-title').click();
  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveAttribute('aria-label', /Beat 2 of/);
  await page.keyboard.press('ArrowLeft');
  await expect(counter).toHaveAttribute('aria-label', /Beat 1 of/);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page).toHaveURL(/\/lesson\/class-06\/8$/);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(page).toHaveURL(/\/lesson\/class-06\/7$/);
});

test('the last step of a class: "Finish Class 6 ✓"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/lesson/class-06/18');
  await expect(page.locator('.v3-foot__next')).toContainText('Finish Class 6');
});

test('Space plays and pauses the step animation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-03/5');
  await page.locator('.anim-counter').first().waitFor();
  const playBtn = page.locator('.diagram-panel .anim-play').first();
  if ((await playBtn.getAttribute('aria-label')) === 'Pause') await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await page.keyboard.press(' ');
  await expect(playBtn).toHaveAttribute('aria-label', 'Pause');
  await page.keyboard.press(' ');
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
});
