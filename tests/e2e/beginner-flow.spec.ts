import { expect, test, type Page, type TestInfo } from '@playwright/test';

test.setTimeout(25_000);
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost(?::|\/)|127\.0\.0\.1(?::|\/))/, (route) => route.abort());
});

const lessonUrl = (id: string, step: number) => `/#/lesson/class-${id}/${step}`;
const guide = (page: Page) => page.getByRole('dialog', { name: 'Start here' });
const trial = (page: Page) => page.getByRole('region', { name: 'Try an input' });

async function snapshot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

async function enterN(page: Page, n: number) {
  const input = trial(page).getByRole('spinbutton', { name: 'N', exact: true });
  await input.fill(String(n));
  await input.press('Enter');
}

async function openNotebook(page: Page) {
  const tab = page.getByRole('button', { name: /NOTEBOOK · NOTES · WHY · TIPS/i });
  if (await tab.getAttribute('aria-controls') === 'notebook' && !await page.locator('#notebook').isVisible()) await tab.click();
}

test('beginner path from first visit to Class 8 practice', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(guide(page)).toBeVisible();
  await snapshot(page, testInfo, '01-guide-lessons');
  for (const [name, text] of [
    ['02-guide-play', 'Play the animation'],
    ['03-guide-input', 'Change N'],
    ['04-guide-practice', 'Problems from your batch sheet'],
    ['05-guide-ask', 'Stuck?'],
  ] as const) {
    await guide(page).getByRole('button', { name: 'Next tip' }).click();
    await expect(guide(page)).toContainText(text);
    await expect(page.locator('.guide-target')).toBeVisible();
    await snapshot(page, testInfo, name);
  }
  await guide(page).getByRole('button', { name: 'Done' }).click();
  await expect(guide(page)).toHaveCount(0);
  await expect(page.locator('.lesson-goal')).toBeVisible();
  await expect(trial(page)).toContainText('not used by this code');
  await enterN(page, 9);
  await expect(trial(page).getByRole('row', { name: '9 16 iterations' })).toBeVisible();
  await expect(trial(page)).toContainText('constant time, O(1)');
  await snapshot(page, testInfo, '06-class-4-fixed-bounds');
  const help = page.getByRole('button', { name: 'What is Variables?' });
  await help.focus();
  await help.press('Enter');
  await expect(page.locator('.feature-help__panel:popover-open')).toContainText('current values');
  await page.keyboard.press('Escape');
  await expect(page.locator('.feature-help__panel:popover-open')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: /^Next/ }).click();
  await expect(page).toHaveURL(/class-04\/3$/);
  await expect(trial(page).getByRole('row', { name: '3 40 iterations' })).toBeVisible();
  await enterN(page, 5);
  for (const [n, total] of [[3, 40], [5, 60]]) {
    await expect(trial(page).getByRole('row', { name: `${n} ${total} iterations` })).toBeVisible();
  }
  await snapshot(page, testInfo, '07-class-4-growing-bounds');

  await page.goto(lessonUrl('08', 15));
  await page.getByText('Variables ⓘ', { exact: true }).click();
  await page.getByRole('button', { name: '? Question', exact: true }).click();
  await page.getByRole('button', { name: 'Watch it run', exact: true }).click();

  await enterN(page, 777);
  await expect(page.getByRole('row', { name: /Your N = 777 21 3/ })).toBeVisible();
  await expect(trial(page)).toContainText('2 rounds');
  await snapshot(page, testInfo, '08-class-8-your-input');
  await page.getByRole('button', { name: /Finish Class 8/ }).click();
  await expect(page.getByRole('dialog', { name: 'What next?' })).toBeVisible();
  await snapshot(page, testInfo, '09-finish-class-8');
  await page.getByRole('link', { name: /Practice problems for Class 8/ }).click();
  await expect(page).toHaveURL(/practice\/problems\?class=8$/);
  await expect(page.locator('.ps-classes')).toContainText(/Class 8/);
  await snapshot(page, testInfo, '10-class-8-practice');

  await page.getByRole('link', { name: 'Lessons', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Continue where you left off' })).toContainText('Step 15');
  await expect(guide(page)).toHaveCount(0);
});

test('N experiments use simulator counts and explanations have no source badges', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('dsa-onboarding-done', '1'));
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [id, step] of [['08', 15], ['04', 2]] as const) {
    await page.goto(lessonUrl(id, step));
    await expect(page.locator('.v25-dots__label')).toContainText(`Step ${step} /`);
    await openNotebook(page);
    await expect(page.getByRole('heading', { name: 'Explanation', exact: true })).toBeVisible();
    await expect(page.locator('body').getByText(/^(EXTRA|.*not from (the |class )?notes)\s*$/i)).toHaveCount(0);
    await snapshot(page, testInfo, `after-${id}-${step}`);
  }
  await page.goto(lessonUrl('04', 4));
  await enterN(page, 5);
  await expect(trial(page).getByRole('row', { name: '5 30 iterations' })).toBeVisible();

  await page.goto(lessonUrl('08', 8));
  await expect(trial(page).getByRole('button', { name: 'Run', exact: true })).toBeVisible();
  await enterN(page, 1_000_000_000);
  await expect(trial(page)).toContainText('10 digits · 10 iterations');

  await page.goto(lessonUrl('06', 15));
  await enterN(page, 100);
  await expect(trial(page).getByRole('row', { name: '100 456 B' })).toBeVisible();
});

test('beginner screens at 375px in Night theme', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('dsa-onboarding-done', '1'));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Night theme' }).click();
  for (const [name, url] of Object.entries({
    lessons: '/#/', fixed: lessonUrl('04', 2), digits: lessonUrl('08', 15),
    playground: '/#/playground', theory: '/#/concepts', notes: '/#/my',
    practice: '/#/practice', sheet: '/#/practice/problems?class=8',
  })) {
    await page.goto(url);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Night theme' })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(376);
    if (name === 'fixed' || name === 'digits') {
      const goal = await page.locator('.lesson-goal').boundingBox();
      const play = await page.locator('.anim-play').first().boundingBox();
      expect(goal && play && goal.y + goal.height <= play.y).toBeTruthy();
    }
    await snapshot(page, testInfo, `night-375-${name}`);
  }
});
