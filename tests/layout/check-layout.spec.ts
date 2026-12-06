/// <reference lib="dom" />
// npm run check:layout (docs/UI_V2_1.md section 3): for every frame of every scene and every
// animated diagram in every lesson (Learn scenes and the Notes view of their steps), at 1440, 1024
// and 375 px:
//   (a) no two text boxes intersect
//   (b) no text box intersects geometry of another zone (scenes mark zones with data-zone)
//   (c) every text box is inside its parent box (a chip's text in its pill, an HTML text in its
//       element) and inside the scene's SVG with ≥ 8 px margin
//   (d) the bubble does not intersect the scene
//   (e) the pointer path does not cross any text box (except the anchor's own)
// Every failure: lesson, step, view, width, frame and the two elements. The run writes one result
// file per test; tests/layout/summary.ts prints the report.

import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';

interface Step {
  id: string;
  diagram: { type: string; animation?: unknown };
}
interface Lesson {
  id: string;
  sections: { steps: Step[] }[];
}

const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson)
  .filter((l) => !process.env.LAYOUT_LESSONS || process.env.LAYOUT_LESSONS.split(',').includes(l.id));
const learnScenes = new Set<string>();
for (const f of readdirSync(join(process.cwd(), 'src', 'learn')).filter((x) => x.endsWith('.json'))) {
  const l = JSON.parse(readFileSync(join(process.cwd(), 'src', 'learn', f), 'utf8')) as { lesson: string; steps: Record<string, { scene?: unknown }> };
  for (const [id, s] of Object.entries(l.steps)) if (s.scene) learnScenes.add(`${l.lesson}/${id}`);
}
const RESULTS = join(process.cwd(), 'tests', 'layout', '.results');
const WIDTHS = (process.env.LAYOUT_WIDTHS ?? '1440,1024,375').split(',').map(Number);

