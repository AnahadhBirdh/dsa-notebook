/// <reference lib="dom" />
// npm run check:overflow (docs/UI_V2_4.md section 1): on every lesson step, every practice question
// and the home page, at 1440 × 900, 1280 × 720 and 375 × 812, before and after an answer is picked:
//   (o) no element is wider inside than its box (scrollWidth > clientWidth + 1), except code blocks
//       and rows that scroll sideways on purpose (overflow-x auto/scroll inside pre/code, or
//       marked data-scroll-x)
//   (s) no text box overlaps a sibling box
//   (f) no flex or grid container has bare text or <sup>/<sub> as a direct child
// Every failure: page, size, state, rule, element and size.
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';

interface Lesson {
  id: string;
  sections: { steps: { id: string }[] }[];
}
const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson)
  .filter((l) => !process.env.OVERFLOW_LESSONS || process.env.OVERFLOW_LESSONS.split(',').includes(l.id));
const practice = readdirSync(join(process.cwd(), 'src', 'practice'))
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => (JSON.parse(readFileSync(join(process.cwd(), 'src', 'practice', f), 'utf8')) as { questions: { id: string; kind: string }[] }).questions);
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 375, height: 812 },
];
const RESULTS = join(process.cwd(), 'tests', 'overflow', '.results');

