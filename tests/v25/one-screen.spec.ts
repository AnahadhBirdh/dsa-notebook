/// <reference lib="dom" />
// check:one-screen (docs/UI_V2_5.md section 6): every step of every lesson at 1440 × 900,
// 1366 × 768 and 1280 × 720:
//   scroll   document.scrollingElement.scrollHeight <= innerHeight (no page scroll)
//   scene    the scene area is at least 440px tall at 1440 × 900, 360px at 1280 × 720 (and 380px
//            at 1366 × 768, between the two)
//   code     steps with code: the Code and Variables cards are fully inside the viewport
//   nav      Back and Next are inside the viewport
// Checked with the step's question pop-up open (how a step first looks) and again after it closes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { lessons, openStep, RESULTS } from './lessons';

const SIZES = [
  { w: 1440, h: 900, scene: 440 },
  { w: 1366, h: 768, scene: 380 },
  { w: 1280, h: 720, scene: 360 },
];

for (const lesson of lessons)
  test(`one screen: ${lesson.id}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const steps = lesson.sections.flatMap((s) => s.steps);
    const rows: unknown[] = [];
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.w, height: size.h });
      for (const [k, step] of steps.entries()) {
        await openStep(page, lesson.id, k + 1);
        const measure = () =>
          page.evaluate(() => {
            const inView = (sel: string) => {
              const el = document.querySelector(sel);
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5;
            };
            const scene = document.querySelector('.v25-cardwrap .v24-scene');
            return {
              scroll: document.scrollingElement ? document.scrollingElement.scrollHeight - innerHeight : 0,
              scene: scene ? Math.round(scene.getBoundingClientRect().height) : 0,
              code: inView('.v25-code'),
              vars: inView('.v25-vars'),
              back: inView('.v25-back'),
              next: inView('.v25-next'),
            };
          });
        const first = await measure();
        // the question pop-up closed: the same again
        const popup = page.locator('.qpop__close');
        const second = (await popup.count()) ? (await popup.first().click(), await page.waitForTimeout(150), await measure()) : first;
        const worst = {
          scroll: Math.max(first.scroll, second.scroll),
          scene: Math.min(first.scene, second.scene),
          code: first.code !== false && second.code !== false,
          vars: first.vars !== false && second.vars !== false,
          back: first.back === true && second.back === true,
          next: first.next === true && second.next === true,
        };
        const hasCode = Boolean(step.code);
        rows.push({
          lesson: lesson.id,
          classNumber: lesson.classNumber,
          n: k + 1,
          id: step.id,
          size: `${size.w}×${size.h}`,
          scroll: worst.scroll,
          scene: worst.scene,
          ok: {
            scroll: worst.scroll <= 0,
            scene: worst.scene >= size.scene,
            code: !hasCode || (worst.code && worst.vars && first.code !== null),
            nav: worst.back && worst.next,
          },
        });
      }
    }
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(join(RESULTS, `one-screen-${lesson.id}.json`), JSON.stringify(rows));
  });
