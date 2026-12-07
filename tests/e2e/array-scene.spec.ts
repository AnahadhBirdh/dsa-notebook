/// <reference lib="dom" />
// Part 30 (PROMPTS-PART30.md, Phase 116): Trapping Rain Water in the Playground. The scene draws
// the cells, the left / right pointers on every beat and the range still to check; the pointers
// match the Variables on every beat (sync); Complexity says O(N) / O(1) and the measured
// iterations grow ×10 when N grows ×10. The scene is never empty.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const TRAP = readFileSync(join(process.cwd(), 'src', 'lib', 'arrayScene.test.ts'), 'utf8').match(/export const TRAP = `([\s\S]*?)`;/)?.[1] ?? '';

async function runTrap(page: Page, values = '[5,2,8,1,9,3,7,4,10,6]') {
  await page.goto('/#/playground');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.locator('.cm-content').fill(TRAP);
  await page.locator('.pg-field--array input').fill(values);
  await page.getByRole('button', { name: '▶ Run' }).click();
  await expect(page.locator('.pg2-out')).toContainText('returned 23');
  await expect(page.locator('.aps-svg')).toBeVisible();
  const pause = page.getByRole('button', { name: 'Pause' });
  if (await pause.count()) await pause.first().click();
  const back = page.getByRole('button', { name: 'Back one beat' }).first();
  while (await back.isEnabled()) await back.click();
}

test.use({ viewport: { width: 1440, height: 900 } });

test('trap: cells, pointers and the shaded range on every beat, in sync with Variables', async ({ page }) => {
  await runTrap(page);
  const next = page.getByRole('button', { name: 'Next beat' }).first();
  const count = Number((await page.locator('.anim-counter').first().getAttribute('aria-label'))?.match(/of (\d+)/)?.[1] ?? 0);
  expect(count).toBeGreaterThan(30);
  const read = () =>
    page.evaluate(() => {
      const cells = [...document.querySelectorAll('.aps-cell')].map((c) => c.getAttribute('data-value'));
      const ptrs = Object.fromEntries([...document.querySelectorAll('.aps-ptr')].map((p) => [p.getAttribute('data-pointer'), Number(p.getAttribute('data-index'))]));
      const vars = Object.fromEntries(
        [...document.querySelectorAll('.v25-vars .vt-tile')].map((t) => [t.querySelector('.vt-tile__name')?.textContent ?? '', (t.querySelector('.vt-tile__value')?.textContent ?? '').trim()]),
      );
      const range = document.querySelector('.aps-range');
      return { cells, ptrs, vars, range: range ? [Number(range.getAttribute('data-from')), Number(range.getAttribute('data-to'))] : null };
    });
  // the Variables card follows the scene one render later: wait (briefly) until both show this beat
  const agree = (st: Awaited<ReturnType<typeof read>>) => ['left', 'right'].every((n) => st.vars[n] === undefined || st.vars[n] === '—' || st.ptrs[n] === Number(st.vars[n]));
  for (let beat = 1; beat <= count; beat++) {
    await expect.poll(async () => agree(await read()), { timeout: 2000 }).toBe(true);
    const state = await read();
    expect(state.cells, `beat ${beat}: the cells`).toEqual(['5', '2', '8', '1', '9', '3', '7', '4', '10', '6']);
    for (const name of ['left', 'right']) {
      const v = state.vars[name];
      if (v === undefined || v === '—') continue;
      expect(state.ptrs[name], `beat ${beat}: ${name} in the scene = ${name} in Variables`).toBe(Number(v));
    }
    if (state.vars.right !== undefined && state.vars.left !== undefined) expect(state.range, `beat ${beat}: the range still to check`).toEqual([Number(state.vars.left), Number(state.vars.right)]);
    if (beat < count) await next.click();
  }
});

test('trap: Bars by default for height, Cells on the switch; the KEY is readable', async ({ page }) => {
  await runTrap(page);
  await expect(page.getByRole('radio', { name: 'Bars' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Cells' }).click();
  await expect(page.getByRole('radio', { name: 'Cells' })).toHaveAttribute('aria-checked', 'true');
  const key = page.locator('.v24-key');
  await expect(key).toContainText('cell = one element');
  await expect(key).toContainText('↓ left / ↓ right = the indexes');
  await expect(key).toContainText('shaded = still to check');
  // never cut off: every line fits inside the strip
  const cut = await key.evaluate((k) => [...k.querySelectorAll('.v24-key__line')].some((l) => l.scrollWidth > l.clientWidth + 1));
  expect(cut).toBe(false);
});

test('trap: the bubble explains the compares and the water', async ({ page }) => {
  await runTrap(page);
  const next = page.getByRole('button', { name: 'Next beat' }).first();
  const said: string[] = [];
  for (let k = 0; k < 14; k++) {
    said.push((await page.locator('.v24-bar').first().textContent()) ?? '');
    await next.click();
  }
  expect(said.join('\n')).toContain('left = 1, right = 9: height[1] = 2 < height[9] = 6, so the left side moves.');
  expect(said.join('\n')).toContain('height[1] = 2 < leftMax = 5, so water += 5 − 2 = 3 (water = 3).');
});

test('trap: Complexity O(N) / O(1), measured ×10 when N grows ×10, Will it TLE?', async ({ page }) => {
  await runTrap(page);
  const cx = page.locator('.pg2-cx');
  await expect(cx).toContainText('O(N)');
  await expect(cx).toContainText('O(1)');
  await expect(cx.locator('.pg2-bar')).toHaveCount(3);
  await expect(cx).toContainText('N = the size of height');
  await expect(cx.locator('.pg2-cx__growth')).toContainText(/×10 in N → about ×(9\.\d|10|11)/);
  await expect(cx.locator('.pg2-tle')).toContainText('fits');
});

test('the array input is one line, with a bigger box on ⤢', async ({ page }) => {
  await runTrap(page);
  const input = page.locator('.pg-field--array input');
  const h = await input.evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeLessThan(44);
  const editor = await page.locator('.pg2-editor__body').evaluate((el) => el.getBoundingClientRect().height);
  expect(editor).toBeGreaterThan(300);
  await page.getByRole('button', { name: 'Open a bigger box for height' }).click();
  await expect(page.locator('.pg-array-big')).toBeVisible();
});

test('a scene is never empty: plain code draws its variables', async ({ page }) => {
  await page.goto('/#/playground');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.locator('.cm-content').fill('int twice(int N) {\n  int d = N * 2;\n  return d;\n}\n');
  await page.getByRole('button', { name: '▶ Run' }).click();
  const pause = page.getByRole('button', { name: 'Pause' });
  if (await pause.count()) await pause.first().click();
  const back = page.getByRole('button', { name: 'Back one beat' }).first();
  while (await back.isEnabled()) await back.click();
  await expect(page.locator('.v24-scene .iso-strip')).toBeVisible();
  await expect(page.locator('.v24-scene .iso-strip')).toHaveAttribute('aria-label', /N = /);
});
