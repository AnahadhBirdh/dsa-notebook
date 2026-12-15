/// <reference lib="dom" />
// npm run check:v24 (docs/UI_V2_4_ALL.md section 4, updated for UI v2.5): for every step of every
// lesson at 1440 × 900, after the question pop-up's "Show me the answer" (so the whole step is visible):
//   layout   the step uses the scene card in the v2.5 stage (no Table view) and names its scene
//   size     the scene area is at least 800 × 400
//   fill     the picture fills ≥ 65% of the width or ≥ 70% of the height (centred content)
//   overflow the check:overflow rules on this page find nothing
//   parts    no empty box in the stage, the side column or the notebook
// One result file per lesson; tests/v24/summary.ts writes docs/v24-coverage.md.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { overflowProblems } from '../overflow/checkPage';

interface Step {
  id: string;
  diagram: { type: string; view?: string; loops?: { body?: unknown }[]; callStack?: string };
}
interface Lesson {
  id: string;
  classNumber: number;
  sections: { steps: Step[] }[];
}
const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);
const RESULTS = join(process.cwd(), 'tests', 'v24', '.results');

/** The scene the table in UI_V2_4_ALL.md section 2 gives this diagram. */
function sceneName(d: Step['diagram']): string {
  if (d.type === 'loop-run') return d.loops?.[0]?.body ? '3D nested-rows' : '3D loop strip';
  if (d.type === 'code-run') return (d.view ?? 'iterations') === 'iterations' ? '3D nested-rows' : d.callStack === 'boxes' ? '3D call stack' : '3D variable boxes';
  const map: Record<string, string> = {
    'factor-scan': '3D number strip',
    'factor-columns': '3D factor rows',
    'space-tally': '3D memory cells',
    'tle-check': '3D tray',
    'time-compare': '3D tray + log bars',
    stack: '3D plate stack',
    'algo-race': '3D strips',
    'factor-pairs': 'flat arcs',
    'graph-fire': 'flat map',
    'growth-chart': 'flat chart',
    'order-ladder': 'flat chart',
    'term-share': 'flat chart',
    derivation: 'flat derivation',
    'pair-sum': 'flat boxes',
    'power-ladder': 'flat bars',
    'number-line': 'flat tokens',
  };
  return map[d.type] ?? 'flat';
}

for (const lesson of lessons)
  test(`v2.4 coverage: ${lesson.id}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const steps = lesson.sections.flatMap((s) => s.steps);
    const rows: unknown[] = [];
    for (const [k, step] of steps.entries()) {
      await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
      await page.locator('#step-title').waitFor();
      // UI v2.5: the question pop-up; the step as it looks after the answer
      const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
      if (await show.count()) {
        await show.click();
        // UI v3: the question is a card on the page (no Close); a pop-up still has one
        const close = page.locator('.qpop').getByRole('button', { name: 'Close', exact: true });
        if (await close.count()) await close.click();
      }
      await page.waitForTimeout(400);
      await page.waitForFunction(() => !document.querySelector('.v24-loading, .narration')?.textContent?.includes('Running the code'), null, { timeout: 30_000 }).catch(() => undefined);
      const m = await page.evaluate(() => {
        // UI v2.5: the scene card in the stage (no Table view is expected)
        const scene = document.querySelector<HTMLElement>('.v25-cardwrap .v24-scene');
        const learn = document.querySelector<HTMLElement>('.v25-cardwrap .scene[data-scene]')?.dataset.scene ?? null;
        if (!scene) return { scene: null, learn, w: 0, h: 0, fw: 0, fh: 0, empty: [] as string[] };
        const s = scene.getBoundingClientRect();
        let l = Infinity;
        let t = Infinity;
        let r = -Infinity;
        let b = -Infinity;
        const add = (x: DOMRect | { left: number; top: number; right: number; bottom: number }) => {
          if (x.right - x.left < 1 || x.bottom - x.top < 1) return;
          l = Math.min(l, x.left);
          t = Math.min(t, x.top);
          r = Math.max(r, x.right);
          b = Math.max(b, x.bottom);
        };
        const content = (el: Element) => {
          // an SVG's drawing, not its whole box
          if (el instanceof SVGSVGElement) {
            const bb = el.getBBox();
            const m2 = el.getScreenCTM();
            if (m2 && bb.width > 0) {
              const p1 = new DOMPoint(bb.x, bb.y).matrixTransform(m2);
              const p2 = new DOMPoint(bb.x + bb.width, bb.y + bb.height).matrixTransform(m2);
              add({ left: Math.max(p1.x, s.left), top: Math.max(p1.y, s.top), right: Math.min(p2.x, s.right), bottom: Math.min(p2.y, s.bottom) });
              return;
            }
          }
          const svgs = el.querySelectorAll('svg');
          if (svgs.length && el.children.length === 1) return content(el.children[0] as Element);
          const r0 = el.getBoundingClientRect();
          if (r0.width < 1 || r0.height < 1) {
            for (const c of el.children) content(c);
            return;
          }
          add(r0);
        };
        // the fitted content (UI v2.5 SceneFit), else the scene's own children
        const fit = scene.querySelector(':scope > .v25-fit > .v25-fit__inner');
        for (const c of fit ? fit.children : scene.children) if (!c.classList.contains('v24-key') && !c.classList.contains('view-switch')) content(c);
        const empty: string[] = [];
        for (const sel of ['.notes2__paper', '.why', '.callout2', '.v24-tiles', '.v25-code', '.v25-vars', '.v24-bar'])
          for (const el of document.querySelectorAll<HTMLElement>(sel)) if (!(el.textContent ?? '').trim() && el.getBoundingClientRect().height > 0) empty.push(sel);
        return { scene: 'v24', learn, w: s.width, h: s.height, fw: Number.isFinite(l) ? (r - l) / s.width : 0, fh: Number.isFinite(t) ? (b - t) / s.height : 0, empty };
      });
      const overflow = (await overflowProblems(page)).length;
      const name = m.learn ? `learn: ${m.learn}` : sceneName(step.diagram);
      const ok = {
        layout: m.scene !== null,
        size: m.w >= 799 && m.h >= 399,
        fill: m.fw >= 0.65 || m.fh >= 0.7,
        overflow: overflow === 0,
        parts: m.empty.length === 0,
      };
      rows.push({
        lesson: lesson.id,
        classNumber: lesson.classNumber,
        n: k + 1,
        id: step.id,
        type: step.diagram.type,
        scene: m.scene ? name : 'old layout',
        size: `${Math.round(m.w)} × ${Math.round(m.h)}`,
        fill: `${Math.round(m.fw * 100)}% w · ${Math.round(m.fh * 100)}% h`,
        overflow,
        parts: m.empty.length ? `empty ${m.empty.join(', ')}` : 'ok',
        ok,
      });
    }
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(join(RESULTS, `${lesson.id}.json`), JSON.stringify(rows));
  });
