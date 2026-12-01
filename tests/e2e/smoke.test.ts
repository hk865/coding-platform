/**
 * Real Host + real browser smoke of the built workbench (foundation §7.4, §9 step 8; ruling 20): the E3N W1
 * world serves `npm run build`'s output, Chromium (the `playwright` library, the browser already installed
 * under ~/.cache/ms-playwright) opens the entry, which goes to `main` keeping the query and the anchor. Every page
 * has its own smoke (tests/e2e/<page>.e2e.test.ts); the old board Settings.dc.html stays served (settings.e2e).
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

describe('built workbench on a real Host', () => {
  it('the entry goes to main, keeping the query', async () => {
    const page = await browser.newPage();
    const response = await page.goto(`${host.base}/workbench/?goal=g1#x`);
    expect(response?.status()).toBe(200);
    await page.waitForURL(`${host.base}/workbench/main?goal=g1#x`);
    await page.close();
  });
});
