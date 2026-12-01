/**
 * 主对话 on a real Host in a real browser (ruling 20): the E3N W1 world serves `npm run build`'s output and Chromium
 * opens `/workbench/main`. The page mounts without a page error or a console error, reads its Goal (the head, the
 * rail, the conversation column, the dock's Goal bar and composer, the right panel's maps), shows no read failure,
 * never says "not connected", and has no template leftovers.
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

describe('主对话 on a real Host', () => {
  it('mounts cleanly with its head, rail and conversation', async () => {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/main`);
    expect(response?.status()).toBe(200);
    await page.locator('.head .head-sub', { hasText: '秘书（主对话）' }).waitFor();
    await page.getByRole('button', { name: '秘书（主对话）' }).waitFor();
    await page.locator('.thread .col').waitFor();
    await page.waitForFunction(() => document.querySelector('.head-title')?.textContent !== '');
    /* M2: the dock (Goal bar, composer) and the right panel's tab strip and task map */
    await page.getByRole('group', { name: '目标状态' }).waitFor();
    await page.getByRole('textbox', { name: '发给秘书' }).waitFor();
    await page.getByRole('tab', { name: '任务图' }).waitFor();
    await page.locator('aside.panel .ptools').waitFor();
    await page.getByRole('tab', { name: '架构图' }).click();
    await page.locator('aside.panel .pbody').waitFor();
    const text = await page.locator('#root').innerText();
    expect(text).not.toMatch(/没有连上 Host|正在读取…|undefined|NaN|\{\{/);
    expect(await page.getByRole('button', { name: '重试' }).count()).toBe(0);
    expect(problems).toEqual([]);
    await page.close();
  });
});
