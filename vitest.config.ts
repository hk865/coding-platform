import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Real SQLite, sandboxed checks and Host round trips run serially (maxWorkers=1);
// the 5 s default is too tight on CI runners and WSL (see cc-baseline-2026-10-02).
const shared = { clearMocks: true, restoreMocks: true, testTimeout: 30_000 };

// Three projects (foundation §5.6): a `.test.tsx` under tests/web runs in jsdom, every `.test.ts` stays in node, and a
// page on an in-process Host (`*-host.test.tsx`) runs in jsdom with Node's module transform (tests/web/host-environment.ts).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          ...shared, name: 'node', environment: 'node', include: ['tests/**/*.test.ts'],
          exclude: ['**/node_modules/**', '**/.git/**', 'tests/**/*.scale.test.ts', 'tests/e2e/**'],
        },
      },
      {
        plugins: [react()],
        test: {
          ...shared, name: 'web', environment: 'jsdom', include: ['tests/web/**/*.test.tsx'],
          exclude: ['**/node_modules/**', '**/.git/**', 'tests/web/**/*-host.test.tsx'],
          setupFiles: ['tests/web/setup.ts'],
          // The board scenes read their JSON beside them with `new URL(…, import.meta.url)`; a browser transform
          // would rewrite that into an asset URL, so Node loads them as they are.
          server: { deps: { external: [/\/tests\/web\/scenes\//] } },
        },
      },
      {
        plugins: [react()],
        test: {
          ...shared, name: 'web-host', environment: './tests/web/host-environment.ts', include: ['tests/web/**/*-host.test.tsx'],
          setupFiles: ['tests/web/setup.ts'],
        },
      },
    ],
  },
});
