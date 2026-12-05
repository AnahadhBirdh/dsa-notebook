/// <reference lib="dom" />
// Phase 94 (docs/HOME_V2_3.md section 5): axe finds 0 problems of any impact on the home page in
// every showcase scene and notes view, light and Night; the pause control and the tabs work with
// the keyboard only (Tab to the tabs, ←/→ between them, Tab to pause, Space toggles it).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 1000 } });

const TABS = ['1-second tray', 'Loop', 'Halving', 'Nested loops', 'Call stack'];

for (const theme of ['light', 'night'] as const) {
  test(`axe: 0 problems in every scene and view (${theme})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');
    await page.evaluate((t) => localStorage.setItem('dsa-notebook:theme:v1', t), theme);
    await page.reload();
    const card = page.locator('.showcase');
    await card.getByRole('button', { name: 'Pause the animations' }).click();
    const problems: string[] = [];
    for (const view of ['Notes', 'Code', 'Plain'])
      for (const tab of TABS) {
        await card.getByRole('button', { name: view, exact: true }).click();
        await card.getByRole('tab', { name: new RegExp(tab) }).click();
        await page.waitForTimeout(1300); // the notes finish writing in
        const r = await new AxeBuilder({ page }).include('.home2').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        for (const v of r.violations) problems.push(`${tab} / ${view}: ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
      }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('keyboard only: tabs with ←/→, Space on pause, every scene reachable', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('.showcase');
  // Tab from the page start until the selected scene tab has focus
  for (let k = 0; k < 40; k++) {
    await page.keyboard.press('Tab');
    if (await card.getByRole('tab', { selected: true }).evaluate((el) => el === document.activeElement)) break;
  }
  await expect(card.getByRole('tab', { name: /1-second tray/ })).toBeFocused();
  for (const [k, id] of ['loop', 'halving', 'nested', 'callstack', 'tray'].entries()) {
    await page.keyboard.press('ArrowRight');
    await expect(card, `ArrowRight ${k + 1}`).toHaveAttribute('data-scene', id);
    await expect(card.getByRole('tab', { selected: true })).toBeFocused();
  }
  await page.keyboard.press('ArrowLeft');
  await expect(card).toHaveAttribute('data-scene', 'callstack');
  // only the selected tab is in the Tab order, so the next Tab is the pause button
  await page.keyboard.press('Tab');
  const pause = card.getByRole('button', { name: 'Pause the animations' });
  await expect(pause).toBeFocused();
  await page.keyboard.press('Space');
  await expect(card.getByRole('button', { name: 'Play the animations' })).toBeFocused();
  await expect(card).toHaveAttribute('data-running', 'false');
  const beat = await card.getAttribute('data-beat');
  await page.waitForTimeout(1700);
  await expect(card).toHaveAttribute('data-beat', beat ?? '');
  await page.keyboard.press('Space');
  await expect(card).toHaveAttribute('data-running', 'true');
  // then: view switch → notes panel → bubble link (tray controls only on the tray)
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: 'Notes', exact: true })).toBeFocused();
  for (let k = 0; k < 3; k++) await page.keyboard.press('Tab');
  await expect(card.locator('.showcase__notes')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.locator('.showcase__open')).toBeFocused();
});
