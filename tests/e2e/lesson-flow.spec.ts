/// <reference lib="dom" />
// UI v3 (docs/UI_V3.md): a lesson reads top to bottom. For every lesson, on its first step, the
// last step of each chapter and one step with code:
//   the column: chapter bar, title, Read and understand, [Guess first], Watch it run, Back / Next;
//               no rail, no side column, no notebook tab
//   chapter bar the dot count is the chapter's step count; "Step i of n" is right
//   player      paused on load (nothing moves for 3 s); Play plays; Pause stops
//   pop-out     ⤢ opens the dialog with focus inside, at the same moment; Esc closes and focus
//               returns to ⤢
//   Next        on a chapter's last step it opens the next chapter's first step
// Also: changing N re-runs the scene and the Variables; no sideways scroll at 360 / 768 / 1280 /
// 1440; axe finds no serious issue on a step with a question and on a code step.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Step {
  id: string;
  code?: unknown;
  interaction?: { type: string };
  diagram: { type: string };
}
interface Lesson {
  id: string;
  classNumber: number;
  sections: { title: string; steps: Step[] }[];
}
const lessons: Lesson[] = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);

/** The steps to check: the first, each section's last, and the first with code. */
function picks(lesson: Lesson): { n: number; chapterSteps: number; inChapter: number; lastOfChapter: boolean; hasQuestion: boolean }[] {
  const out = new Map<number, { n: number; chapterSteps: number; inChapter: number; lastOfChapter: boolean; hasQuestion: boolean }>();
  let n = 0;
  let codeDone = false;
  for (const s of lesson.sections) {
    s.steps.forEach((st, k) => {
      n++;
      const last = k === s.steps.length - 1;
      const take = n === 1 || last || (!codeDone && st.code !== undefined);
      if (st.code !== undefined) codeDone = true;
      if (take) out.set(n, { n, chapterSteps: s.steps.length, inChapter: k + 1, lastOfChapter: last, hasQuestion: st.interaction?.type === 'predict' });
    });
  }
  return [...out.values()];
}

async function open(page: Page, lessonId: string, n: number) {
  await page.goto(`/#/lesson/${lessonId}/${n}`);
  await page.locator('#step-title').waitFor();
  // the same lesson only changes the hash: wait until this step is drawn (its dot is the current one)
  await page.waitForFunction((k) => document.querySelector('.v3-dots a[aria-current="step"]')?.getAttribute('href')?.endsWith(`/${k}`) ?? false, n);
  // page.goto changes only the hash: the router sees a "Back" (POP) and ScrollMemory restores an old
  // position for a moment; let it finish, then start from the top as a student arriving by Next does
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => !(document.querySelector('.v24-loading, .narration')?.textContent ?? '').includes('Running the code'), null, { timeout: 30_000 }).catch(() => undefined);
}

const beat = (page: Page) => page.evaluate(() => document.querySelector('.v3-watch .anim-counter')?.getAttribute('aria-label') ?? null);

