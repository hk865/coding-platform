import { defineConfig } from 'vitest/config';

// Real Host + real browser smoke (foundation §7.4, ruling 20): run after `npm run build`; one worker, because each
// file starts a Host world and a Chromium.
export default defineConfig({
  test: {
    name: 'e2e', environment: 'node', include: ['tests/e2e/**/*.test.ts'],
    maxWorkers: 1, testTimeout: 120_000, hookTimeout: 120_000,
  },
});
