// The Playground's error text must be readable on its red box, in the light and the Night theme
// (it used to be pink text on a pink box).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const CODE = '#include <stdio.h>\nlong long memo[4][4][4];\nint main(void) {\n  printf("%d\\n", 1);\n  return 0;\n}\n';

for (const theme of ['light', 'night'] as const)
  test(`an error is readable (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('dsa-notebook:theme:v1', t), theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/playground');
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await page.keyboard.insertText(CODE);
    await page.getByRole('radio', { name: 'C', exact: true }).click();
    await page.getByRole('button', { name: /Run/ }).click();
    const error = page.locator('.pg2-out__body .pg-error');
    await expect(error).toContainText('Not supported in the playground yet: arrays with more than 2 dimensions');
    const [fg, bg] = await error.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    expect(fg).not.toBe(bg);
    const result = await new AxeBuilder({ page }).include('.pg2-out').withRules(['color-contrast']).analyze();
    expect(result.violations.map((v) => v.nodes.map((n) => n.target.join(' ')).join(', '))).toEqual([]);
  });

for (const theme of ['light', 'night'] as const)
  test(`asking about an error: the quoted code and error are readable (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => {
      localStorage.setItem('dsa-notebook:theme:v1', t);
      localStorage.setItem('dsa-notebook:assistant-privacy', '1');
    }, theme);
    await page.route('**/api/ask', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: 'Write the digits with a loop.', links: [] }) }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/playground');
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await page.keyboard.insertText(CODE);
    await page.getByRole('radio', { name: 'C', exact: true }).click();
    await page.getByRole('button', { name: /Run/ }).click();
    await page.getByRole('button', { name: /about this error/ }).click();
    const bubble = page.locator('.ask2-user').first();
    await expect(bubble.locator('.chat-code')).toContainText('long long memo[4][4][4];');
    await expect(bubble.locator('.ask-quote__error')).toContainText('arrays with more than 2 dimensions');
    const result = await new AxeBuilder({ page }).include('.ask2-user').withRules(['color-contrast']).analyze();
    expect(result.violations.map((v) => v.nodes.map((n) => n.target.join(' ')).join(', '))).toEqual([]);
  });
