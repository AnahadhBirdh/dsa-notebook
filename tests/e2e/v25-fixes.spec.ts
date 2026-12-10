/// <reference lib="dom" />
// PROMPTS-PART28.md (Phase 109) in a real browser:
//   item 1  the question pop-up: for every step with a question, before and after answering, at
//           1440 × 900 and 1280 × 720, the card and both buttons are fully inside the scene area
//   item 7  nested-rows: on every beat of every nested-rows step, every cube has its number, and
//           (flat rows) every number is visible, not covered by a cube
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

interface Step {
  id: string;
  interaction?: { type: string };
  diagram: { type: string; view?: string; loops?: { body?: unknown }[]; infinite?: boolean };
}
interface Lesson {
  id: string;
  sections: { steps: Step[] }[];
}
const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);
const all = lessons.flatMap((l) => l.sections.flatMap((s) => s.steps).map((st, k) => ({ lesson: l.id, n: k + 1, step: st })));
const questions = all.filter((x) => x.step.interaction?.type === 'predict');
const nested = all.filter(({ step }) => {
  const d = step.diagram;
  return (d.type === 'loop-run' && d.loops?.length === 1 && Boolean(d.loops[0]?.body)) || (d.type === 'code-run' && (d.view ?? 'iterations') === 'iterations' && !d.infinite);
});

/** The card and its two buttons inside the scene area (problems listed). */
async function popupInside(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const scene = document.querySelector('.v25-cardwrap .v24-scene')?.getBoundingClientRect();
    if (!scene) return ['no scene'];
    const out: string[] = [];
    for (const sel of ['.qpop__card', '.qpop__actions .qpop__link', '.qpop__watch']) {
      const r = document.querySelector(sel)?.getBoundingClientRect();
      if (!r) out.push(`${sel} missing`);
      else if (r.top < scene.top - 1 || r.bottom > scene.bottom + 1 || r.left < scene.left - 1 || r.right > scene.right + 1)
        out.push(`${sel} ${Math.round(r.top)}–${Math.round(r.bottom)} outside the scene ${Math.round(scene.top)}–${Math.round(scene.bottom)}`);
    }
    return out;
  });
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
])
  test(`the question pop-up stays inside the scene area (${vp.width} × ${vp.height})`, async ({ page }) => {
    test.setTimeout(10 * 60_000);
    await page.setViewportSize(vp);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(questions.length).toBeGreaterThan(5);
    const problems: string[] = [];
    for (const { lesson, n, step } of questions) {
      await page.goto('/#/');
      await page.evaluate(() => { localStorage.clear(); localStorage.setItem('dsa-onboarding-done', '1'); localStorage.setItem('dsa-guide', '{"tourDone":true}'); });
      await page.goto(`/#/lesson/${lesson}/${n}`);
      await page.locator('.qpop__card').waitFor();
      await page.waitForTimeout(400);
      for (const p of await popupInside(page)) problems.push(`${lesson}/${step.id} before: ${p}`);
      await page.locator('.qpop__option').last().click();
      await page.waitForTimeout(300);
      for (const p of await popupInside(page)) problems.push(`${lesson}/${step.id} after: ${p}`);
    }
    expect(problems).toEqual([]);
  });

test('nested rows: every cube has its number on every beat (and flat rows show it)', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(nested.length).toBeGreaterThanOrEqual(10);
  const problems: string[] = [];
  for (const { lesson, n, step } of nested) {
    await page.goto(`/#/lesson/${lesson}/${n}`);
    await page.locator('#step-title').waitFor();
    const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
    if (await show.count()) {
      await show.click();
      await page.locator('.qpop').getByRole('button', { name: 'Close', exact: true }).click();
    }
    await page.locator('.nr-svg').waitFor({ timeout: 30_000 });
    await page.locator('#step-title').click();
    await page.keyboard.press('r');
    const pause = page.locator('.anim-play', { hasText: 'Pause' });
    if (await pause.count()) await pause.first().click();
    const beats = Number(/of (\d+)/.exec((await page.locator('.anim-counter').first().getAttribute('aria-label')) ?? '')?.[1] ?? '1');
    for (let b = 0; b < beats; b++) {
      const r = await page.evaluate(() => {
        const svg = document.querySelector('.nr-svg');
        const cubes = svg?.querySelectorAll('.nr-cube').length ?? 0;
        const labels = [...(svg?.querySelectorAll<SVGTextElement>('.nr-cube__t') ?? [])];
        const towers = svg?.hasAttribute('data-towers') ?? false;
        let hidden = 0;
        // labels ignore the mouse (pointer-events: none): let the hit test see them
        for (const t of labels) t.style.pointerEvents = 'auto';
        if (!towers)
          for (const t of labels) {
            const box = t.getBoundingClientRect();
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            if (hit !== t && !t.contains(hit)) hidden++;
          }
        return { cubes, labels: labels.length, hidden };
      });
      if (r.cubes !== r.labels || r.hidden > 0) problems.push(`${lesson}/${step.id} beat ${b + 1}: ${r.cubes} cubes, ${r.labels} labels, ${r.hidden} covered`);
      if (problems.length > 20) break;
      if (b < beats - 1) await page.keyboard.press('ArrowRight');
    }
  }
  expect(problems).toEqual([]);
});
