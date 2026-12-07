/// <reference lib="dom" />
// Contrast and accessibility (docs/UI_V2.md section 9, UI_V2_2.md section 1, PROMPTS-PART23.md
// Phase 86): axe finds 0 colour-contrast problems (and no serious / critical issues) on the lesson
// screen (Class 6 step tle-try at beats 1 and 5), a code step, the home page, a
// theory page, practice and the playground, in the light theme and in the Night theme.

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page, label: string) {
  await page.waitForTimeout(600);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const bad = result.violations.filter((v) => v.id === 'color-contrast' || v.impact === 'serious' || v.impact === 'critical');
  const report = bad.map((v) => `${label}: ${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(report, report.join('\n')).toEqual([]);
}

test.use({ viewport: { width: 1440, height: 1080 } });

test('lesson screen: tle-try beats 1 and 5 (Learn)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/lesson/class-06/8');
  await page.locator('.diagram-panel .anim-counter').first().waitFor();
  await audit(page, 'tle-try beat 1');
  await page.locator('.state-panel__row', { hasText: 'O(N²)' }).click();
  await expect(page.locator('.anim-counter').first()).toHaveAttribute('aria-label', /Beat 5 of 5/);
  await audit(page, 'tle-try beat 5');
});

test('lesson screen, a code step, home, a theory page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  await audit(page, 'home');
  await page.goto('/#/lesson/class-06/8');
  await page.locator('#step-title').waitFor();
  await audit(page, 'tle-try');
  await page.goto('/#/lesson/class-03/15');
  await page.locator('.code-block').first().waitFor();
  await audit(page, 'class 3 step 15 (code)');
  await page.goto('/#/concept/instructions-and-tle');
  await page.locator('#concept-title').waitFor();
  await audit(page, 'theory page');
});

for (const theme of ['light', 'night'] as const)
  test(`${theme} theme: home, a lesson step, a theory page, practice, playground`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/');
    await page.evaluate((t) => {
      localStorage.setItem('dsa-notebook:theme:v1', t);
      // one solve, so My Progress shows its full page (ring, heatmap, badges, lists)
      const day = new Date();
      const d = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      localStorage.setItem('dsa-progress-active', '|');
      localStorage.setItem('dsa-progress-v1::|', JSON.stringify({ version: 1, solved: { 'leetcode:bulb-switcher': { doneAt: day.toISOString(), day: d, how: 'leetcode' } } }));
    }, theme);
    await page.reload();
    for (const [url, label] of [
      ['/#/', 'home'],
      ['/#/lesson/class-06/8', 'tle-try'],
      ['/#/lesson/class-03/15', 'a code step'],
      ['/#/concept/instructions-and-tle', 'theory page'],
      ['/#/practice', 'practice'],
      ['/#/practice/problems', 'problem sheet'],
      ['/#/practice/progress', 'my progress'],
      ['/#/playground', 'playground'],
    ] as const) {
      await page.goto(url);
      await page.waitForTimeout(800);
      expect(await page.evaluate(() => document.documentElement.dataset.theme ?? 'light')).toBe(theme);
      await audit(page, `${label} (${theme})`);
    }
  });
