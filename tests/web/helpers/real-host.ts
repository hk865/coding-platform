/**
 * A real Host for the new pages (foundation §7.2, §7.4): the existing E3N world fixture (a real S6A Host, the
 * model answered by script), optionally serving the real build (`npm run build` first) instead of the test
 * page. Node's `fetch` sends no `Origin`, so the Host's same-origin check lets a jsdom test through.
 */
import { cp, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRuntime, type ApiRuntime } from '../../../src/web/api/runtime.js';
import { openW1, type E3NWorld } from '../../ui/helpers/E3N-world.js';

export const BUILT_WORKBENCH = fileURLToPath(new URL('../../../dist/app/public/workbench', import.meta.url));

export type RealHost = { opened: E3NWorld; base: string; token: string; runtime(): ApiRuntime; close(): Promise<void> };

export async function openRealHost(options: { built?: boolean } = {}): Promise<RealHost> {
  if (options.built === true) await stat(join(BUILT_WORKBENCH, '.vite', 'manifest.json'));
  const opened = await openW1();
  try {
    if (options.built === true) {
      /* the Host reads the asset manifest on its first asset request, so copying before any request is enough */
      for (const entry of await readdir(BUILT_WORKBENCH)) {
        await cp(join(BUILT_WORKBENCH, entry), join(opened.world.ag2b.publicDir, entry), { recursive: true });
      }
    }
  } catch (error) {
    await opened.world.close();
    throw error;
  }
  const { token } = opened.world;
  const base = new URL(opened.world.base).origin;
  return {
    opened, base, token,
    runtime: () => createApiRuntime({ token, base }),
    close: () => opened.world.close(),
  };
}
