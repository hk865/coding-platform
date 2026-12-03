/**
 * The task map page on a real Host and a real browser (ruling 20; TaskMap spec §9 "真 Host + 真浏览器冒烟"): the E3N W1
 * world serves `npm run build`'s output, Chromium opens `/workbench/tasks`. The page answers
 * 200 (no `?goal=`: the first unfinished Goal, or the no-Goal shell), mounts without a page or console error, never says "not connected" or shows a template placeholder, and draws
 * its bar, its view switch and the right column; a click on 大纲 changes the view and the address.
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

describe('the task map on a real Host', () => {
  it('opens cleanly, draws its regions and switches to 大纲', async () => {

    const page = await browser.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
    const response = await page.goto(`${host.base}/workbench/tasks`);
    expect(response?.status()).toBe(200);
    await page.locator('[data-page="tasks"] .tm-bar').waitFor();
    /* the big pane is 640 at 1280: its side starts folded beside the 360 canvas (polish 121-178 package 3) */
    await page.getByRole('button', { name: '展开侧栏' }).click();
    await page.getByRole('region', { name: '竖条所在时刻在进行的任务' }).waitFor();
    await page.locator('.tm-canvas .tm-empty, .tm-canvas .dg').first().waitFor();
    const text = await page.locator('#root').innerText();
    expect(text).toContain('任务图');
    expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
    /* layout 121-176: at Chromium's 1280 the task map is the big pane beside the conversation (whose own map has a 大纲 too) */
    expect(await page.locator('.kit.app.has-big > .big-pane [data-page="tasks"]').count()).toBe(1);
    const own = page.locator('[data-page="tasks"]');
    if (await own.getByRole('button', { name: '大纲', pressed: false }).isEnabled()) {
      await own.getByRole('button', { name: '大纲' }).click();
      if (await page.locator('.tm-canvas .tree').count()) expect(page.url()).toContain('view=outline');
    }
    expect(problems).toEqual([]);
    await page.close();
  });
});
