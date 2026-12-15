// UI v2.5 helpers for the browser tests (docs/UI_V2_5.md): the question pop-up and the controls.
import type { Page } from '@playwright/test';

/** A step's "Guess first" card: "Show me the answer" (the scene unlocks). UI v3: the card is on
 * the page (no Close); a pop-up (a Learn checkpoint) still has one. */
export async function answerQuestion(page: Page): Promise<void> {
  const show = page.locator('.qpop').getByRole('button', { name: 'Show me the answer' });
  if (await show.count()) {
    await show.click();
    const close = page.locator('.qpop').getByRole('button', { name: 'Close', exact: true });
    if (await close.count()) await close.click();
  }
}

/** Closes the pop-up without answering (the scene stays locked). */
export async function closeQuestion(page: Page): Promise<void> {
  const x = page.locator('.qpop__close');
  if (await x.count()) await x.click();
}

/** Restart: in the speed menu (1× → Restart). */
export async function restart(page: Page): Promise<void> {
  await page.locator('.v25-speed__btn').first().click();
  await page.locator('.v25-speed__menu').getByRole('button', { name: 'Restart' }).click();
}
