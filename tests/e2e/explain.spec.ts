/// <reference lib="dom" />
// "Explain my code" in a real browser (PROMPTS-PART14.md, Phase 52): paste ex-triangle, play it,
// open a "Learn this" link and come back; open a share link (the code round-trips exactly); paste
// code with a stack (v6) and see the honest message. At 1280×800 and 375×812.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import lz from 'lz-string';

const { compressToEncodedURIComponent } = lz;

interface Fixture {
  id: string;
  code: string;
  entry: string;
  args: Record<string, number | number[]>;
}
const fixtures = (JSON.parse(readFileSync(join(process.cwd(), 'tests', 'explain-fixtures.json'), 'utf8')) as { fixtures: Fixture[] }).fixtures;
const fixture = (id: string) => fixtures.find((f) => f.id === id) as Fixture;

async function typeCode(page: Page, code: string) {
  const editor = page.locator('.pg-editor .cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

const counter = (page: Page) => page.locator('.lesson-stage .anim-counter');

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`explain at ${vp.width}`, () => {
    test.use({ viewport: vp });

    test('paste the triangle, play it, open a Learn this link and come back', async ({ page }) => {
      const f = fixture('ex-triangle');
      await page.goto('/#/explain');
      await expect(page.getByText('Explain my code: your code, explained by the app (not from the notes)')).toBeVisible();
      await typeCode(page, f.code);
      await page.getByRole('textbox', { name: 'Value of N' }).fill('4');
      await page.getByRole('button', { name: '✨ Explain my code' }).click();
      await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
      await expect(page.locator('.ex-pic__chip')).toHaveText('Picture: iteration table');
      await expect(page.locator('.ex-summary')).toContainText('O(N²)');
      // play a few frames, then jump to the end: Outer 4, Inner 10, Total 14
      await page.getByRole('button', { name: 'Play' }).click();
      await expect.poll(async () => Number(/Beat (\d+)/.exec((await counter(page).getAttribute('aria-label')) ?? '')?.[1] ?? '0'), { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
      await page.getByRole('button', { name: 'Pause' }).click();
      const total = Number(/of (\d+)/.exec((await counter(page).getAttribute('aria-label')) ?? '')?.[1] ?? '0');
      for (let k = 0; k < total && !(await page.getByRole('button', { name: 'Next beat' }).isDisabled()); k++) await page.getByRole('button', { name: 'Next beat' }).click();
      await expect(page.locator('.ex-pic .lrun__counts')).toContainText('Outer: 4');
      await expect(page.locator('.ex-pic .lrun__counts')).toContainText('Inner: 10');
      await expect(page.locator('.ex-pic .lrun__counts')).toContainText('Total: 14');
      // patterns link to Class 4; the step opens in the drawer, and Back returns to the code
      const learn = page.locator('.ex-learn');
      await expect(learn).toContainText('A loop from 1 to N');
      await expect(learn).toContainText('Inner loop up to the outer variable');
      await learn.getByRole('button', { name: /Class 4 › Nested: i up to N, j up to i/ }).click();
      const drawer = page.getByRole('dialog');
      await expect(drawer).toContainText('Class 4');
      await drawer.getByRole('button', { name: '← Back to my code' }).click();
      await expect(drawer).toHaveCount(0);
      await expect(page.locator('.ex-learn')).toBeVisible();
      expect(page.url()).toContain('#/explain');
    });

    test('a share link explains the same code, exactly', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
      const f = fixture('ex-rec-sum');
      const c = compressToEncodedURIComponent(JSON.stringify({ c: f.code, e: f.entry, a: { N: '4' } }));
      await page.goto(`/#/explain?c=${c}`);
      await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
      await expect(page.locator('.ex-pic__chip')).toHaveText('Picture: call stack');
      expect(await page.locator('.pg-editor .cm-content').evaluate((el) => (el as HTMLElement).innerText.replace(/\u200b/g, ''))).toBe(f.code);
      // Share puts the code back in the address bar; opening that link round-trips the code
      await page.getByRole('button', { name: 'Share' }).click();
      const shared = page.url();
      expect(shared).toContain('#/explain?c=');
      const other = await context.newPage();
      await other.goto(shared);
      await other.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
      expect(await other.locator('.pg-editor .cm-content').evaluate((el) => (el as HTMLElement).innerText.replace(/\u200b/g, ''))).toBe(f.code);
      await expect(other.locator('.ex-summary')).toContainText('O(N)');
      // the recursion: 4 frames at the deepest point
      const next = other.getByRole('button', { name: 'Next beat' });
      for (let k = 0; k < 6; k++) await next.click();
      await expect(other.locator('.ex-stack .lrun__counts')).toContainText('Deepest so far: 4');
    });

    test('a whole program with main: explains binarySearch with the range picture', async ({ page }) => {
      const v2 = (JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: { id: string; code: string }[] }).cases;
      const code = (v2.find((c) => c.id === 'bs-iter-main') as { code: string }).code;
      await page.goto('/#/explain');
      await typeCode(page, code);
      await expect(page.getByRole('combobox', { name: 'Run with' })).toHaveValue('main');
      await page.getByRole('button', { name: '✨ Explain my code' }).click();
      await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
      await expect(page.locator('.ex-banner')).toContainText('main sets up example data and calls binarySearch; here is how binarySearch works.');
      await expect(page.locator('.ex-summary')).toContainText('N = n (the number of elements in arr)');
      await page.locator('.ex-chapter', { hasText: 'binarySearch: Loop on low' }).click();
      await expect(page.locator('.ex-pic__chip')).toHaveText('Picture: range on array cells');
      await expect(page.locator('.pg-focus__line')).toContainText('Analysing binarySearch');
      await expect(page.locator('.pg-verdict')).toContainText('O(log N)');
      await expect(page.locator('.pg-space2')).toContainText('12 B');
    });

    test('code with a stack (v6): the honest message, a code map, no animation', async ({ page }) => {
      await page.goto('/#/explain');
      await typeCode(page, 'int total(stack<int>& st){\n    int s = 0;\n    while(!st.empty()){\n        s += st.top();\n        st.pop();\n    }\n    return s;\n}');
      await page.getByRole('button', { name: '✨ Explain my code' }).click();
      await expect(page.locator('.ex-honest')).toContainText("stack isn't supported in the playground yet: it comes with v6 (stacks, queues, heaps). I can't run or animate this code, but here is what I can tell from reading it.");
      await expect(page.locator('.ex-map')).toContainText('Lines 3-6: loop');
      await expect(page.locator('.lesson-stage')).toHaveCount(0);
    });
  });
}
