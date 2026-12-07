/// <reference lib="dom" />
// Class 6.5 (Functions) in a real browser (PROMPTS-PART19.md "Check yourself"): fact(4) gets a box
// "fact: n = 4" that disappears on its return; void max shows the rule-7 error on line 16 first, then
// the fixed copy prints "max 20" / "max = 50"; a quiz hides its run until the guess, then shows main
// and sum in their own boxes; half(7) stops after printing 5. At 1280×800 and 375×812.

import { expect, test, type Page } from '@playwright/test';
import { restart } from './v25';

const url = (n: number) => `/#/lesson/class-06-5/${n}`;
const next = (page: Page) => page.getByRole('button', { name: 'Next beat' }).first().click();

/** Presses ▶| until the narration says `text` (at most `max` frames). */
async function stepUntil(page: Page, text: string, max = 80) {
  const narration = page.locator('.diagram-panel .narration').last();
  await expect(narration).not.toContainText('Running the code', { timeout: 30_000 });
  const pause = page.getByRole('button', { name: 'Pause' }).first();
  if (await pause.isVisible()) await pause.click();
  const seen: string[] = [];
  const nextBtn = page.getByRole('button', { name: 'Next beat' }).first();
  for (let k = 0; k < max; k++) {
    const now = (await narration.textContent()) ?? '';
    seen.push(now);
    if (now.includes(text)) return;
    if (await nextBtn.isDisabled()) break;
    await next(page);
  }
  throw new Error(`never narrated: ${text}\nseen:\n${seen.join('\n')}`);
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`Class 6.5 at ${vp.width}`, () => {
    test.use({ viewport: vp });
    test.setTimeout(120_000);

    test('the home page lists Class 6.5 right after Class 6 (the TC station of the journey)', async ({ page }) => {
      await page.goto('/#/');
      await page.locator('.home2-station').nth(1).click(); // station 2 of DSA 1: TC
      const text = (await page.locator('.home2-classes').textContent()) ?? '';
      const six = text.search(/CLASS 6(?!\.5)/);
      const sixFive = text.indexOf('CLASS 6.5');
      expect(sixFive).toBeGreaterThan(-1);
      expect(sixFive).toBeGreaterThan(six);
    });

    test('fact(4): a box "fact: n = 4" appears, returns 24, and is removed', async ({ page }) => {
      await page.goto(url(13));
      await page.locator('.crun').first().waitFor();
      await expect(page.locator('.v25-code .v25-card__meta')).toContainText('C');
      await stepUntil(page, 'fact(4): 4 is copied into n. fact gets its own box.');
      const top = page.locator('.cs-box.is-top');
      await expect(top).toContainText('fact');
      await expect(top).toContainText('n = 4');
      await expect(page.locator('.cs-box')).toHaveCount(2);
      await stepUntil(page, 'back on line 12, fact(4) becomes 24');
      await expect(page.locator('.cs-box')).toHaveCount(1);
      await expect(page.locator('.cs-box.is-top')).toContainText('main');
    });

    test('void max: the rule-7 error on line 16 first, then the fixed copy prints max 20 and max = 50', async ({ page }) => {
      await page.goto(url(15));
      await page.locator('.crun').first().waitFor();
      await expect(page.locator('.crun .pg-error')).toContainText('Line 16: max(50,40) returns nothing (void)');
      await expect(page.locator('.v25-code .code-line.is-active').first()).toContainText('printf("%d", max(50,40));');
      await stepUntil(page, 'max = 50', 120);
      await expect(page.locator('.crun .pg-output__text').first()).toContainText('max 20\nmax = 50');
    });

    test('Q12: the run is hidden until the guess; then main and sum have their own a and b', async ({ page }) => {
      await page.goto(url(27));
      await expect(page.locator('.crun-locked')).toBeVisible();
      await expect(page.locator('.crun-stack')).toHaveCount(0);
      await expect(page.locator('.code-line.is-active')).toHaveCount(0);
      await page.locator('.qpop__option', { hasText: '300' }).first().click();
      await page.locator('.qpop').getByRole('button', { name: 'Close', exact: true }).click();
      await expect(page.locator('.crun-locked')).toHaveCount(0);
      // after a guess the diagram shows the answer (its last frame): start the run from the top
      await restart(page);
      await stepUntil(page, 'sum gets its own box');
      const boxes = page.locator('.cs-box');
      await expect(boxes).toHaveCount(2);
      // UI v2.4: the 3D call stack, oldest (main) at the bottom, the newest box on top
      const top = page.locator('.cs-box.is-top');
      const under = page.locator('.cs-box:not(.is-top)');
      await expect(top).toContainText('sum');
      await expect(top).toContainText('a = 100');
      await expect(top).toContainText('b = 200');
      await expect(under).toContainText('main');
      await expect(under).toContainText('a = 10');
      await expect(under).toContainText('b = 5');
    });

    test('Q15: the error stays hidden until the guess', async ({ page }) => {
      await page.goto(url(30));
      await expect(page.locator('.crun-locked')).toBeVisible();
      await expect(page.locator('.crun .pg-error')).toHaveCount(0);
      await page.locator('.qpop__option', { hasText: 'Error' }).first().click();
      await expect(page.locator('.crun .pg-error')).toContainText('Line 2: a is already a variable of sum2');
    });

    test('half(7): prints 5, then stops "half ended without returning a value"', async ({ page }) => {
      await page.goto(url(33));
      await page.locator('.crun').first().waitFor();
      await stepUntil(page, 'half ended without returning a value', 120);
      await expect(page.locator('.crun .pg-output__text').first()).toHaveText('5\n');
    });

    test('Try it on factorial opens the playground in C with Input 4', async ({ page }) => {
      await page.goto(url(3));
      await page.locator('.v25-code').getByRole('link', { name: /Try it/ }).first().click();
      await expect(page.getByRole('radio', { name: 'C', exact: true })).toHaveAttribute('aria-checked', 'true');
      await page.getByRole('button', { name: '▶ Run' }).click();
      await expect(page.locator('.pg-output__text').first()).toHaveText('24');
    });
  });
}
