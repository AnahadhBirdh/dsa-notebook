/// <reference lib="dom" />
// Steps with code: the picture, narration, controls, code and Variables never cover each other and
// are never squeezed (every lesson, every step that has code, four screen sizes).
// For each step, WITHOUT scrolling the page (buttons are pressed with DOM events, so the page never
// moves; scrollY must stay where the test put it):
//   open the step → check · press Play, wait 2 frames → check · Pause, press Next beat 3 times → check
// once at scrollY = 0 (first load) and once at scrollY = 300 (after scrolling).
// "Check":
//   · the boxes of picture, narration, controls, code panel and Variables panel don't overlap
//   · the picture's visible height ≥ min(its natural height, 240 px)
//   · the highlighted code line is fully visible inside the code panel
//   · the code panel is not cut off when the code has 20 lines or fewer (phones show a 5-line
//     window by design, with "Show full code": not checked there)
// Failures save tests/e2e/screenshots/{lesson}-{step}-{width}[-s300].png; the run goes on, and
// tests/e2e/summary.ts prints the summary after all workers finish.
// Steps WITHOUT code have no code area (UI v3: the chapter bar marks the step, the notebook is open
// in the column).

import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import lz from 'lz-string';

const { compressToEncodedURIComponent } = lz;

interface LessonFile {
  id: string;
  sections: { steps: { id: string; code?: { content: string } }[] }[];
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

/** Geometry problems on the page as it is now (an empty list = all good). */
/** lane: a lesson step (UI v2.1: code in the narration lane); else the Explain page's own stage. */
async function check(page: Page, phone: boolean, lane = true): Promise<string[]> {
  return page.evaluate(({ isPhone, inLane }) => {
    const problems: string[] = [];
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    // UI v2.1: the code panel lives in the narration lane (beside the scene, else under it); the
    // Variables in the step column
    // UI v2.4: a two-level loop is the nested-rows stage: bubble bar, scene, tiles, then the code under the card
    // UI v2.5: the scene card in the stage, Code and Variables in the side column
    const v25 = q('.lesson-v25') !== null && inLane;
    const v24 = !v25 && q('.v24-stage') !== null;
    const S = v25
      ? { picture: '.v25-cardwrap .v24-scene', code: '.v25-code', block: '.v25-code .code-block' }
      : v24
      ? { picture: '.v24-scene', code: '.v24-code', block: '.v24-code .code-block' }
      : inLane
        ? { picture: '.diagram-panel .anim__stage', code: '.diagram-panel .lane-code', block: '.diagram-panel .lane-code .code-block' }
        : { picture: '.lesson-stage .anim__stage', code: '.lesson-stage .code-dock', block: '.lesson-stage .code-dock .code-block' };
    const parts: [string, HTMLElement | null][] = v25
      ? [
          ['picture', q(S.picture)],
          ['bubble bar', q('.v25-cardwrap .v24-bar, .v25-cardwrap .v24-bubble')],
          ['counter tiles', q('.v25-cardwrap .v24-tiles')],
          ['code panel', q(S.block)],
          ['Variables', q('.v25-vars')],
        ]
      : v24
      ? [
          ['picture', q(S.picture)],
          ['bubble', q('.v24-bubble')],
          ['counter tiles', q('.v24-tiles')],
          ['code panel', q(S.block)],
          ['Variables', q('.v24-vars')],
        ]
      : [
          ['picture', q(S.picture)],
          ['bubble', inLane ? q('.diagram-panel .bubble') : null],
          ['controls', q(inLane ? '.diagram-panel .anim__dock .anim-controls' : '.lesson-stage .anim__dock .anim-controls')],
          ['code panel', q(S.block)],
          ['Variables', inLane ? null : q('.lesson-stage .code-dock .vars')],
        ];
    if (!q(S.code)) problems.push(v25 ? 'no Code card in the side column' : v24 ? 'no code under the scene card' : inLane ? 'no code panel in the lane' : 'no code stage');
    // the part of an element that is on screen: clipped by every ancestor that scrolls or hides
    // overflow (UI v2.1: the lane and the scene scroll inside a stage that fits the screen)
    const visibleBox = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      let { left, top, right, bottom } = r;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowY === 'visible' && getComputedStyle(p).overflowX === 'visible') continue;
        const c = p.getBoundingClientRect();
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
      }
      return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    };
    // a sticky control bar (lane under the scene) stays on screen on purpose, over what scrolls by
    const sticky = inLane && getComputedStyle(q('.diagram-panel .anim__dock') ?? document.body).position === 'sticky';
    const boxes = parts.filter(([name, el]) => el && el.getBoundingClientRect().height > 0 && !(sticky && name === 'controls')).map(([name, el]) => [name, visibleBox(el as HTMLElement)] as const);
    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) {
        const [na, ra] = boxes[a] as (typeof boxes)[number];
        const [nb, rb] = boxes[b] as (typeof boxes)[number];
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 1 && h > 1) problems.push(`${na} overlaps ${nb} (${Math.round(w)}×${Math.round(h)} px)`);
      }
    }
    // the lane beside the scene (UI v2.1): the code panel is to the right of the picture
    if (inLane && q('.diagram-panel .anim__body.has-side-lane')) {
      const pictureSide = q('.diagram-panel .anim__stage')?.getBoundingClientRect();
      const codeSide = q('.diagram-panel .lane-code')?.getBoundingClientRect();
      if (pictureSide && codeSide && !(codeSide.left >= pictureSide.right - 1 && codeSide.width >= 260)) {
        problems.push(`code panel is not beside the picture (picture ${Math.round(pictureSide.left)}–${Math.round(pictureSide.right)}, code ${Math.round(codeSide.left)}–${Math.round(codeSide.right)})`);
      }
    }
    // the picture: visible height (clipped by any box around it that hides overflow)
    const pic = parts[0]?.[1];
    if (pic) {
      let r = pic.getBoundingClientRect();
      let top = r.top;
      let bottom = r.top + pic.clientHeight;
      for (let p = pic.parentElement; p && p !== document.body; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (st.overflowY !== 'visible') {
          r = p.getBoundingClientRect();
          top = Math.max(top, r.top);
          bottom = Math.min(bottom, r.bottom);
        }
      }
      const visible = Math.max(0, bottom - top);
      const need = Math.min(pic.scrollHeight, 240);
      if (visible + 1 < need) problems.push(`picture squeezed: ${Math.round(visible)} px visible, needs ${Math.round(need)}`);
    }
    // the highlighted line inside the code panel
    const pre = q(`${S.code} pre`);
    const line = q(`${S.code} .code-line.is-active`);
    if (pre && line) {
      const a = pre.getBoundingClientRect();
      const l = line.getBoundingClientRect();
      if (l.top < a.top - 1 || l.bottom > a.bottom + 1) problems.push(`highlighted line outside the code panel (line ${Math.round(l.top)}–${Math.round(l.bottom)}, panel ${Math.round(a.top)}–${Math.round(a.bottom)})`);
    }
    // ≤ 20 lines: the whole code is shown (UI v2.5: the Code card scrolls inside itself instead)
    if (pre && !isPhone && !v25) {
      const lines = pre.querySelectorAll('.code-line').length;
      if (lines <= 20 && pre.scrollHeight > pre.clientHeight + 1) problems.push(`code panel cut off (${lines} lines)`);
    }
    return problems;
  }, { isPhone: phone, inLane: lane });
}

