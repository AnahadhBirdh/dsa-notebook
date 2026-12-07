/// <reference lib="dom" />
// Languages in a real browser (PROMPTS-PART16.md, Phase 59): paste the Class 6.5 C file into the
// playground → "Looks like C: switch?" → the rule-7 error on line 92; fix that line → its output;
// open Explain my code on it. And C++ pasted while C is picked gets "Looks like C++: switch?".

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const cases = (JSON.parse(readFileSync(join(process.cwd(), 'tests', 'c-semantics.json'), 'utf8')) as { cases: { id: string; code: string }[] }).cases;
const broken = (cases.find((c) => c.id === 'class65-void-error') as { code: string }).code;
const fixed = (cases.find((c) => c.id === 'class65-run') as { code: string }).code;

async function typeCode(page: Page, code: string) {
  const editor = page.locator('.pg-editor .cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`languages at ${vp.width}`, () => {
    test.use({ viewport: vp });

    test('the Class 6.5 C file: detect C, rule 7 on line 92, fix it, run, explain', async ({ page }) => {
      await page.goto('/#/playground');
      await page.evaluate(() => localStorage.removeItem('dsa-notebook:lang:v1'));
      await page.reload();
      await expect(page.getByRole('radio', { name: 'C++' })).toHaveAttribute('aria-checked', 'true');
      await typeCode(page, broken);
      await expect(page.locator('.lang-hint')).toContainText('Looks like C: switch?');
      await page.getByRole('button', { name: 'Switch to C' }).click();
      await expect(page.getByRole('radio', { name: 'C', exact: true })).toHaveAttribute('aria-checked', 'true');
      await page.getByRole('button', { name: '▶ Run' }).click();
      // UI pages v2.5: the error is in the Output card's Errors tab
      const error = page.locator('.pg-error').first();
      await expect(error).toContainText('Line 92: max(50,40) returns nothing (void), so there is nothing to print. Rule 7: you cannot store or print a call to a void function.');
      await expect(error).toContainText('gcc says: invalid use of void expression');
      // fix line 92
      await typeCode(page, fixed);
      await page.getByRole('button', { name: '▶ Run' }).click();
      await expect(page.locator('.pg-output__text').first()).toHaveText('24\n120\n720\nsum = 30\nmax 20\nmax = 50\n');
      // Explain my code, in C (the line-by-line page, from the Complexity card)
      await page.getByRole('link', { name: 'Line-by-line explanation page →' }).click();
      await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
      await expect(page.getByRole('combobox', { name: 'Language' })).toHaveValue('c');
      await expect(page.locator('.ex-summary')).toBeVisible();
      await expect(page.locator('.code-dock .code-block__head')).toContainText('c');
    });

    test('C++ pasted while C is picked: "Looks like C++: switch?"', async ({ page }) => {
      await page.goto('/#/playground');
      await page.evaluate(() => localStorage.setItem('dsa-notebook:lang:v1', JSON.stringify({ version: 1, lang: 'c' })));
      await page.reload();
      await expect(page.getByRole('radio', { name: 'C', exact: true })).toHaveAttribute('aria-checked', 'true');
      await typeCode(page, '#include <iostream>\nusing namespace std;\nint main(){ cout << 5; return 0; }');
      await expect(page.locator('.lang-hint')).toContainText('Looks like C++: switch?');
      await page.getByRole('button', { name: 'Keep C' }).click();
      await expect(page.locator('.lang-hint')).toHaveCount(0);
    });

    test('Python and Java are shown as coming soon (the Explain page picker)', async ({ page }) => {
      await page.goto('/#/explain');
      const picker = page.getByRole('combobox', { name: 'Language' });
      await expect(picker.locator('option', { hasText: 'Python (coming soon)' })).toBeDisabled();
      await expect(picker.locator('option', { hasText: 'Java (coming soon)' })).toBeDisabled();
    });
  });
}
