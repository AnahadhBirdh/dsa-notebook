// The feature guide: the first-visit welcome, the lesson tour, the ? marks and the /guide page.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { SECTIONS, TOUR } from '../../src/guide/content';

// a brand-new student: nothing in this browser yet
test.use({ storageState: { cookies: [], origins: [] } });

async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const card = (page: Page) => page.locator('.guide-card');

test('first visit: welcome → tour through every feature → done; then the ? button brings the marks back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to DSA Notebook' });
  await expect(welcome).toBeVisible();
  await axe(page);
  await welcome.getByRole('button', { name: /Take the 1-minute tour/ }).click();
  await expect(page).toHaveURL(/#\/lesson\/class-04\/2$/);
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await expect(card(page).getByRole('heading')).toHaveText(TOUR[0]!.title);
  // ? marks are on while the tour has not been done (UI v3: the page scrolls; a mark shows on each
  // feature that is on screen)
  expect(await page.locator('.guide-mark').count()).toBeGreaterThanOrEqual(3);
  await axe(page);

  const count = Number((await card(page).locator('.guide-card__eyebrow').textContent())!.match(/of (\d+)/)![1]);
  expect(count).toBeGreaterThanOrEqual(12);
  const seen: string[] = [];
  for (let k = 0; k < count; k++) {
    const title = (await card(page).getByRole('heading').textContent())!;
    seen.push(title);
    // the card is on screen, whole
    await expect.poll(async () => {
      const box = (await card(page).boundingBox())!;
      return box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900;
    }, { message: title }).toBe(true);
    if (k < count - 1) await card(page).getByRole('button', { name: 'Next', exact: true }).click();
  }
  // the order of the tour is the order in content.ts
  const order = TOUR.map((s) => s.title).filter((t) => seen.includes(t));
  expect(seen).toEqual(order);
  await card(page).getByRole('button', { name: 'Done' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('.guide-mark')).toHaveCount(0);

  // the ? button shows them again; one mark opens its own card, Esc closes it
  const toggle = page.locator('.guide-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.v3-watch .v25-vars').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'About: Variables' }).click();
  await expect(card(page).getByRole('heading')).toHaveText('Variables');
  await expect(card(page)).toContainText('What it does:');
  await expect(card(page)).toContainText('How to use it:');
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('.guide-mark').first()).toBeVisible();

  // remembered after a reload; the welcome does not come back
  await page.reload();
  await expect(page.locator('.guide-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#/');
  await expect(page.locator('.home2')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Welcome to DSA Notebook' })).toHaveCount(0);
});

test('Skip tour hides the marks; Close on the welcome is remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/');
  await page.getByRole('dialog', { name: 'Welcome to DSA Notebook' }).getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await expect(page.locator('.home2')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Welcome to DSA Notebook' })).toHaveCount(0);
  await page.goto('/#/lesson/class-04/2?tour=1');
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await card(page).getByRole('button', { name: 'Skip tour' }).click();
  await expect(page.locator('.guide-mark')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/lesson\/class-04\/2$/);
});

test('the Guide page: every section, ? key from any page, phone without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('dsa-onboarding-done', '1'));
  await page.goto('/#/practice');
  await page.locator('body').press('?');
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('How to use');
  for (const s of SECTIONS) await expect(page.getByRole('heading', { level: 2, name: s.title })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Guide' })).toHaveAttribute('aria-current', 'page');
  await axe(page);
  // ? does nothing while typing
  await page.goto('/#/playground');
  await page.waitForTimeout(500);
  const box = page.locator('input').first();
  if (await box.count()) {
    await box.focus();
    await page.keyboard.press('?');
    await expect(page).toHaveURL(/#\/playground/);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/guide');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: /Take the lesson tour/ }).click();
  await expect(card(page)).toBeVisible({ timeout: 15_000 });
  await expect(card(page)).toHaveClass(/is-sheet/);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await axe(page);
});
