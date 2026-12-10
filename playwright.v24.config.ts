// npm run check:v24 (docs/UI_V2_4_ALL.md section 4): every step of every lesson at 1440 × 900 uses
// the v2.4 layout with a big enough, full enough scene, no overflow and no empty panel box. Writes
// docs/v24-coverage.md. Builds the site and serves it by itself.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5196;

export default defineConfig({
  testDir: 'tests/v24',
  outputDir: 'tests/v24/.out',
  timeout: 30 * 60 * 1000,
  globalTeardown: './tests/v24/summary.ts',
  fullyParallel: true,
  reporter: [['dot']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `npx vite build --outDir dist-v24 --logLevel warn && npx vite preview --outDir dist-v24 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
