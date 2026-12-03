// End-to-end checks in a real browser (npm run test:e2e). Starts the dev server by itself.
// Uses the installed Google Chrome (PW_CHANNEL=chromium to use Playwright's own browser in CI).
import { defineConfig } from '@playwright/test';

const PORT = 5199;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'tests/e2e/.results',
  timeout: 5 * 60 * 1000,
  globalTeardown: './tests/e2e/summary.ts',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL ?? 'chrome',
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
