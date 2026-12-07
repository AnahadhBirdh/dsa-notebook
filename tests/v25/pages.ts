// The v2.5 pages besides lessons (docs/PAGES_V2_5.md section 6), shared by check:one-screen and
// check:overflow: the playground (empty and after Run), practice (a code question and a choice
// question), every theory page and My Notes.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

export interface PageCase {
  name: string;
  path: string;
  /** what to do after the page is open (for example press Run) */
  then?: (page: Page) => Promise<void>;
}

const concepts = readdirSync(join(process.cwd(), 'src', 'concepts'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((f) => f.replace(/\.md$/, ''));

export const PAGES: PageCase[] = [
  { name: 'playground', path: '/playground' },
  {
    name: 'playground after Run',
    path: '/playground',
    then: async (page) => {
      await page.getByRole('button', { name: /Run/ }).last().click();
      await page.waitForTimeout(1500);
    },
  },
  { name: 'practice code question', path: '/practice/c00-q8' },
  { name: 'practice choice question', path: '/practice/c00-q1' },
  ...concepts.map((id) => ({ name: `theory ${id}`, path: `/concept/${id}` })),
  { name: 'my notes', path: '/my' },
];

export async function openPage(page: Page, c: PageCase): Promise<void> {
  await page.goto(`/#${c.path}`);
  await page.locator('main h1, main .th2-h1, main [class*="2-"]').first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.fonts.ready);
  if (c.then) await c.then(page);
}
