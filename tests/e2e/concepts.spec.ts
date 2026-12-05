/// <reference lib="dom" />
// Theory pages (docs/LEARN_MODE.md "Theory pages", PROMPTS-PART20.md Phase 76): every concept page
// renders with its scenes and checks, every run block prints its expected output, and a pilot step's
// "Read the theory" card opens the page with a back link to that step. At 1280 and 375 px.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const dir = join(process.cwd(), 'src', 'concepts');
const pages = readdirSync(dir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const src = readFileSync(join(dir, f), 'utf8');
    return {
      id: /^id:\s*(.+)$/m.exec(src)?.[1]?.trim() ?? f.replace(/\.md$/, ''),
      scenes: (src.match(/^::scene\{/gm) ?? []).length,
      checks: (src.match(/^:::check\s*$/gm) ?? []).length,
      expects: [...src.matchAll(/<!--\s*expect:\s*(.*?)\s*-->/g)].map((m) => m[1] as string),
    };
  });

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

for (const width of [1280, 375]) {
  test.describe(`theory pages at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.setTimeout(120_000);

    for (const p of pages) {
      test(`${p.id}: scenes, checks and run blocks`, async ({ page }) => {
        await page.goto(`/#/concept/${p.id}`);
        await page.locator('#concept-title').waitFor();
        await expect(page.locator('.concept-scene')).toHaveCount(p.scenes);
        await expect(page.locator('.concept-check')).toHaveCount(p.checks);
        // each scene shows its picture
        for (let k = 0; k < p.scenes; k++) await expect(page.locator('.concept-scene').nth(k).locator('svg, .scene').first()).toBeVisible();
        // a check answers with Right! / Not quite.
        const first = page.locator('.concept-check').first();
        await first.locator('.checkpoint__btn').first().click();
        await expect(first.locator('.concept-check__why')).toContainText(/Right!|Not quite\./);
        // run blocks print what the page says they print
        const runs = page.locator('.concept-run');
        await expect(runs).toHaveCount(p.expects.length);
        for (let k = 0; k < p.expects.length; k++) {
          await runs.nth(k).getByRole('button', { name: '▶ Run' }).click();
          const out = runs.nth(k).locator('.pg-output__text');
          await expect(out).toBeVisible({ timeout: 30_000 });
          expect(squash((await out.textContent()) ?? '')).toBe(squash(p.expects[k] as string));
        }
      });
    }

    test('the theory card on a pilot step opens its page, with a way back', async ({ page }) => {
      const lesson = JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', 'class-06.json'), 'utf8')) as { sections: { steps: { id: string }[] }[] };
      const n = lesson.sections.flatMap((s) => s.steps).findIndex((s) => s.id === 'tle-rule') + 1;
      await page.goto('/#/');
      await page.evaluate(() => localStorage.setItem('dsa-notebook:mode:v1', 'learn'));
      await page.goto(`/#/lesson/class-06/${n}`);
      const card = page.locator('.theory-card').first();
      await expect(card).toBeVisible();
      await card.click();
      await expect(page.locator('#concept-title')).toBeVisible();
      await page.getByRole('link', { name: /Back to/ }).first().click();
      await expect(page).toHaveURL(new RegExp(`/lesson/class-06/${n}$`));
    });
  });
}
