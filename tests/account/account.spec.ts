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
  // wait until the heap shows all time again before reading its root (it re-ranks after the click)
  await expect(page.getByRole('button', { name: '.allTime()' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page).not.toHaveURL(/period=week/);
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

test('profile photo: pick, drag, zoom, save; remove; classmates\' photos on the heap', async ({ page }) => {
  await open(page, '/profile');
  await expect(page.locator('.acct-code .name')).toHaveText('"Anahadh Birdh"');
  const uploads: { type: string; bytes: number }[] = [];
  page.on('request', (r) => {
    // the picture goes up as one form part: read its own type from the body
    if (r.method() === 'POST' && r.url().includes('/storage/v1/object/avatars/')) {
      const body = r.postDataBuffer() ?? Buffer.alloc(0);
      uploads.push({ type: /Content-Type: (image\/\w+)/i.exec(body.toString('latin1'))?.[1] ?? r.headers()['content-type'] ?? '', bytes: body.length });
    }
  });
  await page.getByRole('button', { name: '+ photo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your profile photo' });
  await expect(dialog).toBeVisible();
  // a wide 600 × 300 picture (left red, right blue), made in the page
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 300;
    const g = c.getContext('2d')!;
    g.fillStyle = '#d33'; g.fillRect(0, 0, 300, 300);
    g.fillStyle = '#33d'; g.fillRect(300, 0, 300, 300);
    return c.toDataURL('image/png');
  });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1]!, 'base64') });
  const frame = dialog.getByRole('img', { name: /Your photo in the frame/ });
  await expect(frame.locator('img')).toBeVisible();
  // zoom with the slider, then drag right: the photo moves with the pointer
  await dialog.locator('input[type=range]').fill('2');
  const before = await frame.locator('img').boundingBox();
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + 120, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 170, box.y + 120, { steps: 5 });
  await page.mouse.up();
  const after = await frame.locator('img').boundingBox();
  expect(Math.round(after!.x - before!.x)).toBe(50);
  // keyboard too
  await frame.focus();
  await page.keyboard.press('ArrowLeft');
  await noSeriousA11y(page);
  await dialog.getByRole('button', { name: 'save()' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Photo saved.')).toBeVisible();
  await expect(page.locator('.acct-id .acct-avatar img')).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(uploads[0]!.type).toMatch(/^image\/(webp|jpeg)$/);
  expect(uploads[0]!.bytes).toBeLessThan(300_000);
  // the header menu shows it too
  await expect(page.locator('.acct-menu > summary img')).toBeVisible();
  // remove: the initials come back
  await page.getByRole('button', { name: 'photo()' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'remove photo' }).click();
  await expect(page.getByText('Photo removed')).toBeVisible();
  await expect(page.locator('.acct-id .acct-avatar img')).toHaveCount(0);
  await expect(page.locator('.acct-id .acct-avatar')).toHaveText('AB');
  // classmates who have a photo show it on the heap and in the table
  await page.goto('/#/leaderboard');
  await expect(page.locator('.acct-node__photo').first()).toBeVisible();
  expect(await page.locator('table .acct-avatar img').count()).toBeGreaterThan(0);
  await noSeriousA11y(page);
});

test('profile photo: a file that is not a picture is refused', async ({ page }) => {
  await open(page, '/profile');
  await page.getByRole('button', { name: '+ photo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your profile photo' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(dialog.getByRole('alert')).toContainText('not a picture');
  await dialog.getByRole('button', { name: 'cancel' }).click();
  await expect(dialog).toBeHidden();
});

test('playground: "Looks wrong?" sends the code only after the student agrees', async ({ page }) => {
  await open(page, '/playground');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText('#include <stdio.h>\nint main(void) {\n  int s = 0;\n  for (int i = 0; i < 3; i++) s += i;\n  printf("%d\\n", s);\n  return 0;\n}\n');
  await page.getByRole('radio', { name: 'C', exact: true }).click();
  await page.getByRole('button', { name: /Run/ }).click();
  await expect(page.locator('.pg2-out__ok')).toBeVisible();
  await page.getByRole('button', { name: 'Looks wrong?' }).click();
  const dialog = page.getByRole('dialog', { name: 'Does something look wrong?' });
  await expect(dialog).toBeVisible();
  const sendBtn = dialog.getByRole('button', { name: 'Send report' });
  await expect(sendBtn).toBeDisabled();
  await dialog.getByLabel('The complexity is wrong').check();
  await dialog.getByLabel(/What did you expect/).fill('should be O(N)');
  await dialog.getByLabel(/Send my code/).check();
  const sent = page.waitForRequest((r) => r.url().includes('/rest/v1/playground_reports') && r.method() === 'POST');
  await sendBtn.click();
  const body = (await sent).postDataJSON();
  expect(body).toMatchObject({ kind: 'complexity', note: 'should be O(N)', lang: 'c', entry: 'main' });
  expect(body.code).toContain('s += i');
  await expect(dialog.getByRole('status')).toContainText('Thank you');
  const result = await new AxeBuilder({ page }).include('.pg-report').analyze();
  expect(result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
});

test('playground: signed out, "Looks wrong?" copies the report instead', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/playground', { signedIn: false });
  await page.getByRole('button', { name: /Run/ }).click();
  await page.getByRole('button', { name: 'Looks wrong?' }).click();
  const dialog = page.getByRole('dialog', { name: 'Does something look wrong?' });
  await expect(dialog.getByRole('button', { name: 'Send report' })).toHaveCount(0);
  await dialog.getByLabel(/Send my code/).check();
  await dialog.getByRole('button', { name: 'Copy report' }).click();
  await expect(dialog.getByRole('status')).toContainText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('DSA Notebook Playground: looks wrong');
});
