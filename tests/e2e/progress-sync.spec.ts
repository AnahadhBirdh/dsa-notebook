/// <reference lib="dom" />
// Auto-detect (PROMPTS-PART33.md, Phase 121), with the two /api functions answered by the test
// (no real GFG / LeetCode calls): usernames saved → sync → toast → ✓ GFG / ✓ LeetCode on the sheet
// with nothing ticked by hand; a site that fails keeps the old data; manual ticks only where allowed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { PracticeRegistry } from '../../src/types/registry';

const reg = JSON.parse(readFileSync(join(process.cwd(), 'src/data/practice-registry.json'), 'utf8')) as PracticeRegistry;
const find = (part: string) => {
  for (const c of reg.classes) for (const p of c.problems) if (p.url?.includes(part)) return { c, p };
  throw new Error(part);
};
const GFG = find('/problems/number-of-factors1435');
const LC = find('/problems/bulb-switcher');

async function fakeApis(page: Page, gfgOk = true) {
  await page.route('**/api/gfg-solved?**', (r) => (gfgOk ? r.fulfill({ json: [{ slug: 'number-of-factors1435' }] }) : r.fulfill({ status: 502, json: { error: 'down' } })));
  await page.route('**/api/leetcode-recent?**', (r) => r.fulfill({ json: [{ slug: 'bulb-switcher', timestamp: Math.floor(Date.now() / 1000) - 60 }] }));
  await page.route('**/api/gfg-calendar?**', (r) => (gfgOk ? r.fulfill({ json: {} }) : r.fulfill({ status: 502, json: { error: 'down' } })));
  // LeetCode's calendar holds today's accepted submission too
  await page.route('**/api/leetcode-calendar?**', (r) => {
    const d = new Date();
    return r.fulfill({ json: { [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]: 1 } });
  });
}

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test(`auto-detect at ${vp.width}: usernames → sync → ✓ GFG / ✓ LeetCode`, async ({ page }) => {
    await page.setViewportSize(vp);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await fakeApis(page);

    await page.goto('/#/practice/progress');
    await page.getByLabel('GeeksforGeeks username').fill('bad name!');
    await expect(page.getByText('Letters, digits, _ . - only')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await page.getByLabel('GeeksforGeeks username').fill('student_gfg');
    await page.getByLabel('LeetCode username').fill('student_lc');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.sync-toast')).toContainText('🔥 2 new problems detected — streak 1 day');
    await expect(page.locator('.pp-settings .pp-status')).toContainText('2 new problems found.');

    // the sheet shows how each was found, nothing ticked by hand
    await page.goto('/#/practice/problems');
    const gfgRow = page.locator(`.ps-class[data-class="${GFG.c.id}"]`);
    await gfgRow.locator('summary').click();
    await expect(gfgRow.locator('.ps-problem', { hasText: GFG.p.name }).locator('.ps-status')).toHaveText('✓ GFG');
    // a GFG problem has no manual tick
    await expect(gfgRow.locator('.ps-problem', { hasText: GFG.p.name }).getByRole('button')).toHaveCount(0);
    const lcRow = page.locator(`.ps-class[data-class="${LC.c.id}"]`);
    if (LC.c.id !== GFG.c.id) await lcRow.locator('summary').click();
    await expect(lcRow.locator('.ps-problem', { hasText: LC.p.name }).locator('.ps-status')).toHaveText('✓ LeetCode');
    await expect(gfgRow.locator('.ps-class__count')).toContainText('done');

    expect(await page.evaluate(() => localStorage.getItem('dsa-progress-active'))).toBe('student_gfg|student_lc');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dsa-progress-v1::student_gfg|student_lc') ?? '{}') as { solved: Record<string, { how: string; day: string | null }> });
    expect(Object.values(saved.solved).map((e) => e.how).sort()).toEqual(['gfg-import', 'leetcode']);
    expect(Object.values(saved.solved).find((e) => e.how === 'gfg-import')?.day).toBeNull();
    expect(errors).toEqual([]);
  });
}

