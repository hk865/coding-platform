import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/**
 * The workbench front end's build (frontend-2026-11 foundation §5.4). The root is `src/web`; the output is the
 * Host's static directory, beside the frozen boards that `scripts/build-ui.mjs` writes afterwards. The manifest
 * is the Host's closed set of servable assets (`src/app/server.ts`).
 */

/** No `node:` built-in may enter the browser bundle (a contracts file reaching `fingerprint.ts` would bring
 * `node:crypto`). Vite would only warn and the page would fail at run time, so the build fails here. */
function noNodeBuiltins(): Plugin {
  return {
    name: 'no-node-builtins',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.startsWith('node:')) throw new Error(`browser bundle imports ${source} (from ${importer ?? '?'})`);
      return null;
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('./src/web', import.meta.url)),
  base: '/workbench/',
  plugins: [noNodeBuiltins(), react()],
  build: {
    outDir: fileURLToPath(new URL('./dist/app/public/workbench', import.meta.url)),
    // Emptied on every build; `scripts/build-ui.mjs` writes the old boards in afterwards.
    emptyOutDir: true,
    manifest: true,
    sourcemap: true,
    assetsDir: 'assets',
    target: 'es2022',
  },
});
