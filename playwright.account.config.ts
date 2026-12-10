// npm run check:account: the account pages (Profile, Leaderboard, Classmate, menu, states) against a
// fake Supabase (tests/account/mock.mjs): no real project, no network. Builds the site by itself.
import { defineConfig } from '@playwright/test';
import { guideOff } from './tests/guideOff';

const PORT = 5197;

export default defineConfig({
  testDir: 'tests/account',
  outputDir: 'tests/account/.out',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, storageState: guideOff(PORT), channel: process.env.PW_CHANNEL ?? 'chrome' },
  webServer: {
    command: `VITE_SUPABASE_URL=http://mock.supabase.test VITE_SUPABASE_PUBLISHABLE_KEY=mock npx vite build --outDir dist-account-check --logLevel warn && npx vite preview --outDir dist-account-check --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
