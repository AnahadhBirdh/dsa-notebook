// npm run check:try-fit (tests/try-fit): every "Change the numbers" control at its extremes, laptop + phone.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5198;
export default defineConfig({
  testDir: 'tests/try-fit',
  testMatch: '*.spec.ts',
  outputDir: 'tests/try-fit/.out/pw',
  timeout: 90_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `npx vite build --outDir dist-try-fit --logLevel warn && npx vite preview --outDir dist-try-fit --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
