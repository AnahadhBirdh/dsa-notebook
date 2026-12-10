// npm run check:overflow (docs/UI_V2_4.md section 1, rule 5): no text leaves its box on any lesson
// step, practice question or the home page, at 1440 × 900, 1280 × 720 and 375 × 812, before and
// after an answer is picked. Builds the site and serves it by itself.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5197;

export default defineConfig({
  testDir: 'tests/overflow',
  outputDir: 'tests/overflow/.out',
  timeout: 30 * 60 * 1000,
  globalTeardown: './tests/overflow/summary.ts',
  fullyParallel: true,
  reporter: [['dot']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `npx vite build --outDir dist-overflow --logLevel warn && npx vite preview --outDir dist-overflow --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
