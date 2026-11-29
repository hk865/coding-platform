/**
 * The minimal static page a Host test serves.
 *
 * The Host's static shell (`src/app/server.ts`) substitutes the per-instance
 * token for `PLATFORM_TOKEN_PLACEHOLDER` in whatever `index.html` the public
 * directory holds. The removed browser workbench used to publish that page;
 * tests write their own so they can read the token back without a UI build.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PLATFORM_TOKEN_PLACEHOLDER } from '../../src/app/core-http-types.js';
import { PLATFORM_TOKEN_META_NAME } from '../../src/contracts/host-http.js';

/** The meta name the page carries the substituted token under. */
export { PLATFORM_TOKEN_META_NAME };

/** The script and style sheet `writeHostPage(dir, true)` lists in its Vite manifest. */
export const HOST_PAGE_ASSETS = { script: 'assets/index-test.js', style: 'assets/index-test.css' } as const;

/** Write the page, and optionally a Vite manifest with the two assets it lists (the Host serves only those). */
export async function writeHostPage(publicDir: string, assets = false): Promise<void> {
  await writeFile(join(publicDir, 'index.html'),
    `<!doctype html><meta name="${PLATFORM_TOKEN_META_NAME}" content="${PLATFORM_TOKEN_PLACEHOLDER}">`);
  if (assets) {
    await mkdir(join(publicDir, '.vite'), { recursive: true });
    await mkdir(join(publicDir, 'assets'), { recursive: true });
    await writeFile(join(publicDir, '.vite', 'manifest.json'), JSON.stringify({
      'index.html': { file: HOST_PAGE_ASSETS.script, css: [HOST_PAGE_ASSETS.style], isEntry: true },
    }));
    await writeFile(join(publicDir, HOST_PAGE_ASSETS.script), 'export {};\n');
    await writeFile(join(publicDir, HOST_PAGE_ASSETS.style), 'body { margin: 0; }\n');
  }
}
