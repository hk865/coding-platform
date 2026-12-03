/**
 * The full architecture page on a real Host and a real browser (ruling 20; ArchOverview spec §9 "真 Host + 真浏览器冒烟"):
 * the E3N W1 world serves `npm run build`'s output, Chromium opens `/workbench/architecture`. The page answers 200,
 * mounts without a page or console error, never says "not connected" or shows a template placeholder, and draws its
 * bar, its caption (the levels, or the no-architecture words), the canvas and the right column; the 图例 switch
 * opens the legend popover.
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

describe('the architecture page on a real Host', () => {
  it('opens cleanly, draws its regions and opens the legend', async () => {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/architecture`);
    expect(response?.status()).toBe(200);
    await page.locator('[data-page="architecture"] .ov-bar').waitFor();
    await page.getByRole('region', { name: '分层架构图' }).waitFor();
    await page.getByRole('complementary', { name: '查找与详情' }).waitFor();
    await page.locator('.ov-cap-main:not(:empty), .ov-canvas .ov-intro-t:not(:empty)').first().waitFor();
    const text = await page.locator('#root').innerText();
    expect(text).toContain('完整架构图');
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    /* layout 121-176: at Chromium's 1280 the architecture is the big pane beside the conversation (whose map has a 图例 too) */
    expect(await page.locator('.kit.app.has-big > .big-pane [data-page="architecture"]').count()).toBe(1);
    const own = page.locator('[data-page="architecture"]');
    /* the pane's bar is narrow, so its switches are under … (polish 121-178 rule 4, review C2) */
    await own.getByRole('button', { name: '更多' }).click();
    await own.getByRole('menu', { name: '更多' }).getByRole('menuitemcheckbox', { name: '图例' }).click();
    await own.getByRole('dialog', { name: '图例' }).locator('text=本目标未改动').waitFor();
    expect(problems).toEqual([]);
    await page.close();
  });
});
