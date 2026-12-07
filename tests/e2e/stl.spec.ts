/// <reference lib="dom" />
// v4 STL and LeetCode format in a real browser (PROMPTS-PART18.md "Check yourself"): the student's
// findDuplicates runs and prints 20 10 (O(N) average, O(N) extra space); LeetCode Two Sum with
// Solution::twoSum, [2,7,11,15] and 9 returns [0,1]; the erase-front loop is O(N²) with its
// warning; accumulate + min_element + max_element with no loops is O(N). At 1280×800 and 375×812.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const golden = (JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v4.json'), 'utf8')) as { cases: { id: string; code: string }[] }).cases;
const code = (id: string) => (golden.find((c) => c.id === id) as { code: string }).code;

async function typeCode(page: Page, text: string) {
  const editor = page.locator('.pg-editor .cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
}

/** Pages v2.5: Run also analyses; the full verdict is under "How we know" in the Complexity card. */
async function analyse(page: Page) {
  await page.getByRole('button', { name: '▶ Run' }).click();
  await page.locator('.pg2-cx__details summary').click({ timeout: 60_000 });
  await expect(page.locator('.pg-verdict').first()).toBeVisible({ timeout: 60_000 });
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`STL at ${vp.width}`, () => {
    test.use({ viewport: vp });
    test.setTimeout(120_000);

    test("the student's findDuplicates: runs, prints 20 10, O(N) average and O(N) extra space", async ({ page }) => {
      await page.goto('/#/playground');
      await typeCode(page, code('find-duplicates-print'));
      await expect(page.locator('.pg-estimate')).toHaveCount(0);
      await page.getByRole('button', { name: '▶ Run' }).click();
      await expect(page.locator('.pg-output__text').first()).toHaveText('20 10 ');
      await analyse(page);
      const verdict = page.locator('.pg-verdict').first();
      await expect(verdict).toContainText('O(N) average');
      await expect(verdict).toContainText('O(N²) worst case if many hash collisions');
    });

    test('LeetCode Two Sum: Solution::twoSum, [2,7,11,15] and 9 → [0,1]', async ({ page }) => {
      await page.goto('/#/playground');
      await typeCode(page, code('lc-two-sum'));
      const run = page.getByRole('combobox', { name: 'Run' });
      await expect(run.locator('option', { hasText: 'Solution::twoSum(vector<int>& nums, int target)' })).toHaveCount(1);
      await run.selectOption({ label: 'Solution::twoSum(vector<int>& nums, int target)' });
      await page.locator('.pg-field--array input').first().fill('[2,7,11,15]');
      await page.getByRole('textbox', { name: 'Value of target' }).fill('9');
      await page.getByRole('button', { name: '▶ Run' }).click();
      await expect(page.locator('.pg-return')).toContainText('returned [0,1]');
    });

    test('the erase-front loop: O(N²) with the warning, not O(N)', async ({ page }) => {
      await page.goto('/#/playground');
      await typeCode(page, code('erase-front-loop'));
      await analyse(page);
      await expect(page.locator('.pg-verdict').first()).toContainText('O(N²)');
      await expect(page.locator('.pg-warnings')).toContainText('erase(begin()) in a loop is O(N²)');
    });

    test('accumulate + min_element + max_element with no loops: O(N), not O(1)', async ({ page }) => {
      await page.goto('/#/playground');
      await typeCode(page, code('accumulate-minmax'));
      await analyse(page);
      const time = page.locator('.pg-verdict > div').first();
      await expect(time).toContainText('O(N)');
      await expect(time).not.toContainText('O(1)');
    });

    test('Explain my code on Two Sum: the LeetCode banner and the hash table picture', async ({ page }) => {
      await page.goto('/#/explain');
      await typeCode(page, code('lc-two-sum'));
      await page.getByRole('button', { name: '✨ Explain my code' }).click();
      await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 60_000 });
      await expect(page.locator('.ex-banner')).toContainText('LeetCode-style class: here is how twoSum works.');
      await expect(page.locator('.ex-pic__chip')).toHaveText('Picture: hash table');
    });
  });
}