/** The five rules on the current frame. */
function checkFrame(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const panel = document.querySelector('.diagram-panel');
    const body = panel?.querySelector<HTMLElement>('.anim__body');
    const scene = body?.querySelector<HTMLElement>('.anim__stage');
    if (!body || !scene) return out;
    type R = { l: number; t: number; r: number; b: number };
    const rect = (r: DOMRect): R => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    const hit = (a: R, b: R, pad = 1) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > pad && Math.min(a.b, b.b) - Math.max(a.t, b.t) > pad;
    const inside = (a: R, b: R, m = 0) => a.l >= b.l + m - 1 && a.r <= b.r - m + 1 && a.t >= b.t + m - 1 && a.b <= b.b - m + 1;
    const name = (el: Element) => {
      const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : ((el.className as unknown as SVGAnimatedString).baseVal ?? '').split(' ')[0];
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 28);
      return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}> "${text}"`;
    };
    const shown = (el: Element) => {
      if (el.closest('[aria-hidden="true"]:not(svg), .sr-only, details:not([open]) > :not(summary)')) return false;
      const st = getComputedStyle(el);
      return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
    };
    const visibleIn = (r: R, clip: R) => r.b > clip.t && r.t < clip.b;
    const sceneR = rect(scene.getBoundingClientRect());

    // the scene's text boxes: SVG <text>, and HTML text nodes (their own line boxes)
    interface T {
      el: Element;
      r: R;
      zone: string | null;
      /** HTML text: its line boxes, and the block it flows in (text in one block never overlaps by flow) */
      lines?: R[];
      block?: Element;
    }
    const blockOf = (el: Element): Element => {
      for (let e: Element | null = el; e; e = e.parentElement) if (!getComputedStyle(e).display.startsWith('inline')) return e;
      return el;
    };
    const texts: T[] = [];
    scene.querySelectorAll('text').forEach((el) => {
      if (!shown(el)) return;
      const r = rect(el.getBoundingClientRect());
      if (r.r - r.l < 2 || !(el.textContent ?? '').trim()) return;
      texts.push({ el, r, zone: el.closest('[data-zone]')?.getAttribute('data-zone') ?? null });
    });
    const walker = document.createTreeWalker(scene, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || parent.closest('svg') || !(n.textContent ?? '').trim() || !shown(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rs = [...range.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
      if (!rs.length) continue;
      const r = { l: Math.min(...rs.map((x) => x.left)), t: Math.min(...rs.map((x) => x.top)), r: Math.max(...rs.map((x) => x.right)), b: Math.max(...rs.map((x) => x.bottom)) };
      if (!visibleIn(r, sceneR)) continue;
      texts.push({ el: parent, r, zone: null, lines: rs.map(rect), block: blockOf(parent) });
    }
    // (a)
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const A = texts[i] as T;
        const B = texts[j] as T;
        if (A.el === B.el) continue;
        if (A.block && A.block === B.block) continue;
        const la = A.lines ?? [A.r];
        const lb = B.lines ?? [B.r];
        if (la.some((x) => lb.some((y) => hit(x, y)))) out.push(`(a) text overlaps text: ${name(A.el)} ↔ ${name(B.el)}`);
      }
    // (b) text vs geometry of another zone
    const zones = [...scene.querySelectorAll('[data-zone]')];
    if (zones.length)
      for (const t of texts) {
        if (!t.zone) continue;
        for (const z of zones) {
          if (z.getAttribute('data-zone') === t.zone) continue;
          z.querySelectorAll<SVGGeometryElement>('polygon, rect, circle, ellipse, path, line').forEach((g) => {
            if (g.closest('[data-zone]') !== z || g.classList.contains('iso-shadow') || !shown(g)) return;
            const r = rect(g.getBoundingClientRect());
            if (!hit(t.r, r, 2)) return;
            // the real shape (not its bounding box): sample the text box on a 4 × 3 grid
            const m = g.getScreenCTM()?.inverse();
            const svg = g.ownerSVGElement;
            if (!m || !svg) return;
            const fill = getComputedStyle(g).fill;
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 3; j++) {
                const p = new DOMPoint(t.r.l + ((i + 0.5) / 4) * (t.r.r - t.r.l), t.r.t + ((j + 0.5) / 3) * (t.r.b - t.r.t)).matrixTransform(m);
                if ((fill !== 'none' && g.isPointInFill(p)) || g.isPointInStroke(p)) {
                  out.push(`(b) text in zone ${t.zone} on geometry of zone ${z.getAttribute('data-zone')}: ${name(t.el)} ↔ ${name(g)}`);
                  return;
                }
              }
          });
        }
      }
    // (c) inside its parent box, and inside the SVG with 8px margin
    for (const t of texts) {
      const svg = t.el.closest('svg');
      if (svg) {
        const vb = svg.viewBox.baseVal;
        const sr = svg.getBoundingClientRect();
        // preserveAspectRatio meet (UI v2.5 scenes): the drawing scales by the tighter side
        const scale = vb && vb.width && vb.height ? Math.min(sr.width / vb.width, sr.height / vb.height) : 1;
        if (!inside(t.r, rect(sr), 8 * scale)) out.push(`(c) text outside the scene's 8px margin: ${name(t.el)}`);
        const pill = t.el.closest('.iso-chip')?.querySelector('.iso-chip__pill');
        if (pill && !inside(t.r, rect(pill.getBoundingClientRect()))) out.push(`(c) chip text outside its chip: ${name(t.el)}`);
      } else {
        const box = rect(t.el.getBoundingClientRect());
        const st = getComputedStyle(t.el);
        if (st.display !== 'inline' && st.overflow === 'visible' && !inside(t.r, box)) out.push(`(c) text outside its box: ${name(t.el)}`);
      }
    }
    // (d) the bubble and the scene
    const bubble = body.querySelector('.bubble');
    if (bubble && hit(rect(bubble.getBoundingClientRect()), sceneR)) out.push('(d) the bubble overlaps the scene');
    // (e) the pointer path and text boxes
    // UI v2.4: the scene card shows no pointer line (the bubble bar sits above the scene)
    const pointer = body.querySelector('.bubble-pointer');
    const path = pointer && getComputedStyle(pointer).display !== 'none' ? pointer.querySelector('path')?.getAttribute('d') : null;
    if (path) {
      const br = body.getBoundingClientRect();
      const pts = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]) + br.left, Number(m[2]) + br.top] as [number, number]);
      const anchor = body.querySelector('.bubble-anchor');
      for (const t of texts) {
        if (anchor && (anchor === t.el || anchor.contains(t.el) || t.el.contains(anchor))) continue;
        for (let k = 1; k < pts.length; k++) {
          const [x1, y1] = pts[k - 1] as [number, number];
          const [x2, y2] = pts[k] as [number, number];
          const seg = { l: Math.min(x1, x2) - 0.5, r: Math.max(x1, x2) + 0.5, t: Math.min(y1, y2) - 0.5, b: Math.max(y1, y2) + 0.5 };
          if (hit(seg, t.r, 0.5)) {
            out.push(`(e) the pointer crosses ${name(t.el)}`);
            break;
          }
        }
      }
    }
    return [...new Set(out)];
  });
}

