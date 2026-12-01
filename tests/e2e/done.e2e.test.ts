/**
 * The built Done page on a real Host (ruling 20; Done spec §9's bound-to-runtime tests replaced by a build smoke): the
 * E3N W1 world serves `npm run build`'s output, Chromium opens `/workbench/done?goal=`, and the page mounts without a
 * page or console error, reads the world's Goal and draws its rail, head, the delivery's five sections, the Goal bar
 * and the right panel.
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

describe('the Done page on a real Host', () => {
  it('mounts cleanly and draws the Goal’s rail, head, delivery sections, Goal bar and right panel', async () => {
    const goalId = host.opened.world.goals.first.goalId;
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/done?goal=${goalId}`);
    expect(response?.status()).toBe(200);
    const delivery = page.getByRole('region', { name: '交付' });
    await delivery.getByRole('button', { name: /^用量/ }).waitFor();
    for (const name of ['验收要求与证据', '改动的文件', '没有做的', '返工与接续']) {
      expect(await delivery.getByRole('button', { name: new RegExp('^' + name) }).isVisible()).toBe(true);
    }
    await page.getByRole('group', { name: '目标状态' }).waitFor();
    expect(await page.locator('[data-page="done"] header.head .head-title').innerText()).not.toBe('');
    expect(await page.getByRole('navigation', { name: '项目、目标与工作线' }).isVisible()).toBe(true);
    expect(await page.getByRole('complementary', { name: /^辅助区/ }).getByRole('tab', { name: '任务图' }).isVisible()).toBe(true);
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    expect(problems).toEqual([]);
    await page.close();
  });
});
