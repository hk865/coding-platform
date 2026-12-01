/**
 * The built Goals page on a real Host (ruling 20; Goals spec §9 E33/E32 replaced by a build smoke): the E3N W1 world
 * serves `npm run build`'s output, Chromium opens `/workbench/goals?goal=`, and the page mounts without a page or
 * console error, reads the world's Goals in order and draws the head, the order list, the conflict section, the
 * record and the right panel.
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

describe('the Goals page on a real Host', () => {
  it('mounts cleanly and draws the order, the conflict section, the record and the right panel', async () => {
    const goalId = host.opened.world.goals.first.goalId;
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/goals?goal=${goalId}`);
    expect(response?.status()).toBe(200);
    const list = page.getByRole('list', { name: '目标，按顺序排列' });
    await list.getByRole('listitem').first().waitFor();
    expect(await list.getByRole('listitem').count()).toBeGreaterThanOrEqual(1);
    expect(await page.locator('[data-page="goals"] [role="listitem"][aria-current="true"]').count()).toBe(1);
    expect(await page.locator('[data-page="goals"] header.head .head-title').innerText()).toBe('目标顺序');
    expect(await page.getByRole('link', { name: '返回工作台' }).getAttribute('href')).toBe(`/workbench/main?goal=${goalId}`);
    expect(await page.getByRole('region', { name: '冲突' }).isVisible()).toBe(true);
    expect(await page.getByRole('log', { name: '这一页的记录' }).count()).toBe(1);
    expect(await page.getByRole('complementary', { name: '辅助区' }).getByRole('tab', { name: '架构图' }).getAttribute('aria-selected')).toBe('true');
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    expect(problems).toEqual([]);
    await page.close();
  });
});
