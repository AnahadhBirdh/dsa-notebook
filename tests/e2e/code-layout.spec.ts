/// <reference lib="dom" />
// The code must be visible next to the animation while it plays (every lesson, every step with
// code, four screen sizes). For each step: open it, press "Next frame" 3 times, then check, WITHOUT
// scrolling the page, that these are inside the window:
//   the highlighted code line · the Variables panel (chips on phones) · the narration · the controls
// A part a step doesn't have on that frame (no Variables in an "iterations" table, …) is reported,
// not failed. Failures save {lesson}-{step}-{width}.png in tests/e2e/screenshots and the run goes on;
// all failures are listed at the end. Steps WITHOUT code must keep the old layout (no code area).

import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

interface LessonFile {
  id: string;
  sections: { steps: { id: string; code?: unknown; interaction?: { type: string } }[] }[];
}

const lessonDir = join(process.cwd(), 'src', 'lessons');
const lessons = readdirSync(lessonDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(lessonDir, f), 'utf8')) as LessonFile);

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 900, height: 1000 },
  { width: 375, height: 812 },
];
const SHOTS = join(process.cwd(), 'tests', 'e2e', 'screenshots');
/** Results for the summary printed after all workers finish (tests/e2e/summary.ts). */
const RESULTS = join(process.cwd(), 'tests', 'e2e', '.layout');

type Part = 'line' | 'variables' | 'narration' | 'controls';

/** Where each part is, and whether it is fully inside the window and not covered (e.g. by the header). */
async function measure(page: Page) {
  return page.evaluate(() => {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const inside = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      const box = r.top >= -1 && r.bottom <= vh + 1 && r.left >= -1 && r.right <= vw + 1;
      // not hidden behind something (the sticky header) nor scrolled out of its own panel
      const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + Math.min(r.width / 2, 40))), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      const seen = hit !== null && (el === hit || el.contains(hit) || hit.contains(el));
      return { ok: box && seen, top: Math.round(r.top), bottom: Math.round(r.bottom), seen };
    };
    const line = document.querySelector('.code-dock .code-line.is-active') ?? document.querySelector('.code-line.is-active');
    return {
      line: inside(line),
      variables: inside(document.querySelector('.code-dock .vars') ?? document.querySelector('.diagram-panel .vars')),
      narration: inside(document.querySelector('.diagram-panel .anim__dock .narration')),
      controls: inside(document.querySelector('.diagram-panel .anim__dock .anim-controls')),
      scrollY: window.scrollY,
      hasStage: document.querySelector('.lesson-stage') !== null,
    };
  });
}

test.describe.configure({ mode: 'parallel' });

for (const lesson of lessons) {
  const steps = lesson.sections.flatMap((s) => s.steps);
  for (const vp of VIEWPORTS) {
    test(`${lesson.id} code steps at ${vp.width}×${vp.height}`, async ({ page }) => {
      mkdirSync(SHOTS, { recursive: true });
      await page.setViewportSize(vp);
      const local: string[] = [];
      const missing: string[] = [];
      let count = 0;
      for (let k = 0; k < steps.length; k++) {
        const step = steps[k];
        if (!step?.code) continue;
        const n = k + 1;
        await page.goto(`/#/lesson/${lesson.id}/${n}`);
        await page.locator('#step-title').waitFor();
        // a "guess first" step: unlock the animation
        const show = page.getByRole('button', { name: 'Show answer' });
        if (await show.count()) await show.first().click();
        const next = page.getByRole('button', { name: 'Next frame' }).first();
        // code-run diagrams run the code in a worker first
        await page.waitForTimeout(400);
        for (let press = 0; press < 3; press++) {
          if ((await next.count()) === 0 || !(await next.isEnabled())) break;
          await next.click({ timeout: 5000 });
          await page.waitForTimeout(250);
        }
        await page.waitForTimeout(400);
        const m = await measure(page);
        const label = `${lesson.id} step ${n} (${step.id}) at ${vp.width}`;
        const bad: string[] = [];
        if (!m.hasStage) bad.push('no code stage');
        for (const part of ['line', 'variables', 'narration', 'controls'] as Part[]) {
          const r = m[part];
          if (r === null) missing.push(`${label}: no ${part} on this frame`);
          else if (!r.ok) bad.push(`${part} not in view (top ${r.top}, bottom ${r.bottom}${r.seen ? '' : ', covered'})`);
        }
        if (bad.length) {
          local.push(`${label}: ${bad.join('; ')}`);
          await page.screenshot({ path: join(SHOTS, `${lesson.id}-${n}-${vp.width}.png`) });
        }
        count++;
      }
      mkdirSync(RESULTS, { recursive: true });
      appendFileSync(join(RESULTS, `${lesson.id}-${vp.width}.jsonl`), `${JSON.stringify({ lesson: lesson.id, width: vp.width, steps: count, failures: local, missing })}\n`);
      expect(local, local.join('\n')).toEqual([]);
    });
  }

  test(`${lesson.id} steps without code keep the old layout`, async ({ page }) => {
    for (const vp of [VIEWPORTS[1], VIEWPORTS[3]]) {
      if (!vp) continue;
      await page.setViewportSize(vp);
      for (let k = 0; k < steps.length; k++) {
        if (steps[k]?.code) continue;
        await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
        await page.locator('#step-title').waitFor();
        const shape = await page.evaluate(() => ({
          stage: document.querySelectorAll('.lesson-stage, .code-dock, .has-code').length,
          codeArea: document.querySelectorAll('.code-block, .code-with-vars').length,
          timeline: document.querySelector('.lesson-layout__timeline') !== null,
          allSteps: document.querySelector('.all-steps') !== null,
        }));
        expect(shape, `${lesson.id} step ${k + 1} at ${vp.width}`).toEqual({ stage: 0, codeArea: 0, timeline: true, allSteps: false });
      }
    }
  });
}

test('playground Step through: the traced line stays in view', async ({ page }) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto('/#/playground/class-03/15');
    await page.reload(); // a fresh playground at every size
    await page.getByRole('tab', { name: 'Trace' }).click();
    await page.getByRole('button', { name: 'Step through' }).click();
    const next = page.getByRole('button', { name: 'Next frame' }).first();
    await next.waitFor({ timeout: 10_000 });
    for (let press = 0; press < 12 && (await next.isEnabled()); press++) await next.click({ timeout: 5000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const el = document.querySelector('.cm-trace-line');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const s = (document.querySelector('.pg-editor .cm-scroller') as HTMLElement).getBoundingClientRect();
      return b.top >= s.top - 1 && b.bottom <= s.bottom + 1;
    });
    expect(r, `traced line inside the editor at ${vp.width}`).toBe(true);
  }
});
