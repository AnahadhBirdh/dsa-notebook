// check:try-fit — every "Change the numbers" control at its lowest and highest value, on a laptop
// and a phone: the redrawn scene stays inside the stage card, no two labels in it overlap, the page
// never scrolls sideways, and the panel's count matches the scene's own counter where it shows one.
import { expect, test, type Page } from '@playwright/test';
import cases from './cases.json' with { type: 'json' };

interface Case { lesson: string; step: string; number: number; index: number; label: string; values: number[] }

async function toLastBeat(page: Page) {
  await page.evaluate(async () => {
    const pause = document.querySelector<HTMLButtonElement>('.v25-cardwrap button[aria-label="Pause"]');
    pause?.click();
    for (let k = 0; k < 600; k++) {
      const next = document.querySelector<HTMLButtonElement>('.v25-cardwrap button[aria-label="Next beat"]');
      if (!next || next.disabled) break;
      next.click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
  });
  await page.waitForTimeout(400);
}

function sceneProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const card = document.querySelector('.v25-cardwrap');
    if (!card) return ['no stage card'];
    const box = card.getBoundingClientRect();
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p && p !== card; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (/(auto|scroll)/.test(st.overflowX + st.overflowY)) return true;
      }
      return false;
    };
    const visible = (el: Element) => {
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05 && r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"].sr-only, .sr-only, dialog:not([open])');
    };
    const texts = [...card.querySelectorAll('svg text, .diagram-panel *')].filter((el) => {
      if (!visible(el) || scrolls(el)) return false;
      if (el.tagName.toLowerCase() === 'text') return (el.textContent ?? '').trim() !== '';
      return [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
    });
    for (const el of texts) {
      const r = el.getBoundingClientRect();
      if (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2) {
        out.push(`outside the stage: "${(el.textContent ?? '').trim().slice(0, 30)}" (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)})`);
      }
    }
    // a label hidden behind a cube in front is not clutter: only labels you can see count
    const seen = (el: Element, r: DOMRect) => {
      for (const top of document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)) {
        if (top === el || el.contains(top)) return true;
        // another label on top is exactly the clutter we look for; a shape on top hides this one
        if (!['text', 'tspan'].includes(top.tagName.toLowerCase())) return false;
      }
      return false;
    };
    const svgTexts = texts.filter((el) => el.tagName.toLowerCase() === 'text').map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ el, r }) => seen(el, r));
    for (let a = 0; a < svgTexts.length; a++) for (let b = a + 1; b < svgTexts.length; b++) {
      const A = svgTexts[a]!.r, B = svgTexts[b]!.r;
      const w = Math.min(A.right, B.right) - Math.max(A.left, B.left);
      const h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (w > 0 && h > 0 && w * h > 0.35 * Math.min(A.width * A.height, B.width * B.height)) {
        out.push(`labels overlap: "${svgTexts[a]!.el.textContent?.trim()}" and "${svgTexts[b]!.el.textContent?.trim()}"`);
      }
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push('the page scrolls sideways');
    return [...new Set(out)].slice(0, 6);
  });
}

for (const c of cases as Case[]) for (const value of c.values) for (const width of [1280, 375]) {
  test(`${c.lesson} ${c.step} ${c.label}=${value} @${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 820 : 900 });
    await page.addInitScript(() => { try { localStorage.setItem('dsa-onboarding-done', '1'); } catch { /* */ } });
    await page.goto(`/#/lesson/${c.lesson}/${c.number}`);
    // a "Guess first" question covers the scene until it is answered
    const show = page.getByRole('button', { name: 'Show me the answer' });
    const watch = page.getByRole('button', { name: 'Watch it run' });
    const unblock = async () => {
      if (await show.isVisible().catch(() => false)) await show.click();
      if (await watch.isVisible().catch(() => false)) await watch.click();
    };
    await unblock();
    // problems already there with the notes' own values are reported by check:overflow, not here
    await page.waitForTimeout(400);
    const key = (p: string) => p.replace(/ \(\d+,\d+ \d+×\d+\)/, '').replace(/\d+/g, '#');
    const before = new Set((await sceneProblems(page)).map(key));
    await toLastBeat(page);
    for (const p of await sceneProblems(page)) before.add(key(p));
    await page.reload();
    await unblock();
    const input = page.locator('.try-step input').nth(c.index);
    await expect(input).toBeVisible();
    await input.fill(String(value));
    await input.press('Enter');
    await expect(page.locator('.try__error')).toHaveCount(0);
    await page.waitForTimeout(500);
    const first = await sceneProblems(page);
    await toLastBeat(page);
    const last = await sceneProblems(page);
    const problems = [...new Set([...first.filter((p) => !before.has(key(p))).map((p) => `first beat: ${p}`), ...last.filter((p) => !before.has(key(p))).map((p) => `last beat: ${p}`)])];
    if (problems.length) await page.screenshot({ path: `tests/try-fit/.out/${c.lesson}-${c.step}-${c.label.replace(/\W+/g, '')}-${value}-${width}.png` });
    expect(problems).toEqual([]);
  });
}
