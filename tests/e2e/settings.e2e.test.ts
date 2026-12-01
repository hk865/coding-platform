/**
 * The built settings page on a real Host in a real browser (ruling 20; page spec §9 “Playwright 冒烟”): the S6A
 * Host world (it publishes the settings routes) serves `npm run build`'s output. `/workbench/settings` mounts with no
 * page or console error, draws its four groups and the project's workspaces, `#g-lim` lights its nav row, Esc goes
 * back to the page it came from, and the old board still answers during the overlap (ruling 21).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { openSettingsHost } from '../web/helpers/real-host.js';

let host: Awaited<ReturnType<typeof openSettingsHost>>;
let browser: Browser;

beforeAll(async () => {
  host = await openSettingsHost();
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});

afterAll(async () => {
  await browser?.close();
  await host?.close();
});

describe('built settings page on a real Host', () => {
  it('draws the four groups, lights #g-lim, and Esc goes back to plan with the other query values', async () => {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/settings?from=plan&lineProject=p1#g-lim`);
    expect(response?.status()).toBe(200);
    for (const name of ['工作区与权限', '自动化与规则', '运行上限', '架构图和注记']) {
      await page.getByRole('heading', { name }).waitFor();
    }
    await page.locator('.ws-name').first().waitFor();
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{|暂时读不到，可以重试/);
    expect(await page.getByRole('link', { name: '运行上限' }).getAttribute('class')).toContain('is-on');
    expect(await page.getByRole('link', { name: '返回工作台' }).getAttribute('href')).toBe('/workbench/plan?lineProject=p1');
    await page.keyboard.press('Escape');
    await page.waitForURL(`${host.base}/workbench/plan?lineProject=p1`);
    expect(problems).toEqual([]);
    await page.close();
  });

  /* catches: the old settings address dropping its from= on the way (ruling 22: old names answer 302) */
  it('the old board address goes to the settings page with its query', async () => {
    const page = await browser.newPage();
    const response = await page.goto(`${host.base}/workbench/Settings.dc.html?from=Main`);
    expect(await response?.request().redirectedFrom()?.response().then((r) => r?.status())).toBe(302);
    expect(page.url()).toBe(`${host.base}/workbench/settings?from=Main`);
    await page.close();
  });
});
