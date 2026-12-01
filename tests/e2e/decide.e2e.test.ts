/**
 * The rebuilt 需要你决定 page on a real Host and a real browser (ruling 20): the E3N W1 world serves the build,
 * Chromium opens `/workbench/decide`; the page mounts without a page or console error, its head, tabs and queue (or
 * its empty line) are drawn from the Host's reads, and the right panel's task map tab is there.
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

describe('需要你决定 on a real Host', () => {
  it('mounts cleanly with its head, tabs, queue and right panel', async () => {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/decide`);
    expect(response?.status()).toBe(200);
    await page.locator('[data-page="decide"] .head-title', { hasText: '需要你决定' }).waitFor();
    await page.locator('.dq .dq-sec, .dq .empty').first().waitFor();
    expect(await page.getByRole('tab', { name: '待处理' }).getAttribute('aria-selected')).toBe('true');
    expect(await page.locator('.panel').getAttribute('aria-label')).toBe('辅助区');
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|正在读取|undefined|NaN|\{\{/);
    expect(problems).toEqual([]);
    await page.getByRole('tab', { name: /已处理/ }).click();
    await page.waitForURL(/tab=done/);
    await page.locator('.dq .dq-sec, .dq .empty').first().waitFor();
    expect(problems).toEqual([]);
    await page.close();
  });
});
