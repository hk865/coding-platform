/**
 * 设置 → 显示 → 字号 (layout 121-176): this browser's own choice, 13 / 12 / 11 / 10. A pick shows at once on the page's
 * root (1rem = 16px at 13, kit.css), stays after a reload, and still works for the tab when the browser refuses
 * storage (prefs.ts, ruling 15). Rendered on the Settings scene; the group needs no Host read.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiRuntime } from '../../../src/web/api/runtime.js';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';

let seq = 0;
async function open() {
  seq += 1;
  const { scene } = await import(/* @vite-ignore */ pathToFileURL(resolve('tests/web/scenes/Settings.scene.mjs')).href + '?d=' + String(seq)) as { scene: Scene };
  const host = sceneHost(scene);
  const view = renderRoute('/settings?from=main&goal=scene-goal', createApiRuntime({ token: host.token, base: 'http://scene.test', fetch: host.fetch }));
  const sizes = within(await screen.findByRole('radiogroup', { name: '字号' }));
  return { ...view, sizes };
}
/* the root's px (CSS keeps about six digits) against 16 × size / 13 */
const root = () => document.documentElement.style.fontSize;
const rootAt = (size: number) => expect(parseFloat(root())).toBeCloseTo(16 * size / 13, 3);

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('设置 · 显示 · 字号', () => {
  it('10 scales the page at once and is still 10 after a reload; 13 goes back (catches a size kept per page or lost on reload)', async () => {
    const first = await open();
    expect(within(screen.getByRole('navigation', { name: '设置分组' })).getByRole('link', { name: '显示' })).toHaveAttribute('href', '#g-disp');
    expect(first.sizes.getByRole('radio', { name: /^13px/ })).toHaveAttribute('aria-checked', 'true');
    rootAt(13);
    await first.user.click(first.sizes.getByRole('radio', { name: '10px' }));
    rootAt(10);
    first.unmount();
    expect(root()).toBe('');
    const again = await open();
    expect(again.sizes.getByRole('radio', { name: '10px' })).toHaveAttribute('aria-checked', 'true');
    rootAt(10);
    await again.user.click(again.sizes.getByRole('radio', { name: /^13px/ }));
    rootAt(13);
  });

  it('a browser that refuses storage still gets the size in this tab (catches a write that throws)', async () => {
    const refuse = () => { throw new Error('denied'); };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    const view = await open();
    await view.user.click(view.sizes.getByRole('radio', { name: '11px' }));
    expect(view.sizes.getByRole('radio', { name: '11px' })).toHaveAttribute('aria-checked', 'true');
    rootAt(11);
    await view.user.click(view.sizes.getByRole('radio', { name: /^13px/ }));
  });
});
