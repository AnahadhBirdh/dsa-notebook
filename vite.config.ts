import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devPracticeApi } from './scripts/dev-practice-api.ts';

export default defineConfig({
  plugins: [react(), devPracticeApi()],
});
