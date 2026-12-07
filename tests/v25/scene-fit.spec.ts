/// <reference lib="dom" />
// check:scene-fit (docs/UI_V2_5.md section 6): on every beat of every step (1440 × 900), every
// drawn element's box is inside the scene area and does not overlap the KEY strip. "Drawn":
// SVG shapes and text, and HTML elements with their own text, border or background, that are
// visible (the part a scrolling box inside the scene shows; v25-fit itself does not count as one,
// so anything it would cut off is still found). The question pop-up is answered first ("Show me the answer"), so the scene is unlocked.
// Part 30: a scene is never empty: beat 1 must draw at least one element (besides the KEY).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { lessons, openStep, RESULTS } from './lessons';

for (const lesson of lessons)
  test(`scene fit: ${lesson.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const steps = lesson.sections.flatMap((s) => s.steps);
    const rows: unknown[] = [];
    for (const [k, step] of steps.entries()) {
      await openStep(page, lesson.id, k + 1);
      const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
      if (await show.count()) {
        await show.click();
        await page.locator('.qpop').getByRole('button', { name: 'Close', exact: true }).click();
        await page.waitForTimeout(200);
      }
      // a Learn checkpoint: answer it (any option), so the beats can move on
      const beats = await page.evaluate(() => {
        const n = /\d+\s*\/\s*(\d+)/.exec(document.querySelector('.anim-counter')?.textContent ?? '');
        return n ? Number(n[1]) : 1;
      });
      if (beats > 1) {
        await page.keyboard.press('r');
        await page.waitForTimeout(100);
        // restart may start playing: pause on beat 1
        const pause = page.locator('.v24-bar .anim-play', { hasText: 'Pause' });
        if (await pause.count()) await pause.first().click();
      }
      const problems: string[] = [];
      for (let b = 0; b < beats; b++) {
        const check = page.locator('.qpop.is-check .checkpoint__btn');
        if (await check.count()) {
          await check.first().click();
          const cont = page.locator('.qpop.is-check').getByRole('button', { name: 'Continue' });
          if (await cont.count()) await cont.click();
          await page.waitForTimeout(100);
          const pause = page.locator('.v24-bar .anim-play', { hasText: 'Pause' });
          if (await pause.count()) await pause.first().click();
        }
        await page.waitForTimeout(60);
        const found = await page.evaluate((beat) => {
          const scene = document.querySelector('.v25-cardwrap .v24-scene');
          if (!scene) return [];
          const s = scene.getBoundingClientRect();
          const keyEl = scene.querySelector(':scope > .v24-key');
          const key = keyEl ? keyEl.getBoundingClientRect() : null;
          const out: string[] = [];
          const shapes = 'rect, path, polygon, polyline, circle, ellipse, line, text, image, use';
          const nodes = [...scene.querySelectorAll<Element>(`.v25-fit ${shapes.split(', ').join(', .v25-fit ')}, .v25-fit *:not(svg *)`)];
          for (const el of nodes) {
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
            if (el.closest('[aria-hidden="true"][class*="sr-only"], .sr-only')) continue;
            // inside a closed <details> (the runnable version): not shown, only its summary is
            const det = el.closest('details');
            if (det && !det.open && !el.closest('summary')) continue;
            const isSvg = el instanceof SVGElement;
            if (!isSvg) {
              const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
              const box = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0;
              if (!own && !box) continue;
            } else if (el.closest('defs, clipPath, mask, pattern, marker')) continue;
            // a hidden ancestor (opacity 0) hides it too
            let hidden = false;
            for (let p = el.parentElement; p && p !== scene; p = p.parentElement) if (Number(getComputedStyle(p).opacity) === 0) hidden = true;
            if (hidden) continue;
            // what is shown of it: a box that scrolls inside the scene (a long list, a code panel)
            // clips what is scrolled out of view, which is not drawn outside the scene
            const full = el.getBoundingClientRect();
            let l = full.left;
            let t0 = full.top;
            let rr = full.right;
            let bb = full.bottom;
            for (let p = el.parentElement; p && p !== scene; p = p.parentElement) {
              const st = getComputedStyle(p);
              if (st.overflowX === 'visible' && st.overflowY === 'visible') continue;
              if (p.classList.contains('v25-fit')) continue;
              const c = p.getBoundingClientRect();
              l = Math.max(l, c.left);
              t0 = Math.max(t0, c.top);
              rr = Math.min(rr, c.right);
              bb = Math.min(bb, c.bottom);
            }
            const r = { left: l, top: t0, right: rr, bottom: bb, width: rr - l, height: bb - t0 };
            if (r.width < 0.5 || r.height < 0.5) continue;
            const name = `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]}${(el.textContent ?? '').trim() ? ` "${(el.textContent ?? '').trim().slice(0, 24)}"` : ''}`;
            const t = 1;
            if (r.left < s.left - t || r.right > s.right + t || r.top < s.top - t || r.bottom > s.bottom + t) out.push(`beat ${beat + 1}: ${name} outside the scene`);
            else if (key && r.left < key.right - t && r.right > key.left + t && r.top < key.bottom - t && r.bottom > key.top + t) out.push(`beat ${beat + 1}: ${name} over the KEY`);
            if (out.length > 3) break;
          }
          // Part 30: beat 1 draws something (an SVG shape or text, or an HTML box with text, a
          // border or a background), the KEY strip not counted
          if (beat === 0) {
            const drawn = [...scene.querySelectorAll<Element>('*')].some((el) => {
              if (el.closest('.v24-key')) return false;
              const cs = getComputedStyle(el);
              if (cs.visibility === 'hidden' || cs.display === 'none') return false;
              const r = el.getBoundingClientRect();
              if (r.width < 1 || r.height < 1) return false;
              if (el instanceof SVGElement) return !el.closest('defs, clipPath, mask, pattern, marker') && el.tagName !== 'svg' && el.tagName !== 'g';
              const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim());
              return own || cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0;
            });
            if (!drawn) out.push('beat 1: the scene draws nothing');
          }
          return out;
        }, b);
        problems.push(...found);
        if (b < beats - 1) {
          await page.keyboard.press('ArrowRight');
        }
      }
      rows.push({ lesson: lesson.id, classNumber: lesson.classNumber, n: k + 1, id: step.id, type: step.diagram.type, beats, problems: problems.slice(0, 4), count: problems.length });
    }
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(join(RESULTS, `scene-fit-${lesson.id}.json`), JSON.stringify(rows));
  });
