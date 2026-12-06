// The lessons, read from the files (one test per lesson), and the step helpers both checks share.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

export interface Step {
  id: string;
  code?: unknown;
  diagram: { type: string };
}
export interface Lesson {
  id: string;
  classNumber: number;
  sections: { steps: Step[] }[];
}

export const lessons: Lesson[] = readdirSync(join(process.cwd(), 'src', 'lessons'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', f), 'utf8')) as Lesson);

export const RESULTS = join(process.cwd(), 'tests', 'v25', '.results');

/** Opens a step and waits until its scene is drawn (a code run can take a moment). */
export async function openStep(page: Page, lessonId: string, n: number): Promise<void> {
  await page.goto(`/#/lesson/${lessonId}/${n}`);
  await page.locator('#step-title').waitFor();
  await page.waitForFunction(() => !(document.querySelector('.v24-loading, .narration')?.textContent ?? '').includes('Running the code'), null, { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(250);
}
