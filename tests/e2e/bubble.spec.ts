/// <reference lib="dom" />
// The dialog bubble (docs/LEARN_MODE.md "The dialog bubble", PROMPTS-PART20.md Phase 71):
//   1. every frame of every animated diagram in every lesson resolves its anchor to a real element
//      (except a frame that is only the opening line)
//   2. at 1440, 1280, 1024, 768 and 375 px, for every frame of four steps: the bubble's box does not
//      intersect the picture's box at all, the pointer line's end dot is on the anchor, and (UI v2,
//      PROMPTS-PART21.md Phase 79) the line starts within 2 px of the centre of the bubble's tail

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { answerQuestion, restart } from './v25';

interface Step {
  id: string;
  diagram: { type: string };
  interaction?: { type: string };
}
interface Lesson {
  id: string;
  sections: { steps: Step[] }[];
}

const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);

/** Opens a step; unlocks a "guess first"; waits for a code run. Returns the frame count (0: not animated). */
async function open(page: Page, lessonId: string, n: number): Promise<number> {
  await page.goto(`/#/lesson/${lessonId}/${n}`);
  await page.locator('#step-title').waitFor();
  await answerQuestion(page); // the question pop-up (UI v2.5)
  // a two-level loop is the nested-rows scene (UI v2.5: no Table view, no .anim): not counted here
  const panel = page.locator('.diagram-panel');
  if (!(await panel.locator('.anim').count())) return 0;
  await expect(panel.locator('.narration').last()).not.toContainText('Running the code', { timeout: 30_000 });
  const pause = panel.getByRole('button', { name: 'Pause' });
  if (await pause.count()) await pause.first().click();
  const counter = panel.locator('.anim-counter').first();
  if (!(await counter.count())) return 1;
  await restart(page);
  if (await pause.count()) await pause.first().click();
  const text = (await counter.getAttribute('aria-label')) ?? '';
  await page.waitForTimeout(350); // the page settles (Restart scrolled it)
  return Number(/of (\d+)/.exec(text)?.[1] ?? '1');
}

async function nextFrame(page: Page) {
  const next = page.locator('.diagram-panel').getByRole('button', { name: 'Next beat' }).first();
  if (await next.isEnabled()) await next.click();
  await page.waitForTimeout(120);
}

test.describe('bubble anchors in every lesson', () => {
  test.setTimeout(30 * 60_000);
  test('every frame of every animated diagram resolves its anchor', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const missing: string[] = [];
    let frames = 0;
    for (const lesson of lessons) {
      const steps = lesson.sections.flatMap((s) => s.steps);
      for (let k = 0; k < steps.length; k++) {
        const count = await open(page, lesson.id, k + 1);
        for (let f = 0; f < count; f++) {
          if (f > 0) await nextFrame(page);
          const bubble = page.locator('.diagram-panel .bubble').last();
          if (!(await bubble.count())) continue;
          frames++;
          const found = await bubble.getAttribute('data-anchor-found');
          const onlyOpening = (await bubble.locator('.narration__line').count()) === 0;
          if (found !== 'yes' && !onlyOpening) missing.push(`${lesson.id} step ${k + 1} (${steps[k]?.diagram.type}) frame ${f + 1}`);
        }
      }
    }
    process.stdout.write(`\nBubble anchors: ${frames} frames checked, ${missing.length} without an anchor\n`);
    expect(missing).toEqual([]);
  });
});

const GEOMETRY_STEPS: [string, string][] = [
  ['class-03', 'it-6'],
  ['class-04', ''],
  ['class-06', 'sc-maxarr'],
  ['class-06', 'tle-try'],
];

const stepNumber = (lessonId: string, stepId: string) => {
  const lesson = lessons.find((l) => l.id === lessonId) as Lesson;
  if (!stepId) return 5; // Class 4 step 5
  return lesson.sections.flatMap((s) => s.steps).findIndex((s) => s.id === stepId) + 1;
};

for (const width of [1440, 1280, 1024, 768, 375]) {
  test(`the bubble never covers the picture, and points at its anchor (${width}px)`, async ({ page }) => {
    test.setTimeout(5 * 60_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems: string[] = [];
    for (const [lessonId, stepId] of GEOMETRY_STEPS) {
      const n = stepNumber(lessonId, stepId);
      const count = await open(page, lessonId, n);
      for (let f = 0; f < count; f++) {
        if (f > 0) await nextFrame(page);
        const where = `${lessonId} step ${n} frame ${f + 1}`;
        const g = await page.evaluate(() => {
          const panel = document.querySelector('.diagram-panel');
          const stage = panel?.querySelector('.anim__stage');
          const bubble = panel?.querySelector('.bubble');
          if (!stage || !bubble) return null;
          const s = stage.getBoundingClientRect();
          const b = bubble.getBoundingClientRect();
          const dot = panel?.querySelector('.bubble-pointer__dot');
          const host = panel?.querySelector('.anim__body')?.getBoundingClientRect();
          const anchor = document.querySelector('.bubble-anchor');
          const m = /M(-?[\d.]+) (-?[\d.]+)/.exec(panel?.querySelector('.bubble-pointer path')?.getAttribute('d') ?? '');
          const first = m && host ? [Number(m[1]) + host.left, Number(m[2]) + host.top] : null;
          const tail = bubble.querySelector('.bubble__tail')?.getBoundingClientRect();
          // a pointer that is not drawn (display: none in the lesson page) is not checked: its path
          // keeps old page coordinates, which only matter once the page scrolls (UI v3)
          const ptr = panel?.querySelector('.bubble-pointer');
          const drawn = ptr ? getComputedStyle(ptr).display !== 'none' && getComputedStyle(ptr).visibility !== 'hidden' : false;
          return {
            start: drawn ? first : null,
            tail: tail ? [(tail.left + tail.right) / 2, (tail.top + tail.bottom) / 2] : null,
            s: [s.left, s.top, s.right, s.bottom],
            b: [b.left, b.top, b.right, b.bottom],
            // UI v2.1: the pointer is drawn in stage-local coordinates (px from the stage body)
            dot: drawn && dot && host ? [Number(dot.getAttribute('cx')) + host.left, Number(dot.getAttribute('cy')) + host.top] : null,
            anchor: anchor ? ((r: DOMRect) => [r.left, r.top, r.right, r.bottom])(anchor.getBoundingClientRect()) : null,
          };
        });
        if (!g) continue;
        const [sl, st, sr, sb] = g.s as [number, number, number, number];
        const [bl, bt, br, bb] = g.b as [number, number, number, number];
        if (bl < sr && br > sl && bt < sb && bb > st) problems.push(`${where}: the bubble overlaps the picture`);
        if (g.start && g.tail) {
          const [sx, sy] = g.start as [number, number];
          const [cx, cy] = g.tail as [number, number];
          if (Math.hypot(sx - cx, sy - cy) > 2) problems.push(`${where}: the pointer starts at (${sx}, ${sy}), ${Math.round(Math.hypot(sx - cx, sy - cy))} px from the tail's centre (${cx}, ${cy})`);
        }
        if (g.dot && g.anchor) {
          const [x, y] = g.dot as [number, number];
          const [al, at, ar, ab] = g.anchor as [number, number, number, number];
          if (x < al - 2 || x > ar + 2 || y < at - 2 || y > ab + 2) problems.push(`${where}: the pointer ends at (${x}, ${y}), not on the anchor`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
}