for (const lesson of lessons)
  test(`lesson flow: ${lesson.id}`, async ({ page }) => {
    test.setTimeout(6 * 60 * 1000);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const p of picks(lesson)) {
      const at = `${lesson.id}/${p.n}`;
      await open(page, lesson.id, p.n);
      // the column, in order
      const tops = await page.evaluate(() => {
        const top = (s: string) => document.querySelector(s)?.getBoundingClientRect().top ?? null;
        return {
          old: document.querySelector('.rail, .rail-map, .v25-side, .nb-tab, .qchip') !== null,
          order: [top('.v3-bar'), top('#step-title'), top('.v3-read'), top('.v3-guess'), top('.v3-watch'), top('.v3-foot')],
        };
      });
      expect(tops.old, `${at}: an old part is still on the page`).toBe(false);
      const order = tops.order.filter((x): x is number => x !== null);
      expect(order.length, `${at}: blocks`).toBe(p.hasQuestion ? 6 : 5);
      for (let k = 1; k < order.length; k++) expect(order[k], `${at}: block ${k} order`).toBeGreaterThan(order[k - 1] as number);
      // the chapter bar
      await expect(page.locator('.v3-dots a'), at).toHaveCount(p.chapterSteps);
      await expect(page.locator('.v3-bar__count'), at).toHaveText(`Step ${p.inChapter} of ${p.chapterSteps}`);
      await expect(page.locator('.v3-dots a[aria-current="step"]'), at).toHaveCount(1);

      // the player: paused on load, Play plays, Pause stops
      const play = page.locator('.v3-watch .anim-play').first();
      if (await play.count()) {
        const b0 = await beat(page);
        await page.waitForTimeout(3000);
        expect(await beat(page), `${at}: moved by itself`).toBe(b0);
        await expect(play, at).toHaveAttribute('aria-label', 'Play');
        if (p.hasQuestion) {
          await page.locator('.v3-guess').getByRole('button', { name: 'Show me the answer' }).click();
        }
        const count = Number(/of (\d+)/.exec(b0 ?? '')?.[1] ?? '1');
        if (count > 1 && (await play.isEnabled())) {
          await play.click();
          await expect.poll(() => beat(page), { message: `${at}: Play`, timeout: 8000 }).not.toBe(b0);
          const pauseBtn = page.locator('.v3-watch .anim-play[aria-label="Pause"]');
          if (await pauseBtn.count()) await pauseBtn.click();
          const stopped = await beat(page);
          await page.waitForTimeout(2500);
          expect(await beat(page), `${at}: Pause`).toBe(stopped);
        }
      }

      // the pop-out: the same player, big
      const popBtn = page.locator('.v3-pop-btn');
      await popBtn.click();
      const dialog = page.locator('.v3-watch[role="dialog"]');
      await expect(dialog, at).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.querySelector('.v3-watch')?.contains(document.activeElement) ?? false), { message: `${at}: focus in the pop-out` }).toBe(true);
      const inPop = await beat(page);
      await page.keyboard.press('Escape');
      await expect(dialog, at).toHaveCount(0);
      await expect(popBtn, `${at}: focus back on ⤢`).toBeFocused();
      expect(await beat(page), `${at}: the same moment after the pop-out`).toBe(inPop);

      // Next on a chapter's last step: the next chapter's first step
      if (p.lastOfChapter && p.n < lesson.sections.flatMap((s) => s.steps).length) {
        await expect(page.locator('.v3-foot__done'), at).toBeVisible();
        await expect(page.locator('.v3-foot__next'), at).toContainText('Next chapter');
        await page.locator('.v3-foot__next').click();
        await expect(page, at).toHaveURL(new RegExp(`/lesson/${lesson.id}/${p.n + 1}$`));
        await expect(page.locator('.v3-bar__count'), at).toHaveText(/^Step 1 of \d+$/);
      }
    }
  });

test('changing N re-runs the scene and the Variables, paused at the first moment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'class-03', 15);
  const tryBox = page.locator('.v3-watch__try .try');
  await expect(tryBox).toBeVisible();
  const vars = page.locator('.v3-watch .v25-vars');
  await page.locator('.v3-watch .anim-play').first().click();
  await page.waitForTimeout(2500);
  const before = (await vars.textContent()) ?? '';
  const result = (await tryBox.locator('.try__result').textContent()) ?? '';
  await tryBox.getByRole('button', { name: /^Increase/ }).first().click();
  await expect(tryBox.locator('.try__result')).not.toHaveText(result);
  await expect.poll(() => vars.textContent()).not.toBe(before);
  await expect(page.locator('.v3-watch .anim-counter').first()).toHaveAttribute('aria-label', /Beat 1 of/);
  await expect(page.locator('.v3-watch .anim-play').first()).toHaveAttribute('aria-label', 'Play');
});

test('Guess first → Watch it run plays the animation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'class-04', 11);
  const guess = page.locator('.v3-guess');
  await expect(guess).toContainText('GUESS FIRST');
  await expect(page.locator('.v3-watch .anim-play').first()).toBeDisabled();
  await guess.locator('.qpop__option').first().click();
  await expect(guess.locator('.qpop__verdict')).toBeVisible();
  await guess.getByRole('button', { name: /Watch it run/ }).click();
  await expect(page.locator('.v3-watch .anim-play').first()).toHaveAttribute('aria-label', 'Pause', { timeout: 5000 });
});

for (const width of [360, 768, 1280, 1440])
  test(`no sideways scroll at ${width}px (a code step, a scene step, the pop-out, a Class page)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    for (const path of ['/#/lesson/class-04/11', '/#/lesson/class-06/8', '/#/class/class-06-5']) {
      await page.goto(path);
      await page.waitForTimeout(800);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
    await page.goto('/#/lesson/class-04/11');
    await page.locator('.v3-pop-btn').click();
    await page.waitForTimeout(400);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `pop-out at ${width}`).toBeLessThanOrEqual(0);
  });

test('axe: a question step, a code step and the pop-out', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const audit = async (label: string) => {
    await page.waitForTimeout(600);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const bad = result.violations.filter((v) => v.id === 'color-contrast' || v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${label}: ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  };
  await open(page, 'class-04', 11);
  await audit('class-04/11');
  await open(page, 'class-03', 15);
  await audit('class-03/15');
  await page.locator('.v3-pop-btn').click();
  await audit('class-03/15 pop-out');
});
