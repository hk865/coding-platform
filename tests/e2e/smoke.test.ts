/**
 * Real Host + real browser smoke of the built workbench (foundation §7.4, §9 step 8; ruling 20): the E3N W1
 * world serves `npm run build`'s output, Chromium (the `playwright` library, the browser already installed
 * under ~/.cache/ms-playwright) opens every page route. Each route answers 200, mounts without a page error or
 * a console error, never says "not connected", and its `LegacyPage` link reaches the old board, which answers
 * 200 too (Settings.dc.html was the board the Host's whitelist used to miss).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { WORKBENCH_PAGES } from '../../src/contracts/host-http.js';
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

describe('built workbench on a real Host', () => {
  it('the entry goes to main, keeping the query', async () => {
    const page = await browser.newPage();
    const response = await page.goto(`${host.base}/workbench/?goal=g1#x`);
    expect(response?.status()).toBe(200);
    await page.waitForURL(`${host.base}/workbench/main?goal=g1#x`);
    await page.close();
  });

  for (const { route, legacyFile } of WORKBENCH_PAGES) {
    it(`/workbench/${route} mounts cleanly and its link reaches ${legacyFile}`, async () => {
      const page = await browser.newPage();
      const problems: string[] = [];
      page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
      page.on('console', message => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
      const response = await page.goto(`${host.base}/workbench/${route}?goal=g1`);
      expect(response?.status()).toBe(200);
      const link = page.getByRole('link', { name: /^打开旧的/ });
      await link.waitFor();
      const text = await page.locator('#root').innerText();
      expect(text).not.toMatch(/没有连上 Host|undefined|NaN|\{\{/);
      expect(problems).toEqual([]);
      expect(await link.getAttribute('href')).toBe(`/workbench/${legacyFile}?goal=g1`);
      const [board] = await Promise.all([page.waitForResponse(answer => answer.url().includes(legacyFile)), link.click()]);
      expect(board.status()).toBe(200);
      await page.close();
    });
  }
});
