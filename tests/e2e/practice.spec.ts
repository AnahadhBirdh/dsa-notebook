/// <reference lib="dom" />
// Practice in a real browser (PROMPTS-PART13.md, Phase 49): the home page counts, one question of
// each kind solved, a "Based on" chip opened and closed, a wrong and a right submission to c01-q6,
// and progress that survives a reload. At 1280×800 and 375×812.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

import type { PracticeFile, Question } from '../../src/types/practice';

/** One Class option per lesson file (plus "All classes"). */
const LESSON_COUNT = readdirSync(join(process.cwd(), 'src', 'lessons')).filter((f) => f.endsWith('.json')).length;

const files = readdirSync(join(process.cwd(), 'src/practice'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src/practice', f), 'utf8')) as PracticeFile);
const all = files.flatMap((f) => f.questions);
const first = <K extends Question['kind']>(kind: K) => all.find((q) => q.kind === kind) as Question & { kind: K };
const SHOTS = join(process.cwd(), 'tests', 'e2e', 'screenshots');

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
  test.describe(`practice at ${vp.width}`, () => {
    test.use({ viewport: vp });

    test('opens on the next unsolved question; 69 questions; Class 3 has 11', async ({ page }) => {
      // pages v2.5: no hub page; the first visit opens a question, with the list on the left
      await page.goto('/#/practice');
      await expect(page.locator('#pr-q-title')).toBeVisible();
      await expect(page.getByRole('heading', { name: /Practice/ }).first()).toBeVisible();
      await expect(page.locator('.pr2-solved')).toContainText('0 of 69');
      // "All classes" + one per lesson (it grows as classes are added)
      await expect(page.getByLabel('Class').locator('option')).toHaveCount(LESSON_COUNT + 1);
      await page.getByLabel('Class').selectOption('class-03');
      await expect(page.locator('.pr2-row')).toHaveCount(11);
      expect(page.url()).toContain('class=class-03');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width + 1);
    });

    test('one question of each kind; Based on drawer; progress after reload', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      // mcq
      const mcq = first('mcq');
      await page.goto(`/#/practice/${mcq.id}`);
      await page.locator('.pr-option').nth(mcq.correct).click();
      await expect(page.locator('.pr-feedback')).toContainText('Correct');

      // numeric (with thousands separators)
      const num = first('numeric');
      await page.goto(`/#/practice/${num.id}`);
      await page.getByLabel('Your answer (a number)').fill(num.answer.toLocaleString('en-US'));
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('.pr-feedback')).toContainText('Correct');

      // formula: c03-q5 accepts (N^2+N)/2
      await page.goto('/#/practice/c03-q5');
      await page.getByLabel(/Your formula/).fill('(N^2+N)/2');
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('.pr-feedback')).toContainText('Correct');

      // output
      const out = first('output');
      await page.goto(`/#/practice/${out.id}`);
      await page.getByLabel(/What does it print/).fill(out.answer);
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('.pr-feedback')).toContainText('Correct');
      await expect(page.getByRole('button', { name: /Run it/ })).toBeVisible();

      // think
      const think = first('think');
      await page.goto(`/#/practice/${think.id}`);
      await page.getByRole('button', { name: 'Show model answer' }).click();
      await page.getByRole('button', { name: 'I had it' }).click();
      await expect(page.locator('.pr-feedback')).toContainText('solved');

      // code: c01-q6. "Based on" chip → the lesson step in the drawer → back
      await page.goto('/#/practice/c01-q6');
      await expect(page.locator('.pr-based .pr-chip')).toHaveCount(4);
      await page.locator('.pr-based .pr-chip').first().click();
      const drawer = page.getByRole('dialog');
      await expect(drawer).toBeVisible();
      await expect(drawer.locator('.diagram-panel')).toBeVisible();
      await drawer.getByRole('button', { name: 'Back to the question' }).click();
      await expect(drawer).toHaveCount(0);
      await expect(page.locator('#pr-q-title')).toBeVisible();

      // a wrong (too slow) submission, then the right one
      await expect(page.locator('.pg-editor .cm-content')).toBeVisible();
      await typeCode(page, 'int countFactors(int N){\n    int c=0;\n    for(int i=1; i<=N; i++){\n        if(N%i==0){ c++; }\n    }\n    return c;\n}');
      await page.getByRole('button', { name: 'Submit' }).click();
      await expect(page.locator('.pr-verdict')).toContainText('Time Limit Exceeded', { timeout: 30_000 });
      await expect(page.locator('.pr-verdict a').first()).toContainText('Class 1');
      const ref = (all.find((q) => q.id === 'c01-q6') as Question & { kind: 'code' }).code.reference;
      await typeCode(page, ref);
      await page.getByRole('button', { name: 'Submit' }).click();
      await expect(page.locator('.pr-verdict')).toContainText('Accepted', { timeout: 30_000 });
      if (vp.width < 400) await page.screenshot({ path: join(SHOTS, 'practice-c01-q6-375.png'), fullPage: true });

      // progress survives a reload: 6 solved
      await page.goto('/#/practice');
      await page.reload();
      await expect(page.locator('.pr2-solved')).toContainText('6 of 69');
      await page.goto('/#/practice/c01-q6');
      await page.reload();
      await expect(page.locator('.pr-chip-s.is-solved')).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('a wrong answer shows up in the review queue (due tomorrow)', async ({ page }) => {
      await page.goto('/#/practice/c03-q5');
      await page.getByLabel(/Your formula/).fill('N^2/2');
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('.pr-feedback')).toContainText('Not the same');
      // the review is due tomorrow: move the clock a day on
      await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('dsa-notebook:practice:v1') ?? '{}');
        raw.questions['c03-q5'].review.due = '2000-01-01';
        localStorage.setItem('dsa-notebook:practice:v1', JSON.stringify(raw));
      });
      await page.goto('/#/practice');
      await page.reload();
      await page.getByRole('button', { name: /to review/ }).click();
      await expect(page.locator('#pr-q-title')).toContainText((all.find((q) => q.id === 'c03-q5') as Question).title);
    });
  });
}