function check(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.querySelector('#root') ?? document.body;
    const css = new Map<Element, CSSStyleDeclaration>();
    const style = (el: Element) => {
      let st = css.get(el);
      if (!st) {
        st = getComputedStyle(el);
        css.set(el, st);
      }
      return st;
    };
    const rects = new Map<Element, DOMRect>();
    const rect = (el: Element) => {
      let r = rects.get(el);
      if (!r) {
        r = el.getBoundingClientRect();
        rects.set(el, r);
      }
      return r;
    };
    const name = (el: Element) => {
      const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 32);
      return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}> "${text}"`;
    };
    const visible = new Map<Element, boolean>();
    const shown = (el: Element): boolean => {
      const known = visible.get(el);
      if (known !== undefined) return known;
      const st = style(el);
      const r = rect(el);
      const parent = el.parentElement;
      const ok =
        st.display !== 'none' &&
        st.visibility !== 'hidden' &&
        Number(st.opacity) >= 0.05 &&
        r.width > 0 &&
        r.height > 0 &&
        !el.classList.contains('sr-only') && !(el.parentElement?.tagName === 'DETAILS' && !(el.parentElement as HTMLDetailsElement).open && el.tagName !== 'SUMMARY') && !(st.position === 'absolute' && r.width <= 1 && r.height <= 1) &&
        !el.hasAttribute('hidden') &&
        (!parent || parent === root || shown(parent));
      visible.set(el, ok);
      return ok;
    };
    const scrollsOnPurpose = (el: Element) => /auto|scroll/.test(style(el).overflowX) && !!el.closest('pre, code, [data-scroll-x], .cm-editor, table, [role="tablist"]');
    const skip = 'svg, .cm-editor, pre, code, [data-overflow-ok]';
    const all = [...root.querySelectorAll('*')].filter((el) => el instanceof HTMLElement && !el.closest(skip)) as HTMLElement[];
    for (const el of all) {
      if (!shown(el)) continue;
      const st = style(el);
      // (o) wider inside than its box
      if (st.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && !scrollsOnPurpose(el)) {
        const box = rect(el);
        let sticks = st.overflowX !== 'visible';
        // a visible overflow counts when TEXT sticks out (decorative bleeds such as a border that
        // runs to the card edge are fine); text inside a box that scrolls on purpose is fine too
        if (!sticks)
          for (const c of el.querySelectorAll('*')) {
            if (c.closest('svg') && !(c instanceof SVGSVGElement)) continue;
            if (![...c.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')) continue;
            if (!shown(c)) continue;
            const scroller = c.parentElement?.closest('pre, [data-scroll-x], .cm-editor');
            if (scroller && el.contains(scroller) && scroller !== el) continue;
            const r = rect(c);
            if (r.right > box.right + 1 || r.left < box.left - 1) {
              sticks = true;
              break;
            }
          }
        if (sticks) out.push(`(o) ${name(el)} content ${el.scrollWidth}px in ${el.clientWidth}px`);
      }
      // (f) flex / grid: bare text next to other children, or <sup>/<sub> as a child
      if (/flex|grid/.test(st.display)) {
        const bare = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
        if (bare && el.children.length > 0) out.push(`(f) ${name(el)} has bare text next to other ${st.display} children`);
        if ([...el.children].some((c) => c.tagName === 'SUP' || c.tagName === 'SUB')) out.push(`(f) ${name(el)} has <sup>/<sub> as a ${st.display} child`);
      }
      // (s) text of one child box overlapping text of a sibling box (boxes only: inline text wraps)
      const kids = [...el.children].filter(
        (c) => c instanceof HTMLElement && shown(c) && !['inline', 'contents'].includes(style(c).display) && !['fixed', 'sticky'].includes(style(c).position) && c.getAttribute('aria-hidden') !== 'true',
      ) as HTMLElement[];
      if (kids.length > 1) {
        const textRects = (k: HTMLElement) => {
          const out: DOMRect[] = [];
          const walker = document.createTreeWalker(k, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!(n.textContent ?? '').trim() || !n.parentElement || !shown(n.parentElement) || n.parentElement.closest('svg')) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            // only the part you can see: clipped by every scrolling / clipping box above it
            let clip = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
            for (let up = n.parentElement as Element | null; up && up !== root; up = up.parentElement) {
              const st = style(up);
              if (st.overflowX !== 'visible' || st.overflowY !== 'visible') {
                const r = rect(up);
                clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) };
              }
            }
            for (const r of range.getClientRects()) {
              const v = new DOMRect(Math.max(r.left, clip.l), Math.max(r.top, clip.t), 0, 0);
              const right = Math.min(r.right, clip.r);
              const bottom = Math.min(r.bottom, clip.b);
              if (right - v.left > 0 && bottom - v.top > 0) out.push(new DOMRect(v.left, v.top, right - v.left, bottom - v.top));
            }
          }
          return out;
        };
        const texts = kids.map(textRects);
        for (let a = 0; a < kids.length; a++)
          for (let b = a + 1; b < kids.length; b++) {
            const hitAt = (texts[a] ?? []).flatMap((ra) => (texts[b] ?? []).map((rb) => [Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)])).find(([w, h]) => (w ?? 0) > 2 && (h ?? 0) > 2);
            if (hitAt) out.push(`(s) ${name(kids[a] as Element)} overlaps ${name(kids[b] as Element)} by ${Math.round(hitAt[0] ?? 0)}×${Math.round(hitAt[1] ?? 0)}px`);
          }
      }
    }
    return out;
  });
}

async function settle(page: Page) {
  await page.waitForTimeout(250);
  await page.evaluate(() => document.fonts.ready);
}

function save(key: string, pages: number, failures: string[]) {
  mkdirSync(RESULTS, { recursive: true });
  appendFileSync(join(RESULTS, `${key}.json`), JSON.stringify({ pages, failures }));
}

for (const lesson of lessons)
  for (const size of SIZES)
    test(`lesson ${lesson.id} @${size.width}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const failures: string[] = [];
      let pages = 0;
      const steps = lesson.sections.flatMap((s) => s.steps);
      {
        await page.setViewportSize(size);
        for (const [k, step] of steps.entries()) {
          await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
          await page.locator('#step-title').waitFor();
          await settle(page);
          const where = `${lesson.id}/${step.id} @${size.width}`;
          for (const f of await check(page)) failures.push(`${where} before: ${f}`);
          pages++;
          const option = page.locator('.predict__option').first();
          if (await option.count()) {
            await option.click();
            await settle(page);
            for (const f of await check(page)) failures.push(`${where} after: ${f}`);
            pages++;
          }
        }
      }
      save(`lesson-${lesson.id}-${size.width}`, pages, failures);
    });

test('practice questions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  let pages = 0;
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const q of practice) {
      await page.goto(`/#/practice/${q.id}`);
      await page.waitForTimeout(150);
      await settle(page);
      const where = `practice/${q.id} @${size.width}`;
      for (const f of await check(page)) failures.push(`${where} before: ${f}`);
      pages++;
      const option = page.locator('.pr-option').first();
      if (await option.count()) {
        await option.click();
        await settle(page);
        for (const f of await check(page)) failures.push(`${where} after: ${f}`);
        pages++;
      }
    }
  }
  save('practice', pages, failures);
});

test('home page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  let pages = 0;
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/#/');
    await settle(page);
    for (const tab of ['1-second tray', 'Loop', 'Halving', 'Nested loops', 'Call stack'])
      for (const view of ['Notes', 'Code', 'Plain']) {
        await page.getByRole('button', { name: view, exact: true }).click();
        await page.getByRole('tab', { name: new RegExp(tab) }).click();
        await settle(page);
        for (const f of await check(page)) failures.push(`home ${tab}/${view} @${size.width}: ${f}`);
        pages++;
      }
  }
  save('home', pages, failures);
});
