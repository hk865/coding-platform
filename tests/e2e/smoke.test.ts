/**
 * Real Host + real browser smoke of the built workbench (foundation §7.4, §9 step 8; ruling 20): the E3N W1
 * world serves `npm run build`'s output, Chromium (the `playwright` library, the browser already installed
 * under ~/.cache/ms-playwright) opens the entry, which goes to `main` keeping the query and the anchor. Every page
 * has its own smoke (tests/e2e/<page>.e2e.test.ts). An old board address answers 302 to its page (README ruling 22).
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

  /* catches: an old bookmark that 404s, or loses its query or anchor on the way to the new page */
  it('an old board address goes to its page with the query and the anchor', async () => {
    const page = await browser.newPage();
    const response = await page.goto(`${host.base}/workbench/Main.dc.html?goal=x&lineSession=s1#x`);
    expect(await response?.request().redirectedFrom()?.response().then((r) => r?.status())).toBe(302);
    expect(response?.status()).toBe(200);
    expect(response?.url()).toBe(`${host.base}/workbench/main?goal=x&lineSession=s1`);
    await page.waitForURL(/\/workbench\/main\?goal=x[^#]*#x$/);
    await page.close();
  });
});
