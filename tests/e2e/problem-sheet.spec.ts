/// <reference lib="dom" />
// The problem sheet (#/practice/problems, PROMPTS-REGISTRY-V3.md): Prev Sem 66 classes, This Sem 44,
// 528 problems in all, classes without problems greyed out, names exactly as in the file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { PracticeRegistry } from '../../src/types/registry';

const reg = JSON.parse(readFileSync(join(process.cwd(), 'src/data/practice-registry.json'), 'utf8')) as PracticeRegistry;
const count = (b: 'prev' | 'curr') => reg.classes.filter((c) => c.batch === b).reduce((n, c) => n + c.problems.length, 0);

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test(`problem sheet at ${vp.width}: two semesters, 528 problems`, async ({ page }) => {
    await page.setViewportSize(vp);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // reachable from the practice page
    await page.goto('/#/practice');
    await page.getByRole('link', { name: /Problem sheet/ }).click();
    await expect(page).toHaveURL(/#\/practice\/problems$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Problem sheet' })).toBeVisible();
    await expect(page.getByText(/not from the class notes/)).toBeVisible();

    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.ps-class')).toHaveCount(66);
    await expect(page.locator('.ps-summary')).toContainText(`${count('prev')} problems`);
    const emptyPrev = reg.classes.filter((c) => c.batch === 'prev' && !c.problems.length).length;
    await expect(page.locator('.ps-class.is-empty')).toHaveCount(emptyPrev);
    await expect(page.locator('.ps-class.is-empty').first()).toHaveAttribute('aria-disabled', 'true');

    // a class opens to its problems, names exactly as in the file
    const withProblems = reg.classes.find((c) => c.batch === 'prev' && c.problems.length > 0)!;
    const row = page.locator(`.ps-class[data-class="${withProblems.id}"]`);
    await row.locator('summary').click();
    await expect(row.locator('.ps-problem__name')).toHaveText(withProblems.problems.map((p) => p.name));

    await tabs.nth(1).click();
    await expect(page).toHaveURL(/sem=curr/);
    await expect(page.locator('.ps-class')).toHaveCount(44);
    await expect(page.locator('.ps-summary')).toContainText(`${count('curr')} problems`);
    expect(count('prev') + count('curr')).toBe(528);

    // no sideways scroll on a phone
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
