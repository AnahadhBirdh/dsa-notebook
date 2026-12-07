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
    await expect(row.locator('.ps-problem__text')).toHaveText(withProblems.problems.map((p) => p.name));

    // v4: the name and the site chip link to the problem, in a new tab; links don't toggle Done
    const first = withProblems.problems[0]!;
    const link = row.locator('a.ps-problem__link').first();
    await expect(link).toHaveAttribute('href', first.url!);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toContainText('↗');
    await expect(row.locator('a.ps-chip-link').first()).toHaveAttribute('href', first.url!);
    await page.context().route(/^https:\/\/(?!dsa-notebook)/, (r) => r.fulfill({ body: 'stub' }));
    const popup = page.waitForEvent('popup');
    await link.click();
    await (await popup).close();
    const toggle = row.getByRole('button', { name: `Done: ${first.name}` }).first();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(row.locator('.ps-class__done')).toContainText('done');
    await page.reload();
    await row.locator('summary').click();
    await expect(row.getByRole('button', { name: `Done: ${first.name}` }).first()).toHaveAttribute('aria-pressed', 'true');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dsa-progress-v1') ?? '{}') as { solved?: Record<string, { how: string; day: string }> });
    expect(Object.values(saved.solved ?? {})).toEqual([expect.objectContaining({ how: 'self' })]);
    // undo asks first (it changes the streak); dismissing keeps it, accepting removes it
    page.once('dialog', (d) => {
      expect(d.message()).toBe('Undo? This removes it from your streak.');
      void d.dismiss();
    });
    await row.getByRole('button', { name: `Done: ${first.name}` }).first().click();
    await expect(row.getByRole('button', { name: `Done: ${first.name}` }).first()).toHaveAttribute('aria-pressed', 'true');
    page.once('dialog', (d) => void d.accept());
    await row.getByRole('button', { name: `Done: ${first.name}` }).first().click();
    await expect(row.getByRole('button', { name: `Done: ${first.name}` }).first()).toHaveAttribute('aria-pressed', 'false');

    // long names wrap inside the row (no sideways scroll), checked on the This Sem tab too
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/sem=curr/);
    await expect(page.locator('.ps-class')).toHaveCount(44);
    await expect(page.locator('.ps-summary')).toContainText(`${count('curr')} problems`);
    expect(count('prev') + count('curr')).toBe(528);
    const rows = page.locator('.ps-class:not(.is-empty) summary');
    for (let k = 0; k < (await rows.count()); k++) await rows.nth(k).click();
    const wide = await page.evaluate(() => [...document.querySelectorAll('.ps-problem')].filter((li) => li.scrollWidth > li.clientWidth + 1).length);
    expect(wide).toBe(0);

    // no sideways scroll on a phone
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
