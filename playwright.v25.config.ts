// npm run check:one-screen and npm run check:scene-fit (docs/UI_V2_5.md section 6). Every step of
// every lesson: the page never scrolls on a laptop, the scene is big enough, Code / Variables /
// Back / Next are on screen; on every beat nothing is drawn outside the scene area or over the KEY
// strip. Writes docs/v25-checks.md. Builds the site and serves it by itself.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5195;

export default defineConfig({
  testDir: 'tests/v25',
  outputDir: 'tests/v25/.out',
  timeout: 30 * 60 * 1000,
  globalTeardown: './tests/v25/summary.ts',
  fullyParallel: true,
  reporter: [['dot']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `npx vite build --outDir dist-v25-check --logLevel warn && npx vite preview --outDir dist-v25-check --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
