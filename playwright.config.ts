// End-to-end checks in a real browser (npm run test:e2e). Builds the site and serves it by itself.
// Uses the installed Google Chrome (PW_CHANNEL=chromium to use Playwright's own browser in CI).
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5199;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'tests/e2e/.results',
  timeout: 5 * 60 * 1000,
  globalTeardown: './tests/e2e/summary.ts',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT),
    channel: process.env.PW_CHANNEL ?? 'chrome',
  },
  // A production build (like the live site). The dev server reloads pages when it meets a new
  // dependency (e.g. the code editor), which would break tests half-way.
  webServer: {
    command: `npx vite build --logLevel warn && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
