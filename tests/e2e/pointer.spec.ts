/// <reference lib="dom" />
// UI v2.4 (docs/UI_V2_4_ALL.md section 1): the bubble bar sits above the scene, so the card shows no
// pointer line; the element a sentence is about is outlined (bubble-anchor) instead. The outline
// stays on the same element when the page scrolls and when the window is resized.
import { expect, test } from '@playwright/test';

const STEPS = ['/#/lesson/class-06/8', '/#/lesson/class-03/15', '/#/lesson/class-03/5'];

for (const url of STEPS)
  test(`no pointer line in the scene card; the anchor outline stays put: ${url}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url);
    await page.locator('.v24-card .v24-bar').first().waitFor();
    await page.waitForTimeout(900);
    const pointerShown = await page.evaluate(() => [...document.querySelectorAll('.v24-card .bubble-pointer')].some((el) => getComputedStyle(el).display !== 'none'));
    expect(pointerShown).toBe(false);
    const anchorText = () => page.evaluate(() => document.querySelector('.bubble-anchor')?.outerHTML.slice(0, 80) ?? null);
    const before = await anchorText();
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(300);
    expect(await anchorText()).toBe(before);
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.waitForTimeout(500);
    expect(await anchorText()).toBe(before);
  });
