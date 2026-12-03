/**
 * Hover cards placed by Floating UI in Chromium (polish 121-178 package 1, rule 5; review M2, occ-04): on the board
 * scenes (`scene-browser.ts`), a hovered DAG node's card is 17rem wide (272px at 字号 13), wholly inside the canvas and
 * clear of the node, also where the DAG is narrow and near the canvas's foot; a rail line's card stays in the rail.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { scene as TASKMAP } from '../web/scenes/TaskMap.scene.mjs';
import { openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

/** Hover `node`, wait for its card to show, and measure the card against the node and the box around it. */
async function cardBeside(page: Page, node: Locator, within: string) {
  await node.hover();
  await page.waitForFunction(() => { const card = document.querySelector('[role="tooltip"]'); return card !== null && getComputedStyle(card).opacity === '1'; });
  return node.evaluate((el, sel) => {
    const c = document.querySelector('[role="tooltip"]')!.getBoundingClientRect();
    const n = el.getBoundingClientRect(); const b = el.closest(sel)!.getBoundingClientRect();
    return { width: Math.round(c.width), inside: c.left >= b.left - 1 && c.right <= b.right + 1 && c.top >= b.top - 1 && c.bottom <= b.bottom + 1,
      clear: c.right <= n.left || n.right <= c.left || c.bottom <= n.top || n.bottom <= c.top };
  }, within);
}

describe('hover cards', () => {
  it.each([[1024, 600, 0], [1024, 600, -1], [1920, 1080, -1]] as const)(
    'the task map at %i×%i, DAG node %i: the card is 17rem wide, inside the canvas and clear of the node',
    async (width, height, nth) => {
      const page = await openScene(browser, TASKMAP, '/tasks?goal=g1', { width, height });
      const node = page.locator('.dg-node:not(.in-band)').nth(nth);
      await node.waitFor();
      expect(await cardBeside(page, node, '.tm-canvas')).toEqual({ width: 272, inside: true, clear: true });
      /* the card takes no pointer, so it is never a scroll box: past its capped height it is cut (review A10) */
      expect(await page.locator('[role="tooltip"]').evaluate((card) => getComputedStyle(card).overflowY)).toBe('hidden');
      await page.close();
    });

  it('a rail line at the rail’s foot: its card stays inside the rail, clear of the row', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1280, height: 600 });
    const line = page.locator('.rail .lv-rw').last();
    await line.waitFor();
    await line.scrollIntoViewIfNeeded();
    const at = await cardBeside(page, line.locator('.row').first(), '.rail');
    expect([at.inside, at.clear]).toEqual([true, true]);
    await page.close();
  });
});
