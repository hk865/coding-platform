/**
 * The dock's limit (polish 121-178 package 1, rule 3; review occ-01, 3a-1) in Chromium on the Decide scene: a
 * decision card opened with its 详情 keeps its buttons on screen and leaves three whole rows of the queue above it,
 * counting the filter row and a section head between them (a long Goal name, two sections: review A1, C3); the line
 * above the dock moves with ↑ ↓ and the height is kept for the next visit.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { scene as DECIDE } from '../web/scenes/Decide.scene.mjs';
import { longTitles, openScene, twoDecisions } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

/** The card opens its own 详情 with the right panel hidden (polish 121-178 第 4 包: beside the page it is the pane's tab). */
const PANEL_HIDDEN = { 'workbench.panel': 'hidden' };
const openCard = async (page: Page) => {
  await page.getByRole('region', { name: '要决定' }).waitFor();
  await page.getByRole('button', { name: '详情', exact: true }).first().click();
};

describe('the dock with a decision card', () => {
  it.each([[1024, 600], [1280, 720], [1280, 600]] as const)('%i×%i, filtered to a long-named Goal, two sections, 详情 open: every button of the card is in the window and the queue shows three whole rows', async (width, height) => {
    const page = await openScene(browser, longTitles(twoDecisions(DECIDE)), '/decide?goal=ag2b-goal', { width, height }, PANEL_HIDDEN);
    await openCard(page);
    /* the filter is one line: the long name is cut, the whole of it on hover */
    expect(await page.locator('.dq-filter > span').evaluate((span) => span.scrollWidth > span.clientWidth && span.getAttribute('title') === span.textContent)).toBe(true);
    expect(await page.locator('section.decision .dc-foot button').evaluateAll((els) => els.filter((el) =>
      el.getBoundingClientRect().bottom > window.innerHeight).map((el) => el.textContent))).toEqual([]);
    expect(await page.locator('.thread').evaluate((thread) => {
      const box = thread.getBoundingClientRect();
      return [...thread.querySelectorAll('.dq .row')].filter((row) => { const r = row.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.bottom; }).length;
    })).toBeGreaterThanOrEqual(3);
    await page.close();
  });

  it('↓ twice on the line takes 32 off the card’s height, and the next visit keeps it', async () => {
    const page = await openScene(browser, DECIDE, '/decide?goal=ag2b-goal', { width: 1280, height: 720 }, PANEL_HIDDEN);
    await openCard(page);
    const line = page.getByRole('separator', { name: '调整决定卡的高度' });
    const dock = page.locator('.dock');
    const [before, tall] = [Number(await line.getAttribute('aria-valuenow')), (await dock.boundingBox())!.height];
    await line.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(Number(await line.getAttribute('aria-valuenow'))).toBe(before - 32);
    expect((await dock.boundingBox())!.height).toBeLessThan(tall);
    await page.reload();
    await openCard(page);
    expect(Number(await line.getAttribute('aria-valuenow'))).toBe(before - 32);
    await page.close();
  });
});
