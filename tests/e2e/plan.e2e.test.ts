/**
 * The built Plan page on a real Host (ruling 20; Plan spec §9 E32/E33 replaced by a build smoke): the E3N W1 world
 * serves `npm run build`'s output, Chromium opens `/workbench/plan?goal=`, and the page mounts without a page or
 * console error, reads the world's Goal and draws its rail, head, conversation dock and right panel.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { openRealHost, type RealHost } from '../web/helpers/real-host.js';

let host: RealHost;
let browser: Browser;

beforeAll(async () => {
  host = await openRealHost({ built: true });
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});

afterAll(async () => {
  await browser?.close();
  await host?.close();
});

describe('the Plan page on a real Host', () => {
  it('mounts cleanly and draws the Goal’s rail, head, dock and right panel', async () => {
    const goalId = host.opened.world.goals.first.goalId;
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/plan?goal=${goalId}`);
    expect(response?.status()).toBe(200);
    await page.getByRole('textbox', { name: '发给秘书' }).waitFor();
    await page.getByRole('group', { name: '目标状态' }).waitFor();
    expect(await page.locator('[data-page="plan"] header.head .head-title').innerText()).not.toBe('');
    expect(await page.getByRole('navigation', { name: '项目、目标与工作线' }).isVisible()).toBe(true);
    expect(await page.getByRole('complementary', { name: '辅助区' }).getByRole('tab', { name: '任务图' }).isVisible()).toBe(true);
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    expect(problems).toEqual([]);
    await page.close();
  });
});
