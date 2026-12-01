/**
 * The built Chain page on a real Host (ruling 20; Chain spec §9's Playwright line, cut to a build smoke): the E3N W1
 * world serves `npm run build`'s output, Chromium opens `/workbench/chain?goal=`, and the page mounts without a page
 * or console error, draws the rail, the head with 对话/轨迹 and the centre (a chain or the line's empty sentence),
 * and switches to 轨迹 and back without leaving the page.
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

describe('the Chain page on a real Host', () => {
  it('mounts cleanly, draws the rail, head and centre, and switches 轨迹 and 对话', async () => {
    const goalId = host.opened.world.goals.first.goalId;
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/chain?goal=${goalId}`);
    expect(response?.status()).toBe(200);
    const centre = page.locator('[data-page="chain"] .thread .col');
    await centre.locator('.sys-line, p.empty:not(:has-text("正在读取"))').first().waitFor();
    expect(await page.getByRole('navigation', { name: '项目、目标与工作线' }).isVisible()).toBe(true);
    expect(await page.locator('[data-page="chain"] header.head .head-title').innerText()).not.toBe('');
    await page.getByRole('tab', { name: '轨迹' }).click();
    expect(await page.getByRole('tab', { name: '轨迹' }).getAttribute('aria-selected')).toBe('true');
    expect(await page.getByText('原始记录，按时间排列。点一行看完整记录。').isVisible()).toBe(true);
    await page.getByRole('tab', { name: '对话' }).click();
    expect(new URL(page.url()).pathname).toBe('/workbench/chain');
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{|暂时读不到/);
    expect(problems).toEqual([]);
    await page.close();
  });
});