/** Clicks with a DOM event: unlike a real click, it never scrolls the page to the button. */
async function press(page: Page, name: string): Promise<boolean> {
  return page.evaluate((label) => {
    const b = [...document.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.getAttribute('aria-label') === label || x.textContent?.trim() === label);
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }, name);
}

const frameNumber = (page: Page) => page.evaluate(() => Number((document.querySelector('.diagram-panel .anim-counter, .diagram-panel .v24-beats__n')?.getAttribute('aria-label') ?? '').match(/Beat (\d+)/)?.[1] ?? '0'));

test.describe.configure({ mode: 'parallel' });

for (const lesson of lessons) {
  const steps = lesson.sections.flatMap((s) => s.steps);
  if (!steps.some((s) => s.code)) continue;
  for (const vp of VIEWPORTS) {
    for (const scrollY of [0, 300]) {
      test(`${lesson.id} code steps at ${vp.width}×${vp.height}, scrollY ${scrollY}`, async ({ page }) => {
        mkdirSync(SHOTS, { recursive: true });
        await page.setViewportSize(vp);
        const phone = vp.width < 768;
        const failures: string[] = [];
        let count = 0;
        for (let k = 0; k < steps.length; k++) {
          const step = steps[k];
          if (!step?.code) continue;
          const n = k + 1;
          const label = `${lesson.id} step ${n} (${step.id}) at ${vp.width}${scrollY ? `, scrollY ${scrollY}` : ''}`;
          await page.goto(`/#/lesson/${lesson.id}/${n}`);
          await page.reload(); // a fresh first load of this step
          await page.locator('#step-title').waitFor();
          await page.evaluate(() => document.fonts.ready);
          if (scrollY) await page.evaluate((y) => window.scrollTo(0, y), scrollY);
          const y0 = await page.evaluate(() => window.scrollY);
          await page.waitForTimeout(500); // code-run diagrams run the code in a worker first
          const problems: string[] = [];
          const run = async (when: string) => {
            for (const p of await check(page, phone)) problems.push(`${when}: ${p}`);
            // the page must not move (unless it got shorter and the browser had to clamp the position)
            const { y, max } = await page.evaluate(() => ({ y: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight }));
            if (Math.abs(y - y0) > 1 && !(y < y0 && Math.abs(y - max) <= 1)) problems.push(`${when}: the page scrolled (${y0} → ${y})`);
          };
          await run('on load');
          // a "guess first" step: unlock the animation (UI v2.5: the question pop-up)
          if (await press(page, 'Show me the answer')) await press(page, 'Close');
          if (await press(page, 'Play')) {
            const start = await frameNumber(page);
            await expect.poll(() => frameNumber(page), { timeout: 9000 }).toBeGreaterThanOrEqual(Math.min(start + 2, Number.MAX_SAFE_INTEGER));
            await run('while playing');
            await press(page, 'Pause');
          }
          for (let i = 0; i < 3; i++) {
            await press(page, 'Next beat');
            await page.waitForTimeout(250);
          }
          await page.waitForTimeout(500);
          await run('after Next ×3');
          if (problems.length) {
            failures.push(`${label}: ${problems.join('; ')}`);
            await page.screenshot({ path: join(SHOTS, `${lesson.id}-${n}-${vp.width}${scrollY ? '-s300' : ''}.png`) });
          }
          count++;
        }
        mkdirSync(RESULTS, { recursive: true });
        appendFileSync(join(RESULTS, `${lesson.id}-${vp.width}-${scrollY}.jsonl`), `${JSON.stringify({ lesson: lesson.id, width: vp.width, scrollY, steps: count, failures })}\n`);
        expect(failures, failures.join('\n')).toEqual([]);
      });
    }
  }
}

