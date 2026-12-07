/// <reference lib="dom" />
// check:one-screen, the other pages (docs/PAGES_V2_5.md section 6): the playground, practice (a
// code question, a choice question), every theory page and My Notes at 1440 × 900 and 1280 × 720:
// no page scroll.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { RESULTS } from './lessons';
import { openPage, PAGES } from './pages';

const SIZES = [
  { w: 1440, h: 900 },
  { w: 1280, h: 720 },
];

test('one screen: pages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rows: { page: string; size: string; scroll: number }[] = [];
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.w, height: size.h });
    for (const c of PAGES) {
      await openPage(page, c);
      const scroll = await page.evaluate(() => (document.scrollingElement ? document.scrollingElement.scrollHeight - innerHeight : 0));
      rows.push({ page: c.name, size: `${size.w}×${size.h}`, scroll });
    }
  }
  mkdirSync(RESULTS, { recursive: true });
  writeFileSync(join(RESULTS, 'pages-one-screen.json'), JSON.stringify(rows));
});
