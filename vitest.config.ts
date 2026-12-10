// Unit tests (npm test). The browser checks in tests/e2e run with Playwright (npm run test:e2e).
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(viteConfig, defineConfig({ test: { exclude: [...configDefaults.exclude, 'tests/e2e/**', 'tests/layout/**', 'tests/overflow/**', 'tests/v24/**', 'tests/v25/**', 'tests/account/**', 'tests/try-fit/*.spec.ts', '.shots/**'] } }));
