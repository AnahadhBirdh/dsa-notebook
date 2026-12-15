/// <reference lib="dom" />
// check:scene-fit (docs/UI_V2_5.md section 6): on every beat of every step (1440 × 900), every
// drawn element's box is inside the scene area and does not overlap the KEY strip. "Drawn":
// SVG shapes and text, and HTML elements with their own text, border or background, that are
// visible (the part a scrolling box inside the scene shows; v25-fit itself does not count as one,
// so anything it would cut off is still found). The question pop-up is answered first ("Show me the answer"), so the scene is unlocked.
// Part 30: a scene is never empty: beat 1 must draw at least one element (besides the KEY).
// UI v3 (docs/UI_V3.md): every step is checked twice: on the page, and in the ⤢ Pop out big view
// (the same player shown over the page); problems in the big view start with "pop:".
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { lessons, openStep, RESULTS } from './lessons';

/** What is drawn outside the scene or over the KEY on this beat (runs in the page). */
function measure(beat: number): string[] {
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
}

for (const lesson of lessons)
  test(`scene fit: ${lesson.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const beatNow = () => page.evaluate(() => Number(/(\d+)\s*\//.exec(document.querySelector('.anim-counter')?.textContent ?? '')?.[1] ?? '1'));
    const settle = async (beat: number) => {
      await page.waitForFunction(
        (want) => {
          const w = window as unknown as { __settle?: { sig: string; same: number } };
          const c = /(\d+)\s*\//.exec(document.querySelector('.anim-counter')?.textContent ?? '');
          if (c && Number(c[1]) !== want) return false;
          const sc = document.querySelector('.v25-cardwrap .v24-scene')?.getBoundingClientRect();
          const inner = document.querySelector<HTMLElement>('.v25-cardwrap .v25-fit__inner');
          const ir = inner?.getBoundingClientRect();
          const sig = `${sc?.width}x${sc?.height}@${sc?.top}|${inner?.style.transform}|${ir?.width}x${ir?.height}|${inner?.querySelector('svg')?.getAttribute('viewBox') ?? ''}`;
          w.__settle = w.__settle && w.__settle.sig === sig ? { sig, same: w.__settle.same + 1 } : { sig, same: 0 };
          return w.__settle.same >= 2;
        },
        beat,
        { polling: 'raf', timeout: 3000 },
      ).catch(() => undefined);
    };
    const steps = lesson.sections.flatMap((s) => s.steps);
    const rows: unknown[] = [];
    for (const [k, step] of steps.entries()) {
      await openStep(page, lesson.id, k + 1);
      const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
      if (await show.count()) {
        await show.click();
        // UI v3: the question is a card on the page (no Close); a pop-up still has one
        const close = page.locator('.qpop').getByRole('button', { name: 'Close', exact: true });
        if (await close.count()) await close.click();
        await page.waitForTimeout(200);
      }
      const problems: string[] = [];
      let beats = 1;
      for (const mode of ['page', 'pop'] as const) {
      if (mode === 'pop') {
        const pop = page.locator('.v3-pop-btn');
        if (!(await pop.count())) break;
        await pop.click();
        // the big view re-fits the scene (ResizeObserver → next frame): wait until the scene's box
        // and the fit's scale stay the same for three samples in a row
        await page.waitForFunction(() => {
          const w = window as unknown as { __fit?: { sig: string; same: number } };
          const sc = document.querySelector('.v25-cardwrap .v24-scene')?.getBoundingClientRect();
          const tr = document.querySelector<HTMLElement>('.v25-cardwrap .v25-fit__inner')?.style.transform ?? '';
          const sig = sc ? `${sc.width}x${sc.height}@${sc.top}|${tr}` : tr;
          w.__fit = w.__fit && w.__fit.sig === sig ? { sig, same: w.__fit.same + 1 } : { sig, same: 0 };
          return w.__fit.same >= 3;
        }, null, { polling: 100, timeout: 5000 }).catch(() => undefined);
      }
      // a Learn checkpoint: answer it (any option), so the beats can move on
      beats = await page.evaluate(() => {
        const n = /\d+\s*\/\s*(\d+)/.exec(document.querySelector('.anim-counter')?.textContent ?? '');
        return n ? Number(n[1]) : 1;
      });
      if (beats > 1) {
        await page.keyboard.press('r');
        await page.waitForTimeout(100);
        // restart may start playing: pause, then step back to beat 1 if it already moved on (on a
        // busy machine the pause can land a few beats later)
        const pause = page.locator('.v24-bar .anim-play', { hasText: 'Pause' });
        if (await pause.count()) await pause.first().click();
        for (let back = 0; back < beats && (await beatNow()) > 1; back++) await page.keyboard.press('ArrowLeft');
      }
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
        // measure what the student sees: this beat, drawn and fitted (the scene re-fits on the next
        // frames after a change; a loaded machine can take longer than a fixed wait)
        await settle(b + 1);
        let found = (await page.evaluate(measure, b)).map((p) => (mode === 'pop' ? `pop: ${p}` : p));
        // a problem must still be there a moment later: on a busy machine (many test workers on few
        // cores) the check can catch the one frame between a beat's new picture and its re-fit,
        // which nobody sees; a real layout problem stays
        if (found.length) {
          await page.waitForTimeout(1500);
          found = (await page.evaluate(measure, b)).map((p) => (mode === 'pop' ? `pop: ${p}` : p));
        }
        problems.push(...found);
        if (b < beats - 1) {
          await page.keyboard.press('ArrowRight');
        }
      }
      if (mode === 'pop') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
      }
      }
      rows.push({ lesson: lesson.id, classNumber: lesson.classNumber, n: k + 1, id: step.id, type: step.diagram.type, beats, problems: problems.slice(0, 4), count: problems.length });
    }
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(join(RESULTS, `scene-fit-${lesson.id}.json`), JSON.stringify(rows));
  });
