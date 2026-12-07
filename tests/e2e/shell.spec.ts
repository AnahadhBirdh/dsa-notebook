/// <reference lib="dom" />
// UI v2 / v2.1 / v2.5 app shell (docs/UI_V2.md sections 2, 5; UI_V2_1.md sections 4, 6; UI_V2_5.md):
// the header nav, the columns (the side column under the stage below 1000px, one column below 760px), the
// steps tree in the sidebar (aria-current="step", keyboard), the step card's "Next: {title} →", and
// the keys: Space plays / pauses, ← → beats, Shift + ← → steps.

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

for (const [width, layout] of [
  [1440, 'three'],
  [900, 'two'],
  [375, 'one'],
] as const) {
  test(`columns at ${width}px: ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#/lesson/class-06/8');
    await page.locator('#step-title').waitFor();
    const r = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)?.getBoundingClientRect() ?? null;
      const tabs = document.querySelector('.rail__scroll');
      // UI v2.5: the stage and the side column (under the stage below 1000px)
      return { main: box('.v25-stage'), step: box('.v25-side'), rail: box('.rail-map'), railShown: tabs !== null && getComputedStyle(tabs).display !== 'none' };
    });
    const main = r.main as DOMRect;
    const step = r.step as DOMRect;
    if (layout === 'three') expect(step.left).toBeGreaterThanOrEqual(main.right);
    else expect(step.top).toBeGreaterThanOrEqual(main.bottom - 1);
    if (layout === 'one') {
      // phones: no rail; a bottom bar "MAP · Class 6 · Step 8 / 18" opens the map as a bottom sheet
      expect(r.railShown).toBe(false);
      const bar = page.locator('.map-bar');
      await expect(bar).toContainText('Class 6 · Step 8 / 18');
      await bar.click();
      const sheet = page.locator('#map-card');
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('[aria-current="step"]')).toContainText('Try it: will it TLE?');
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    } else {
      expect(r.railShown).toBe(true);
      expect((r.rail as DOMRect).right).toBeLessThanOrEqual(main.left);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('the map never scrolls the page or the rail: every class tab, every section, then a step', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#/lesson/class-03/15');
  await page.locator('#step-title').waitFor();
  // the page scrolled to a middle position
  const mid = await page.evaluate(() => {
    const y = Math.floor((document.documentElement.scrollHeight - innerHeight) / 2);
    window.scrollTo(0, y);
    return window.scrollY;
  });
  const state = () => page.evaluate(() => ({ y: window.scrollY, rail: (document.querySelector('.rail__scroll') as HTMLElement).scrollTop }));
  const before = await state();
  expect(before.y).toBe(mid);
  // clicks are sent as DOM events: Playwright's own click() would first scroll the target into view
  // (a reader can only click what they see; the check is that the APP never scrolls anything)
  const tabs = page.locator('.rail-tab');
  const n = await tabs.count();
  for (let k = 0; k < n; k++) {
    await tabs.nth(k).dispatchEvent('click');
    await expect(page.locator('#map-card')).toBeVisible();
    expect(await state(), `after class tab ${k}`).toEqual(before);
    const secs = page.locator('#map-card .map-sec__row');
    const m = await secs.count();
    for (let j = 0; j < m; j++) {
      await secs.nth(j).dispatchEvent('click');
      await page.waitForTimeout(30);
      expect(await state(), `after class tab ${k}, section ${j}`).toEqual(before);
    }
  }
  // a step in the card: it opens (a new step starts at the top of its page) and the card closes
  await page.locator('.rail-tab').nth(3).dispatchEvent('click');
  const step = page.locator('#map-card .map-step').first();
  if (!(await step.count())) await page.locator('#map-card .map-sec__row').first().dispatchEvent('click');
  await page.locator('#map-card .map-step').first().dispatchEvent('click');
  await expect(page.locator('#map-card')).toHaveCount(0);
  await expect(page).toHaveURL(/\/lesson\/class-/);
});

test('keyboard only: M opens the map, arrows move, Enter opens a step, Esc closes and focus returns to the tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/lesson/class-06/8');
  await page.locator('#step-title').waitFor();
  await page.locator('#step-title').click();
  await page.keyboard.press('m');
  const card = page.locator('#map-card');
  await expect(card).toBeVisible();
  // focus starts on the current step; ↓ moves to the next row (the next section), Enter opens it,
  // ↓ moves into its steps, Enter opens that step
  await expect(card.locator('[aria-current="step"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/lesson\/class-06\/9$/);
  await expect(card).toHaveCount(0);
  // M again, then Esc: focus goes back to the tab that opened the map
  await page.locator('.rail-tab.is-current').focus();
  await page.keyboard.press('Enter');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(page.locator('.rail-tab.is-current')).toBeFocused();
});

test('notebook: STEP n / N; footer "Next: {next title}"; ← → beats, Shift + ← → steps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/lesson/class-06/7');
  await expect(page.locator('.notebook__count')).toHaveText('STEP 7 / 18');
  await expect(page.locator('.v25-next')).toContainText('Next: Try it: will it TLE?');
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
  await expect(page.locator('.v25-next')).toContainText('Finish Class 6');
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