async function frameCount(page: Page): Promise<number> {
  const counter = page.locator('.diagram-panel .anim-counter').first();
  if (!(await counter.count())) return 1;
  return Number(/of (\d+)/.exec((await counter.getAttribute('aria-label')) ?? '')?.[1] ?? '1');
}

async function walk(page: Page, label: string, failures: string[]): Promise<number> {
  const panel = page.locator('.diagram-panel');
  // UI v2.5: the question pop-up ("Show me the answer", Close); no Table view any more
  const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
  if (await show.count()) {
    await show.click();
    await page.locator('.qpop').getByRole('button', { name: 'Close', exact: true }).click();
  }
  if (!(await panel.locator('.anim').count())) return 0;
  await page.waitForFunction(() => !document.querySelector('.diagram-panel .narration')?.textContent?.includes('Running the code'), null, { timeout: 30_000 }).catch(() => undefined);
  // Restart is in the speed menu (UI v2.5)
  const speed = panel.locator('.v25-speed__btn');
  if (await speed.count()) {
    await speed.first().click();
    await page.locator('.v25-speed__menu').getByRole('button', { name: 'Restart' }).click();
  } else {
    const restart = panel.getByRole('button', { name: 'Restart' });
    if (await restart.count()) await restart.first().click();
  }
  const pause = panel.getByRole('button', { name: /^Pause/ });
  if (await pause.count()) await pause.first().click();
  const n = await frameCount(page);
  for (let f = 0; f < n; f++) {
    if (f > 0) {
      const next = panel.getByRole('button', { name: /^Next( beat)?$/ }).first();
      if (await next.isDisabled()) {
        // a checkpoint (UI v2.5: in the pop-up over the scene): answer it (first option) and carry on
        const opt = page.locator('.qpop.is-check .checkpoint__options .checkpoint__btn, .diagram-panel .checkpoint__options .checkpoint__btn').first();
        if (await opt.count()) await opt.click();
        const cont = page.locator('.qpop.is-check, .diagram-panel').getByRole('button', { name: 'Continue' });
        if (await cont.count()) await cont.first().click();
        if (await pause.count()) await pause.first().click();
        if (await next.isDisabled()) break;
      }
      await next.click();
    }
    await page.waitForTimeout(f === 0 ? 400 : 140);
    for (const p of await checkFrame(page)) failures.push(`${label} frame ${f + 1}: ${p}`);
  }
  return n;
}

for (const lesson of lessons)
  for (const width of WIDTHS)
    test(`layout ${lesson.id} at ${width}`, async ({ page }) => {
      test.setTimeout(30 * 60_000);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/#/');
      await page.evaluate(() => localStorage.setItem('dsa-notebook:mode:v1', 'learn'));
      const failures: string[] = [];
      let frames = 0;
      const steps = lesson.sections.flatMap((s) => s.steps);
      for (let k = 0; k < steps.length; k++) {
        const step = steps[k] as Step;
        const hasScene = learnScenes.has(`${lesson.id}/${step.id}`);
        if (!step.diagram.animation && !hasScene) continue;
        await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
        await page.locator('#step-title').waitFor();
        const label = `${lesson.id} step ${k + 1} (${step.id}) at ${width}`;
        frames += await walk(page, `${label}${hasScene ? ' [scene]' : ''}`, failures);
        if (hasScene && step.diagram.animation) {
          await page.getByRole('button', { name: 'Notes view' }).first().click();
          frames += await walk(page, `${label} [notes view]`, failures);
        }
      }
      mkdirSync(RESULTS, { recursive: true });
      appendFileSync(join(RESULTS, `${lesson.id}-${width}.json`), JSON.stringify({ lesson: lesson.id, width, frames, failures }));
    });
