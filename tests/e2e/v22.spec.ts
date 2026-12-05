/// <reference lib="dom" />
// UI v2.2 (docs/UI_V2_2.md, PROMPTS-PART23.md Phases 88–90):
//   · Phase 88: on every step of every lesson at 1440 × 900 and 1280 × 720, the Next button is fully
//     inside the window without scrolling
//   · Phase 89: on Class 6 sum4, tle-try and sc-maxarr the live state panel is inside the stage card,
//     below the code panel, and not in the step panel
//   · Phase 90: on every step at 1440 × 900, the empty space inside the stage's scene area is at most
//     120 px above or below its content (the report is printed)

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

interface Lesson {
  id: string;
  sections: { steps: { id: string }[] }[];
}
const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
])
  test(`Next is on screen without scrolling on every step at ${vp.width} × ${vp.height}`, async ({ page }) => {
    test.setTimeout(15 * 60_000);
    await page.setViewportSize(vp);
    const problems: string[] = [];
    for (const lesson of lessons) {
      const n = lesson.sections.flatMap((s) => s.steps).length;
      for (let k = 1; k <= n; k++) {
        await page.goto(`/#/lesson/${lesson.id}/${k}`);
        await page.locator('#step-title').waitFor();
        await page.evaluate(() => window.scrollTo(0, 0));
        const r = await page.evaluate(() => {
          const b = document.querySelector('.step-col .nav-btn--primary')?.getBoundingClientRect();
          return b ? { top: b.top, bottom: b.bottom, left: b.left, right: b.right, vh: innerHeight, vw: innerWidth } : null;
        });
        if (!r) problems.push(`${lesson.id} step ${k}: no Next button`);
        else if (r.top < 0 || r.bottom > r.vh || r.left < 0 || r.right > r.vw) problems.push(`${lesson.id} step ${k}: Next at ${Math.round(r.top)}–${Math.round(r.bottom)} (window ${r.vh})`);
      }
    }
    expect(problems).toEqual([]);
  });

for (const [url, label, title] of [
  ['/#/lesson/class-06/2', 'sum4', /Iterations|Variables/],
  ['/#/lesson/class-06/8', 'tle-try', /Iteration budget/],
  ['/#/lesson/class-06/17', 'sc-maxarr', /Memory/],
] as const)
  test(`the live state panel is in the stage, under the code panel: ${label}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(url);
    const panel = page.locator('.stage-card .lane-state');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-label', title);
    await expect(page.locator('.step-col .state-panel, .step-col .vars')).toHaveCount(0);
    // UI v2.4: under the scene card, beside the code (Code | Variables), never inside the card
    const card = await page.locator('.stage-card .v24-card').first().boundingBox();
    const box = await panel.boundingBox();
    expect((box?.y ?? 0) + 1).toBeGreaterThanOrEqual((card?.y ?? 0) + (card?.height ?? 0));
    expect(await panel.evaluate((el) => el.closest('.v24-under') !== null)).toBe(true);
    const codeBox = page.locator('.stage-card .lane-code');
    if (await codeBox.count()) {
      const code = await codeBox.boundingBox();
      expect((box?.x ?? 0) + 1).toBeGreaterThanOrEqual((code?.x ?? 0) + (code?.width ?? 0));
    }
  });

test('the scene area has at most 120 px of empty space above or below its content (every step, 1440 × 900)', async ({ page }) => {
  test.setTimeout(15 * 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems: string[] = [];
  let checked = 0;
  for (const lesson of lessons) {
    const n = lesson.sections.flatMap((s) => s.steps).length;
    for (let k = 1; k <= n; k++) {
      await page.goto(`/#/lesson/${lesson.id}/${k}`);
      await page.locator('#step-title').waitFor();
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        // UI v2.4: a scene card's area is at least 400 px with its picture centred; how much of it
        // the picture fills is checked by check:v24 (fill ratio), so only older stages are measured
        if (document.querySelector('.stage-card .v24-scene')) return null;
        const stage = document.querySelector<HTMLElement>('.stage-card .anim__stage') ?? document.querySelector<HTMLElement>('.stage-card .diagram-panel');
        if (!stage) return null;
        const s = stage.getBoundingClientRect();
        const kids = [...stage.children].map((c) => c.getBoundingClientRect()).filter((b) => b.height > 0);
        if (!kids.length) return null;
        const top = Math.min(...kids.map((b) => b.top));
        const bottom = Math.max(...kids.map((b) => b.bottom));
        // only what the scene area shows (it scrolls a taller picture inside itself)
        return { above: Math.max(0, top - s.top), below: Math.max(0, s.bottom - bottom), h: s.height };
      });
      if (!r) continue;
      checked++;
      if (r.above > 120 || r.below > 120) problems.push(`${lesson.id} step ${k}: ${Math.round(r.above)} px above, ${Math.round(r.below)} px below (scene area ${Math.round(r.h)} px)`);
    }
  }
  process.stdout.write(`\nStage fit: ${checked} steps checked, ${problems.length} with more than 120 px empty\n${problems.map((p) => `  ${p}`).join('\n')}\n`);
  expect(problems).toEqual([]);
});
