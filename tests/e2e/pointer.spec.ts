/// <reference lib="dom" />
// The pointer line never shakes (docs/UI_V2_1.md section 1, PROMPTS-PART22.md Phase 82):
//   · scrolling the page in 1 px steps for 300 px does not change the path's `d` at all
//   · resizing 1440 → 1024 → 1440: the dot stays on the anchor and the start on the bubble's tail
//     (±1 px)

import { expect, test, type Page } from '@playwright/test';

const STEPS = ['/#/lesson/class-06/8', '/#/lesson/class-03/15', '/#/lesson/class-03/5'];

async function settle(page: Page) {
  await page.waitForTimeout(900);
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const body = document.querySelector('.diagram-panel .anim__body') as HTMLElement;
    const path = body.querySelector('.bubble-pointer path')?.getAttribute('d') ?? null;
    const dot = body.querySelector('.bubble-pointer__dot');
    const br = body.getBoundingClientRect();
    const tail = body.querySelector('.bubble__tail')?.getBoundingClientRect();
    const anchor = body.querySelector('.bubble-anchor')?.getBoundingClientRect();
    const start = path ? (/M(-?[\d.]+) (-?[\d.]+)/.exec(path)?.slice(1).map(Number) ?? null) : null;
    return {
      d: path,
      start: start ? [(start[0] ?? 0) + br.left, (start[1] ?? 0) + br.top] : null,
      tail: tail ? [(tail.left + tail.right) / 2, (tail.top + tail.bottom) / 2] : null,
      dot: dot ? [Number(dot.getAttribute('cx')) + br.left, Number(dot.getAttribute('cy')) + br.top] : null,
      anchor: anchor ? [anchor.left, anchor.top, anchor.right, anchor.bottom] : null,
    };
  });
}

for (const url of STEPS) {
  test(`the line does not move on scroll, and stays attached on resize: ${url}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url);
    await page.locator('.diagram-panel .anim-counter').first().waitFor();
    const pause = page.getByRole('button', { name: /^Pause/ });
    if (await pause.count()) await pause.first().click();
    await settle(page);
    const before = await geometry(page);
    expect(before.d, 'a pointer line is drawn').not.toBeNull();
    // 300 one-pixel scroll steps; the path must not change at all
    const changed = await page.evaluate(async () => {
      const path = () => document.querySelector('.diagram-panel .bubble-pointer path')?.getAttribute('d');
      const first = path();
      let moved = 0;
      for (let k = 0; k < 300; k++) {
        window.scrollBy(0, 1);
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        if (path() !== first) moved++;
      }
      return moved;
    });
    expect(changed, 'frames where the path changed while scrolling').toBe(0);
    // resize 1440 → 1024 → 1440
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 700 });
      await settle(page);
      const g = await geometry(page);
      expect(g.d).not.toBeNull();
      const [sx, sy] = g.start as number[];
      const [tx, ty] = g.tail as number[];
      expect(Math.abs((sx as number) - (tx as number)), `start x at ${width}`).toBeLessThanOrEqual(1);
      expect(Math.abs((sy as number) - (ty as number)), `start y at ${width}`).toBeLessThanOrEqual(1);
      const [x, y] = g.dot as number[];
      const [l, t, r, b] = g.anchor as number[];
      expect((x as number) >= (l as number) - 1 && (x as number) <= (r as number) + 1 && (y as number) >= (t as number) - 1 && (y as number) <= (b as number) + 1, `the dot on the anchor at ${width}`).toBe(true);
    }
  });
}
