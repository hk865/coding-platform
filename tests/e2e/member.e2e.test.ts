/**
 * The built Member page on a real Host (ruling 20; Member spec §9's Playwright line replaced by a build smoke): the
 * E3N W1 world serves `npm run build`'s output, Chromium opens `/workbench/member?goal=`, and the page mounts without a
 * page or console error, draws its rail, the line (or, with none, the 工作线 head) and its right panel's two tabs.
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

describe('the Member page on a real Host', () => {
  it('mounts cleanly and draws its rail, its line and its right panel', async () => {
    const goalId = host.opened.world.goals.first.goalId;
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/member?goal=${goalId}`);
    expect(response?.status()).toBe(200);
    await page.locator('[data-page="member"] header.head .head-title').first().waitFor();
    expect(await page.getByRole('navigation', { name: '项目、目标与工作线' }).isVisible()).toBe(true);
    const panel = page.getByRole('complementary', { name: '工作记录与改动' });
    if (await page.getByRole('region', { name: '工作线信息与控制' }).count() > 0) {
      await panel.getByRole('tab', { name: '工作记录' }).waitFor();
      expect(await panel.getByRole('tab', { name: '改动' }).isVisible()).toBe(true);
    }
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    expect(problems).toEqual([]);
    await page.close();
  });
});
