// The account pages against the fake Supabase: what a guest, a member, a classmate and an older
// backend see; nothing spills sideways on a phone or a laptop, light or night; no serious a11y issues.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
// @ts-expect-error plain JS helper shared with the screenshot script
import { installMock } from './mock.mjs';

const MEERA = '00000000-0000-4000-8000-000000000000';

async function open(page: Page, route: string, opts: Record<string, unknown> = {}) {
  await installMock(page, opts);
  await page.goto('/#' + route);
}

async function noSidewaysScroll(page: Page) {
  const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(scroll, 'page must not scroll sideways').toBeLessThanOrEqual(client);
}

async function noSeriousA11y(page: Page) {
  const result = await new AxeBuilder({ page }).include('.acct').analyze();
  const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test('guest: profile and leaderboard ask to sign in', async ({ page }) => {
  await open(page, '/profile', { signedIn: false });
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await page.goto('/#/leaderboard');
  await expect(page.getByText('Sign in to see your batch')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible();
});

for (const width of [375, 1280]) for (const theme of ['light', 'night']) {
  test(`profile, leaderboard, classmate fit at ${width}px (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    if (theme === 'night') await page.addInitScript(() => localStorage.setItem('dsa-notebook:theme:v1', 'night'));
    await open(page, '/profile');
    await expect(page.locator('.acct-code .name')).toHaveText('"Anahadh Birdh"');
    await expect(page.getByRole('heading', { name: /of \d+ slots filled/ })).toBeVisible();
    await expect(page.locator('.acct-station')).toHaveCount(25);
    await noSideways(page);
    await noSeriousA11y(page);
    await page.goto('/#/leaderboard');
    await expect(page.locator('.acct-node')).toHaveCount(15);
    await noSideways(page);
    await noSeriousA11y(page);
    await page.goto('/#/u/' + MEERA);
    await expect(page.locator('.acct-diff')).toBeVisible();
    await noSideways(page);
    await noSeriousA11y(page);
  });
}
const noSideways = noSidewaysScroll;

test('leaderboard: you are highlighted, search, periods, open a classmate', async ({ page }) => {
  await open(page, '/leaderboard');
  await expect(page.locator('.acct-you-rank')).toHaveText(/^#\d+$/);
  await expect(page.locator('tr.is-you')).toContainText('Anahadh Birdh (you)');
  await page.getByRole('searchbox', { name: 'Find a classmate by name' }).fill('xyz');
  await expect(page.getByText('find("xyz") → -1')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a classmate by name' }).fill('riya');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: '.thisWeek()' }).click();
  await expect(page).toHaveURL(/period=week/);
  await page.getByRole('button', { name: '.allTime()' }).click();
  const root = page.locator('a.acct-node.is-root');
  const href = await root.getAttribute('href');
  const full = (await root.locator('.acct-node__name .sr-only').textContent())?.trim();
  await root.click();
  await expect(page).toHaveURL(new RegExp(href!.replace('#', '')));
  await expect(page.locator('.acct-code .name')).toHaveText(`"${full}"`);
});

test('a classmate who is not shared shows the private page', async ({ page }) => {
  await open(page, '/u/not-a-member');
  await expect(page.getByRole('heading', { name: 'This profile is private' })).toBeVisible();
});

test('not in a batch: profile offers the invite code, leaderboard explains', async ({ page }) => {
  await open(page, '/profile', { inBatch: false });
  await expect(page.getByRole('heading', { name: 'Join your batch' })).toBeVisible();
  await page.goto('/#/leaderboard');
  await expect(page.getByText('Join your batch first')).toBeVisible();
});

test('not sharing: the heap shows -1 and how to join', async ({ page }) => {
  await open(page, '/leaderboard', { sharing: false });
  await expect(page.locator('.acct-you-rank')).toHaveText('-1');
});

test('older backend (no migration 008): solved counts, no crash', async ({ page }) => {
  await open(page, '/leaderboard', { newRpc: false });
  await expect(page.getByText(/migration 008/)).toBeVisible();
  await expect(page.locator('.acct-node').first()).toContainText('solved');
});

test('public switch hides you, edit() opens the editor', async ({ page }) => {
  await open(page, '/profile');
  const sw = page.getByRole('switch', { name: /Public profile/ });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'edit()' }).click();
  await expect(page.getByRole('button', { name: 'save() && sync()' })).toBeVisible();
});

test('the account menu shows rank, points and links', async ({ page }) => {
  await open(page, '/');
  await page.getByLabel(/Account menu for/).click();
  await expect(page.locator('.acct-menu__panel')).toContainText('pts');
  await page.getByRole('link', { name: '→ heap' }).click();
  await expect(page).toHaveURL(/leaderboard/);
});
