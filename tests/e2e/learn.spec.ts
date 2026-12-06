/// <reference lib="dom" />
// Learn mode (docs/LEARN_MODE.md, PROMPTS-PART20.md Phases 73, 74, 76): checkpoints (answer wrong →
// "Watch that part again" replays from replayFrom and the question comes back → answer right →
// the scene goes on), Learn / Revise (See it vs Notes view, answers shown in Revise), and every
// pilot scene renders. At 1280×800 and 375×812.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const stepNumber = (lesson: string, id: string) =>
  (JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', `${lesson}.json`), 'utf8')) as { sections: { steps: { id: string }[] }[] }).sections.flatMap((s) => s.steps).findIndex((s) => s.id === id) + 1;
const learn = ['class-03', 'class-06'].flatMap((lesson) =>
  Object.entries((JSON.parse(readFileSync(join(process.cwd(), 'src', 'learn', `${lesson}.json`), 'utf8')) as { steps: Record<string, { scene?: unknown }> }).steps)
    .filter(([, s]) => s.scene)
    .map(([id]) => [lesson, id] as const),
);

const scene = (page: Page) => page.locator('.diagram-panel .scene');
const counter = async (page: Page) => Number(/Beat (\d+)/.exec((await scene(page).locator('.anim-counter').getAttribute('aria-label')) ?? '')?.[1] ?? '0');

for (const vp of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`learn mode at ${vp.width}`, () => {
    test.use({ viewport: vp });

    test('tle-assume: wrong answer → watch again (beat 2 replays, the question returns) → right → beat 5', async ({ page }) => {
      await page.goto('/#/');
      await page.evaluate(() => localStorage.clear());
      await page.goto(`/#/lesson/class-06/${stepNumber('class-06', 'tle-assume')}`);
      await expect(scene(page)).toBeVisible();
      // it plays to the checkpoint (beat index 3 → frame 4) and stops with the question
      // UI v2.5: the question pops up over the scene
      const pop = page.locator('.qpop.is-check');
      const question = pop.locator('.checkpoint__options');
      await expect(question).toBeVisible({ timeout: 20_000 });
      expect(await counter(page)).toBe(4);
      await pop.getByRole('button', { name: '10⁹' }).click();
      await expect(pop.locator('.checkpoint.is-wrong')).toContainText('Not quite.');
      await pop.getByRole('button', { name: 'Watch that part again' }).click();
      // back to beat 2 (frame 3): its narration plays again, then the question returns
      await expect.poll(() => counter(page)).toBe(3);
      await expect(scene(page).locator('.bubble')).toContainText('Now let 1 second run');
      await expect(question).toBeVisible({ timeout: 20_000 });
      await pop.getByRole('button', { name: '10⁸' }).click();
      // right: it goes on to beat 5 (frame 6: the Try it controls)
      await expect.poll(() => counter(page), { timeout: 20_000 }).toBe(6);
      await expect(scene(page).locator('.mach__controls')).toBeVisible();
    });

    test('Learn opens on See it; Revise opens on Notes view and shows checkpoint answers', async ({ page }) => {
      // reduced motion: scenes open on their first beat and do not play by themselves
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/#/');
      await page.evaluate(() => localStorage.clear());
      const n = stepNumber('class-03', 'cmp-4');
      await page.goto(`/#/lesson/class-03/${n}`);
      await expect(page.getByRole('button', { name: 'See it' })).toHaveAttribute('aria-pressed', 'true');
      await expect(scene(page)).toBeVisible();
      await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Revise' }).click();
      await expect(page.getByRole('button', { name: 'Notes view' })).toHaveAttribute('aria-pressed', 'true');
      await expect(scene(page)).toHaveCount(0);
      await page.getByRole('button', { name: 'See it' }).click();
      // Revise: the checkpoint beat shows its answer, no buttons
      expect(await counter(page)).toBe(1);
      for (let k = 0; k < 5; k++) await scene(page).getByRole('button', { name: 'Next beat' }).click();
      await expect(scene(page).locator('.checkpoint__answer')).toContainText('2 <= 5 → yes');
      await expect(scene(page).locator('.checkpoint__options')).toHaveCount(0);
    });

    test('every pilot scene renders with its bubble', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/#/');
      await page.evaluate(() => localStorage.setItem('dsa-notebook:mode:v1', 'learn'));
      for (const [lesson, id] of learn) {
        await page.goto(`/#/lesson/${lesson}/${stepNumber(lesson, id)}`);
        await expect(scene(page), `${lesson}/${id}`).toBeVisible();
        await expect(scene(page).locator('.bubble')).toBeVisible();
      }
      expect(errors).toEqual([]);
    });
  });
}
