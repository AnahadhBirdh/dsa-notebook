/// <reference lib="dom" />
// The home showcase (docs/HOME_V2_3.md, Phase 92): tabs switch scenes, the progress bar fills, pause
// freezes the beat, the notes view is remembered after a reload, the Notes view shows the mentor's
// lines, auto-play stops off screen and with reduced motion, and the card never changes height.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 1000 } });

test('tabs switch scenes and the progress bar fills', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await expect(card).toHaveAttribute('data-scene', 'tray');
  const bar = card.locator('.showcase__tab-bar');
  const w0 = await bar.evaluate((el) => (el as HTMLElement).style.width);
  await page.waitForTimeout(1800);
  const w1 = await bar.evaluate((el) => (el as HTMLElement).style.width);
  expect(parseFloat(w1)).toBeGreaterThan(parseFloat(w0));
  await card.getByRole('tab', { name: /Halving/ }).click();
  await expect(card).toHaveAttribute('data-scene', 'halving');
  await expect(card.getByRole('tab', { name: /Halving/ })).toHaveAttribute('aria-selected', 'true');
  await expect(card.locator('.showcase__open')).toHaveAttribute('href', /#\/lesson\/class-03\/\d+/);
  // arrow keys move between tabs
  await card.getByRole('tab', { name: /Halving/ }).press('ArrowRight');
  await expect(card).toHaveAttribute('data-scene', 'nested');
  await expect(card.getByRole('tab', { name: /Nested loops/ })).toBeFocused();
});

test('pause freezes the beat; play continues', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await page.waitForTimeout(900);
  await card.getByRole('button', { name: 'Pause the animations' }).click();
  const beat = await card.getAttribute('data-beat');
  await page.waitForTimeout(2000);
  await expect(card).toHaveAttribute('data-beat', beat ?? '');
  await card.getByRole('button', { name: 'Play the animations' }).click();
  await expect(card).not.toHaveAttribute('data-beat', beat ?? '', { timeout: 3000 });
});

test('the notes view is remembered after a reload', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await card.getByRole('button', { name: 'Code', exact: true }).click();
  await expect(card.locator('.showcase__code')).toBeVisible();
  await page.reload();
  await expect(page.locator('.showcase .showcase__code')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Code', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test("the Notes view shows the mentor's lines from the lesson step", async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await card.getByRole('button', { name: 'Pause the animations' }).click();
  await expect(card.locator('.showcase__src')).toHaveText("CLASS 6 · MENTOR'S NOTES");
  await expect(card.locator('.showcase__ink').last()).toContainText('Code Iteration limit');
  await card.getByRole('tab', { name: /Loop/ }).click();
  await expect(card.locator('.showcase__ink').first()).toHaveText('# Calculating Iterations:');
});

test('auto-play stops while the card is off screen', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await expect(card).toHaveAttribute('data-running', 'true');
  await page.locator('.app-footer').scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('data-running', 'false');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(card).toHaveAttribute('data-running', 'true');
});

test('reduced motion: no auto-play, last beat shown, beat buttons step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await expect(card).toHaveAttribute('data-running', 'false');
  await expect(card).toHaveAttribute('data-beat', '11');
  await card.getByRole('button', { name: 'Previous beat' }).click();
  await expect(card).toHaveAttribute('data-beat', '10');
  await page.waitForTimeout(1200);
  await expect(card).toHaveAttribute('data-beat', '10');
});

test('the card keeps its height across scenes and views', async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('about:blank');
    await page.goto('/#/');
    const card = page.locator('.showcase');
    await card.getByRole('button', { name: 'Pause the animations' }).click();
    const heights = new Set<number>();
    for (const view of ['Notes', 'Code', 'Plain'])
      for (const tab of ['1-second tray', 'Loop', 'Halving', 'Nested loops', 'Call stack']) {
        await card.getByRole('button', { name: view, exact: true }).click();
        await card.getByRole('tab', { name: new RegExp(tab) }).click();
        heights.add(Math.round((await card.boundingBox())?.height ?? 0));
      }
    expect([...heights], `width ${width}`).toHaveLength(1);
  }
});

test('scenes 2–5: the Code view highlight follows the beats; the counter and labels are real text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const card = page.locator('.showcase');
  await card.getByRole('button', { name: 'Code', exact: true }).click();
  await card.getByRole('tab', { name: /Halving/ }).click();
  await expect(card).toHaveAttribute('data-beat', '7');
  await expect(card.locator('.showcase__code-line.is-on')).toContainText('while(i>1)');
  await expect(card.locator('.ctr-card__value')).toHaveText('4');
  await expect(card.locator('.half-row__label').first()).toHaveText('i = 16');
  for (let k = 0; k < 4; k++) await card.getByRole('button', { name: 'Previous beat' }).click();
  await expect(card).toHaveAttribute('data-beat', '3');
  await expect(card.locator('.showcase__code-line.is-on')).toContainText('i=i/2;');
  await expect(card.locator('.showcase__say')).toHaveText('i = 4 / 2 = 2. That was halving 3.');
  await card.getByRole('tab', { name: /Call stack/ }).click();
  await expect(card.locator('.cs-box__call')).toHaveText(['main()']);
  await expect(card.locator('.cs-box__vars')).toHaveText(['a = 24']);
  await expect(card.locator('.showcase__code-line.is-on')).toContainText('printf');
  await card.getByRole('tab', { name: /Nested loops/ }).click();
  await expect(card.locator('.grid-cell__t')).toHaveCount(16);
  await expect(card.locator('.ctr-card__small')).toHaveText('= N²');
  await card.getByRole('tab', { name: /Loop/ }).click();
  await expect(card.locator('.ctr-card__small')).toHaveText('9 <= 8 ✗');
});
