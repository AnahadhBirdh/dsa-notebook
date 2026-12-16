/// <reference lib="dom" />
// Ask Notebook AI (docs/PAGES_V2_5.md sections 5 and 6), with /api/ask mocked:
//   - "/" opens the one panel on every page, and the About chip says what that page is about
//   - Hint only: a reply with a code block longer than 2 lines is replaced by the refusal
//   - Save to My Notes makes a note linked to the step
//   - axe: no serious problems with the panel open

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES: { path: string; chip: RegExp }[] = [
  { path: '/', chip: /the course/ },
  { path: '/lesson/class-04/11', chip: /Class 4 · step 11/ },
  { path: '/practice/c00-q1', chip: /Practice · Is 1 a prime number\?/ },
  { path: '/playground', chip: /Your code/ },
  { path: '/concept/iteration', chip: /Theory · / },
  { path: '/my', chip: /the course/ },
];

/** Mocks POST /api/ask with this answer; returns the request bodies it got. */
async function mockAsk(page: Page, answer: string): Promise<Record<string, unknown>[]> {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/ask', async (route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer, links: [] }) });
  });
  return bodies;
}

/** Opens a page with the first-use card already accepted. */
async function open(page: Page, path: string) {
  await page.addInitScript(() => localStorage.setItem('dsa-notebook:assistant-privacy', '1'));
  await page.goto(`/#${path}`);
  await page.locator('main').first().waitFor();
  await page.waitForTimeout(300);
  const pop = page.locator('.qpop__close');
  if (await pop.count()) await pop.first().click();
}

async function openPanel(page: Page) {
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('/');
  await expect(page.locator('.ask-panel')).toBeVisible();
}

test.use({ viewport: { width: 1440, height: 900 } });

for (const p of PAGES)
  test(`"/" opens the panel on ${p.path}, About chip and axe`, async ({ page }) => {
    await open(page, p.path);
    await expect(page.locator('.app-header .ask-fab')).toBeVisible();
    await openPanel(page);
    await expect(page.locator('.ask2-about__chip')).toContainText(p.chip);
    await expect(page.locator('.ask2-name')).toHaveText('Ask Notebook AI');
    await expect(page.locator('.ask2-tagline')).toContainText('not your mentor');
    const result = await new AxeBuilder({ page }).analyze();
    const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(bad, bad.join('\n')).toEqual([]);
    // Escape closes it
    await page.keyboard.press('Escape');
    await expect(page.locator('.ask-panel')).toHaveCount(0);
  });

test('Hint only: a reply with a long code block is replaced by the refusal', async ({ page }) => {
  const bodies = await mockAsk(page, 'Here you go:\n```cpp\nint s = 0;\nfor (int i = 1; i <= N; i++)\n  s += i;\nreturn s;\n```');
  await open(page, '/lesson/class-04/11');
  await openPanel(page);
  await page.getByRole('radio', { name: 'Hint only' }).click();
  await page.locator('.ask2-box__text').fill('How do I write it?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const card = page.locator('.ask2-answer__card').last();
  await expect(card).toContainText('I can only give hints in this mode');
  await expect(card).not.toContainText('s += i');
  expect(bodies[0]?.style).toBe('hint');
});

test('Hint only: a short hint (code of 2 lines or less) is kept', async ({ page }) => {
  await mockAsk(page, 'Think about where i starts:\n```cpp\nfor (int i = N/2; ...)\n```');
  await open(page, '/lesson/class-04/11');
  await openPanel(page);
  await page.getByRole('radio', { name: 'Hint only' }).click();
  await page.locator('.ask2-box__text').fill('A hint please');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.locator('.ask2-answer__card').last()).toContainText('Think about where i starts');
});

test('Explain: the question is sent with ids only, and Save to My Notes makes a linked note', async ({ page }) => {
  const bodies = await mockAsk(page, 'The outer loop runs N/2 times.');
  await open(page, '/lesson/class-04/11');
  await openPanel(page);
  await page.locator('.ask2-box__text').fill('Why N/2?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.locator('.ask2-answer__card').last()).toContainText('The outer loop runs N/2 times.');
  expect(bodies[0]).toMatchObject({ lessonId: 'class-04', stepNumber: 11, question: 'Why N/2?' });
  expect(JSON.stringify(bodies[0])).not.toContain('notes:v');
  await page.getByRole('button', { name: 'Save to My Notes' }).click();
  await expect(page.getByRole('button', { name: /Saved to My Notes/ })).toBeVisible();
  await page.goto('/#/my');
  const card = page.locator('.nt2-card').first();
  await expect(card).toContainText(/Class 4/i);
  await card.click();
  // linked to the step it came from, with the answer in it
  await expect(page.locator('.nt2-editor')).toContainText(/Class 4/i);
  await expect(page.locator('.nt2-editor')).toContainText('The outer loop runs N/2 times.');
});
