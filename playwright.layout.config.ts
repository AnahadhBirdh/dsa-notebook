// npm run check:layout (docs/UI_V2_1.md section 3): the five layout rules on every frame of every
// scene and animated diagram, at 1440, 1024 and 375 px. Builds the site and serves it by itself.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5198;

export default defineConfig({
  testDir: 'tests/layout',
  outputDir: 'tests/layout/.out',
  timeout: 30 * 60 * 1000,
  globalTeardown: './tests/layout/summary.ts',
  fullyParallel: true,
  reporter: [['dot']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `npx vite build --outDir dist-layout --logLevel warn && npx vite preview --outDir dist-layout --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
