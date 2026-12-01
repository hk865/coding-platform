/**
 * A real Host for the new pages (foundation §7.2, §7.4): the existing E3N world fixture (a real S6A Host, the
 * model answered by script), optionally serving the real build (`npm run build` first) instead of the test
 * page. Node's `fetch` sends no `Origin`, so the Host's same-origin check lets a jsdom test through. W1's request
 * world answers the settings routes 501; `openSettingsHost` is the S6A Host world, which publishes them.
 */
import { cp, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRuntime, type ApiRuntime } from '../../../src/web/api/runtime.js';
import { openS6AHostWorld } from '../../helpers/S6A-host-fixture.js';
import type { S6ABackend } from '../../helpers/S6A-request-fixture.js';
import { openW1, type E3NWorld } from './E3N-world.js';

export const BUILT_WORKBENCH = fileURLToPath(new URL('../../../dist/app/public/workbench', import.meta.url));

export type RealHost = { opened: E3NWorld; base: string; token: string; runtime(): ApiRuntime; close(): Promise<void> };

/** Serve the build from the world's public directory; the Host reads the asset manifest on its first asset
 *  request, so copying before any request is enough. */
async function serveBuilt(publicDir: string): Promise<void> {
  for (const entry of await readdir(BUILT_WORKBENCH)) {
    await cp(join(BUILT_WORKBENCH, entry), join(publicDir, entry), { recursive: true });
  }
}

/** `backend: 'sqlite'` is W3 (W1 on SQLite), whose `opened.world.reopen()` restarts the Host on the same store. */
export async function openRealHost(options: { built?: boolean; backend?: S6ABackend } = {}): Promise<RealHost> {
  if (options.built === true) await stat(join(BUILT_WORKBENCH, '.vite', 'manifest.json'));
  const opened = await openW1(options.backend ?? 'memory');
  try {
    if (options.built === true) await serveBuilt(opened.world.ag2b.publicDir);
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

/** The S6A Host world (its start-up workspace, the settings routes published) serving the build. */
export async function openSettingsHost(): Promise<{ base: string; close(): Promise<void> }> {
  await stat(join(BUILT_WORKBENCH, '.vite', 'manifest.json'));
  const world = await openS6AHostWorld({ backend: 'memory' });
  try {
    await serveBuilt(world.ag2b.publicDir);
  } catch (error) {
    await world.close();
    throw error;
  }
  return { base: new URL(world.base).origin, close: () => world.close() };
}