test('a failing site: toast, old data kept, no crash', async ({ page }) => {
  await fakeApis(page, false);
  await page.goto('/#/practice/progress');
  await page.evaluate(() => {
    localStorage.setItem('dsa-progress-active', 'student_gfg|');
    localStorage.setItem('dsa-progress-v1::student_gfg|', JSON.stringify({ version: 1, solved: { 'x::y': { doneAt: '2026-12-01T10:00:00.000Z', day: '2026-12-01', how: 'self' } }, gfgUsername: 'student_gfg' }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.locator('.sync-toast')).toContainText("Couldn't reach GeeksforGeeks right now");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dsa-progress-v1::student_gfg|') ?? '{}') as { solved: Record<string, unknown> });
  expect(Object.keys(saved.solved)).toEqual(['x::y']);
});

test('manual ticks: InterviewBit asks "Did you get it Accepted?"; LeetCode offers "I solved this before"', async ({ page }) => {
  const ib = find('interviewbit.com/problems/loopcmpl');
  await page.goto('/#/practice/problems');
  const row = page.locator(`.ps-class[data-class="${ib.c.id}"]`);
  await row.locator('summary').click();
  const li = row.locator('.ps-problem', { hasText: ib.p.name }).first();
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Did you get it Accepted?');
    void d.dismiss();
  });
  await li.getByRole('button', { name: `Mark done: ${ib.p.name}` }).click();
  await expect(li.locator('.ps-status')).toHaveText('not done yet');
  page.once('dialog', (d) => void d.accept());
  await li.getByRole('button', { name: `Mark done: ${ib.p.name}` }).click();
  await expect(li.locator('.ps-status')).toHaveText('✓ self');
  await expect(row.locator('.ps-class__count')).toContainText(`1/${ib.c.problems.length} done`);
  // clicking the link never ticks anything
  await page.context().route(/^https:\/\/(?!localhost)/, (r) => r.fulfill({ body: 'stub' }));
  const popup = page.waitForEvent('popup');
  await li.locator('a.ps-problem__link').click();
  await (await popup).close();
  // survives a reload; undo asks first (it changes the streak)
  await page.reload();
  await row.locator('summary').click();
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Undo? This removes it from your streak.');
    void d.accept();
  });
  await li.getByRole('button', { name: `Undo: ${ib.p.name}` }).click();
  await expect(li.locator('.ps-status')).toHaveText('not done yet');

  const lcRow = page.locator(`.ps-class[data-class="${LC.c.id}"]`);
  if (LC.c.id !== ib.c.id) await lcRow.locator('summary').click();
  await expect(lcRow.locator('.ps-problem', { hasText: LC.p.name }).getByRole('button', { name: `I solved this before: ${LC.p.name}` })).toBeVisible();
});

// Phase 127 + the final check: progress belongs to the usernames. Switching between two accounts
// (twice) changes every number; nothing of one shows under the other's names.
test('switching accounts: each account shows only its own numbers (twice)', async ({ page }) => {
  const solved: Record<string, { slug: string }[]> = {
    anahadh: [{ slug: 'prime-number2314' }],
    akashwakfij6: [{ slug: 'number-of-factors1435' }, { slug: 'prime-number2314' }, { slug: 'power-using-recursion' }],
  };
  await page.route('**/api/gfg-solved?**', (r) => r.fulfill({ json: solved[new URL(r.request().url()).searchParams.get('u') ?? ''] ?? [] }));
  await page.route('**/api/leetcode-recent?**', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/gfg-calendar?**', (r) => r.fulfill({ json: {} }));
  await page.route('**/api/leetcode-calendar?**', (r) => r.fulfill({ json: {} }));
  await page.goto('/#/practice/progress');

  const as = async (gfg: string, lc: string, n: number) => {
    await page.getByLabel('GeeksforGeeks username').fill(gfg);
    await page.getByLabel('LeetCode username').fill(lc);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.pp-solved-line strong')).toHaveText(`${n} / 504`);
    await expect(page.locator('.pp-synced')).toHaveText(new RegExp(`^Synced as ${gfg} · ${lc} — \\d{2}:\\d{2}$`));
    expect(await page.evaluate(() => localStorage.getItem('dsa-progress-active'))).toBe(`${gfg}|${lc}`.toLowerCase());
  };
  for (let round = 0; round < 2; round++) {
    await as('akashwakfij6', 'Akash_7890', 3);
    await as('anahadh', 'AnahadhBirdh', 1);
  }
  await expect(page.locator('.pp-badge[data-badge="first"]')).toHaveClass(/is-earned/);

  // reset auto-detected (asks first), then it's found again by the resync
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Reset auto-detected for this account' }).click();
  await expect(page.locator('.pp-solved-line strong')).toHaveText('1 / 504');
});
