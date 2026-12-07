/// <reference lib="dom" />
// npm run check:overflow (docs/UI_V2_4.md section 1): on every lesson step, every practice question
// and the home page, at 1440 × 900, 1280 × 720 and 375 × 812, before and after an answer is picked:
//   (o) no element is wider inside than its box (scrollWidth > clientWidth + 1), except code blocks
//       and rows that scroll sideways on purpose (overflow-x auto/scroll inside pre/code, or
//       marked data-scroll-x)
//   (s) no text box overlaps a sibling box
//   (f) no flex or grid container has bare text or <sup>/<sub> as a direct child
// Every failure: page, size, state, rule, element and size.
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { overflowProblems as check } from './checkPage';
import { openPage, PAGES } from '../v25/pages';

interface Lesson {
  id: string;
  sections: { steps: { id: string }[] }[];
}
const lessons = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson)
  .filter((l) => !process.env.OVERFLOW_LESSONS || process.env.OVERFLOW_LESSONS.split(',').includes(l.id));
const practice = readdirSync(join(process.cwd(), 'src', 'practice'))
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => (JSON.parse(readFileSync(join(process.cwd(), 'src', 'practice', f), 'utf8')) as { questions: { id: string; kind: string }[] }).questions);
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 375, height: 812 },
];
const RESULTS = join(process.cwd(), 'tests', 'overflow', '.results');

async function settle(page: Page) {
  await page.waitForTimeout(250);
  await page.evaluate(() => document.fonts.ready);
}

function save(key: string, pages: number, failures: string[]) {
  mkdirSync(RESULTS, { recursive: true });
  appendFileSync(join(RESULTS, `${key}.json`), JSON.stringify({ pages, failures }));
}

for (const lesson of lessons)
  for (const size of SIZES)
    test(`lesson ${lesson.id} @${size.width}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const failures: string[] = [];
      let pages = 0;
      const steps = lesson.sections.flatMap((s) => s.steps);
      {
        await page.setViewportSize(size);
        for (const [k, step] of steps.entries()) {
          await page.goto(`/#/lesson/${lesson.id}/${k + 1}`);
          await page.locator('#step-title').waitFor();
          await settle(page);
          const where = `${lesson.id}/${step.id} @${size.width}`;
          for (const f of await check(page)) failures.push(`${where} before: ${f}`);
          pages++;
          // UI v2.5: the question pop-up (pick, then close: the step as a reader then sees it)
          const option = page.locator('.qpop__option').first();
          if (await option.count()) {
            await option.click();
            await settle(page);
            for (const f of await check(page)) failures.push(`${where} answer: ${f}`);
            pages++;
            await page.locator('.qpop').getByRole('button', { name: 'Close', exact: true }).click();
            await settle(page);
            for (const f of await check(page)) failures.push(`${where} after: ${f}`);
            pages++;
          }
        }
      }
      save(`lesson-${lesson.id}-${size.width}`, pages, failures);
    });

test('practice questions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  let pages = 0;
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const q of practice) {
      await page.goto(`/#/practice/${q.id}`);
      await page.waitForTimeout(150);
      await settle(page);
      const where = `practice/${q.id} @${size.width}`;
      for (const f of await check(page)) failures.push(`${where} before: ${f}`);
      pages++;
      const option = page.locator('.pr-option').first();
      if (await option.count()) {
        await option.click();
        await settle(page);
        for (const f of await check(page)) failures.push(`${where} after: ${f}`);
        pages++;
      }
    }
  }
  save('practice', pages, failures);
});

test('home page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  let pages = 0;
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await page.goto('/#/');
    await settle(page);
    for (const tab of ['1-second tray', 'Loop', 'Halving', 'Nested loops', 'Call stack'])
      for (const view of ['Notes', 'Code', 'Plain']) {
        await page.getByRole('button', { name: view, exact: true }).click();
        await page.getByRole('tab', { name: new RegExp(tab) }).click();
        await settle(page);
        for (const f of await check(page)) failures.push(`home ${tab}/${view} @${size.width}: ${f}`);
        pages++;
      }
  }
  save('home', pages, failures);
});

// docs/PAGES_V2_5.md section 6: the playground, practice, theory and My Notes pages
test('v2.5 pages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const failures: string[] = [];
  let pages = 0;
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const c of PAGES) {
      await openPage(page, c);
      await settle(page);
      for (const f of await check(page)) failures.push(`${c.name} @${size.width}: ${f}`);
      pages++;
    }
  }
  save('pages', pages, failures);
});