// "Explain my code" uses the same stage: every fixture of tests/explain-fixtures.json, same checks.
interface ExplainFixture {
  id: string;
  code: string;
  entry: string;
  args: Record<string, number | number[]>;
}
// fixtures the playground can't run yet (unordered_set) have no animation to lay out
const explainFixtures = (JSON.parse(readFileSync(join(process.cwd(), 'tests', 'explain-fixtures.json'), 'utf8')) as { fixtures: (ExplainFixture & { unsupported?: string })[] }).fixtures.filter((f) => !f.unsupported);
const explainUrl = (f: ExplainFixture) =>
  `/#/explain?c=${compressToEncodedURIComponent(JSON.stringify({ c: f.code, e: f.entry, a: Object.fromEntries(Object.entries(f.args).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)])) }))}`;

for (const vp of VIEWPORTS) {
  for (const scrollY of [0, 300]) {
    test(`explain fixtures at ${vp.width}×${vp.height}, scrollY ${scrollY}`, async ({ page }) => {
      mkdirSync(SHOTS, { recursive: true });
      await page.setViewportSize(vp);
      const phone = vp.width < 768;
      const failures: string[] = [];
      for (const f of explainFixtures) {
        const label = `explain ${f.id} at ${vp.width}${scrollY ? `, scrollY ${scrollY}` : ''}`;
        await page.goto(explainUrl(f));
        await page.reload();
        await page.locator('.lesson-stage .anim__stage').waitFor({ timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);
        if (scrollY) await page.evaluate((y) => window.scrollTo(0, y), scrollY);
        const y0 = await page.evaluate(() => window.scrollY);
        const problems: string[] = [];
        const run = async (when: string) => {
          for (const p of await check(page, phone, false)) problems.push(`${when}: ${p}`);
          const { y, max } = await page.evaluate(() => ({ y: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight }));
          if (Math.abs(y - y0) > 1 && !(y < y0 && Math.abs(y - max) <= 1)) problems.push(`${when}: the page scrolled (${y0} → ${y})`);
        };
        await run('on load');
        if (await press(page, 'Play')) {
          const start = await frameNumber(page);
          await expect.poll(() => frameNumber(page), { timeout: 9000 }).toBeGreaterThanOrEqual(start + 2);
          await run('while playing');
          await press(page, 'Pause');
        }
        for (let i = 0; i < 3; i++) {
          await press(page, 'Next beat');
          await page.waitForTimeout(250);
        }
        await page.waitForTimeout(400);
        await run('after Next ×3');
        if (problems.length) {
          failures.push(`${label}: ${problems.join('; ')}`);
          await page.screenshot({ path: join(SHOTS, `explain-${f.id}-${vp.width}${scrollY ? '-s300' : ''}.png`) });
        }
      }
      mkdirSync(RESULTS, { recursive: true });
      appendFileSync(join(RESULTS, `explain-${vp.width}-${scrollY}.jsonl`), `${JSON.stringify({ lesson: 'explain', width: vp.width, scrollY, steps: explainFixtures.length, failures })}\n`);
      expect(failures, failures.join('\n')).toEqual([]);
    });
  }
}

for (const lesson of lessons) {
  const steps = lesson.sections.flatMap((s) => s.steps);
  test(`${lesson.id} steps without code: no code area; the chapter bar marks the step`, async ({ page }) => {
    for (const vp of [VIEWPORTS[1], VIEWPORTS[3]]) {
      if (!vp) continue;
      await page.setViewportSize(vp);
      for (let k = 0; k < steps.length; k++) {
        if (steps[k]?.code) continue;
        await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
        await page.locator('#step-title').waitFor();
        const shape = await page.evaluate(() => ({
          stage: document.querySelectorAll('.lane-code, .code-dock, .has-code, .v25-code').length,
          codeArea: document.querySelectorAll('.code-block, .code-with-vars').length,
          // UI v3: the chapter bar marks the class and chapter; the notebook is open in the column
          tree: document.querySelector('.v3-bar .v3-dot.is-current') !== null || document.querySelector('.v3-bar__line') !== null,
          stepCard: document.querySelector('.v3-read .notebook.is-inline') !== null,
        }));
        expect(shape, `${lesson.id} step ${k + 1} at ${vp.width}`).toEqual({ stage: 0, codeArea: 0, tree: true, stepCard: true });
      }
    }
  });
}

test('playground: the line the scene is on stays in view inside the editor', async ({ page }) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto('/#/playground/class-03/15');
    await page.reload(); // a fresh playground at every size
    await page.getByRole('button', { name: '▶ Run' }).click();
    const next = page.locator('.pg2-mid').getByRole('button', { name: 'Next beat' }).first();
    await next.waitFor({ timeout: 20_000 });
    const pause = page.locator('.pg2-mid .anim-play', { hasText: 'Pause' });
    if (await pause.count()) await pause.first().click();
    for (let i = 0; i < 12 && (await next.isEnabled()); i++) await next.click({ timeout: 5000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const el = document.querySelector('.cm-trace-line');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const s = (document.querySelector('.pg-editor .cm-scroller') as HTMLElement).getBoundingClientRect();
      return b.top >= s.top - 1 && b.bottom <= s.bottom + 1;
    });
    expect(r, `the scene's line inside the editor at ${vp.width}`).toBe(true);
  }
});
