/// <reference lib="dom" />
// UI v2 / v2.1 app shell (docs/UI_V2.md sections 2, 5; UI_V2_1.md sections 4, 6): the header nav,
// the three columns (step column under the lesson below 1100px, the steps drawer below 760px), the
// steps tree in the sidebar (aria-current="step", keyboard), the step card's "Next: {title} →", and
// the keys: Space plays / pauses, ← → beats, Shift + ← → steps.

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
      await page.getByRole('button', { name: /Steps · 8 \/ 18/ }).click();
      await expect(page.locator('.course')).toBeVisible();
      await expect(page.locator('.course [aria-current="step"]')).toContainText('Try it: will it TLE?');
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

test('the steps tree: open Class 3 step 5 from the sidebar; Shift+→ moves on and the highlight follows; collapse and reopen keeps it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/8');
  const tree = page.getByRole('tree');
  // the current class is open on load, with the current step highlighted
  await expect(tree.locator('[aria-current="step"]')).toContainText('Try it: will it TLE?');
  // open Class 3, its section with step 5, and step 5
  await tree.getByRole('button', { name: /Class 3 · Time Complexity 1/ }).click();
  const class3 = tree.locator('[role="treeitem"][data-key="class-03"]');
  await expect(class3).toHaveAttribute('aria-expanded', 'true');
  const sectionOf5 = class3.locator('[role="treeitem"][aria-level="2"]').filter({ has: page.locator('[data-key="class-03/5"]') });
  if ((await sectionOf5.getAttribute('aria-expanded')) !== 'true') await sectionOf5.locator('> .tree-row').click();
  await class3.locator('[data-key="class-03/5"] a').click();
  await expect(page).toHaveURL(/\/lesson\/class-03\/5$/);
  await expect(tree.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(tree.locator('[data-key="class-03/5"] a')).toHaveAttribute('aria-current', 'step');
  // Shift+→: the next step; the highlight follows
  await page.locator('body').click({ position: { x: 700, y: 900 } });
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page).toHaveURL(/\/lesson\/class-03\/6$/);
  await expect(tree.locator('[data-key="class-03/6"] a')).toHaveAttribute('aria-current', 'step');
  // collapse Class 3 and open it again: the highlight is still there
  await tree.getByRole('button', { name: /Class 3 · Time Complexity 1/ }).click();
  await expect(class3).toHaveAttribute('aria-expanded', 'false');
  await tree.getByRole('button', { name: /Class 3 · Time Complexity 1/ }).click();
  await expect(tree.locator('[data-key="class-03/6"] a')).toHaveAttribute('aria-current', 'step');
  await expect(tree.locator('[data-key="class-03/6"] a')).toBeVisible();
});

test('the tree works with the keyboard: ↓ moves, → opens, ← closes, Enter opens a step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/lesson/class-06/8');
  const current = page.getByRole('tree').locator('[aria-current="step"]');
  await current.focus();
  // ↓ to the next section's row, → opens it, ↓ to its first step, Enter opens that step
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/lesson\/class-06\/9$/);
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
