/**
 * The maps' words in Chromium on the board scenes (polish 121-178 package 3, review M8, M9, M10, M13, first batch A12):
 * the 图例 popover hangs under the bar inside the window without covering its switch, and the map keeps taking clicks
 * while it is open; the node detail stacks each label over its value in a narrow side; the DAG's names widen when the
 * canvas has room and the DAG sits in its middle; a track bar's card opens beside the bar, never over it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator } from 'playwright';
import { scene as TASKMAP } from '../web/scenes/TaskMap.scene.mjs';
import { openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const rect = (el: Locator) => el.evaluate((node) => { const r = node.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
/** A click at the element's middle reaches it. */
const reached = (el: Locator) => el.evaluate((node) => {
  const r = node.getBoundingClientRect();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return at !== null && node.contains(at);
});

describe('the words of the maps', () => {
  it('图例 hangs under the bar inside the window, its switch still reached; a node still opens its detail beside it; Esc closes it', async () => {
    const page = await openScene(browser, TASKMAP, '/tasks?goal=g1', { width: 1920, height: 1080 });
    await page.locator('.dg-node').first().waitFor();
    const bar = page.locator('.tm-bar');
    const toggle = bar.getByRole('button', { name: '图例', exact: true });
    await toggle.click();
    const legend = page.getByRole('dialog', { name: '图例' });
    const at = await rect(legend);
    const under = await rect(bar);
    expect([at.top >= under.bottom, at.left >= 0, at.right <= 1920, at.bottom <= 1080]).toEqual([true, true, true, true]);
    expect(await reached(toggle)).toBe(true);
    await page.locator('.dg-node', { hasText: '接续说明' }).click();
    await page.getByRole('region', { name: '节点详情' }).waitFor();
    expect(await legend.isVisible()).toBe(true);
    /* D9: it hangs in the canvas, under the DAG's tool row and beside the side, so 回到当前 and 收起侧栏 stay reached */
    expect([await reached(page.getByRole('button', { name: '回到当前' })), await reached(page.getByRole('button', { name: '收起侧栏' }))]).toEqual([true, true]);
    await legend.getByRole('button', { name: '怎么读' }).click();
    await page.keyboard.press('Escape');
    expect(await legend.count()).toBe(0);
  });

  it('a narrow side stacks each label over its value; a wide canvas widens the names and centres the DAG', async () => {
    const page = await openScene(browser, TASKMAP, '/tasks?goal=g1', { width: 1920, height: 1080 });
    await page.locator('.dg-node', { hasText: '接续说明' }).click();
    const detail = page.getByRole('region', { name: '节点详情' });
    const [dt, dd] = [await rect(detail.locator('dt').first()), await rect(detail.locator('dd').first())];
    expect([Math.round(dd.left - dt.left), dd.top >= dt.bottom]).toEqual([0, true]);
    await page.getByRole('button', { name: '放大这个窗格' }).click();
    await page.getByRole('button', { name: '收起侧栏' }).click();
    /* the canvas is wider than the DAG at the widest cap: names are cut at 480 (D7), and the DAG has room on both sides */
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dg-name')!).maxWidth === '480px');
    const dag = await rect(page.locator('.dg.is-main'));
    const box = await rect(page.locator('.dg-scroll'));
    expect(Math.abs((dag.left - box.left) - (box.right - dag.right))).toBeLessThan(24);
  });

  it('a track bar’s card opens beside the bar and leaves it reachable (first batch A12)', async () => {
    const page = await openScene(browser, TASKMAP, '/tasks?goal=g1&view=lanes', { width: 1440, height: 900 });
    const bar = page.locator('.lane-track > button').first();
    await bar.waitFor();
    await bar.hover();
    const card = page.getByRole('tooltip');
    await card.waitFor();
    const [b, c] = [await rect(bar), await rect(card)];
    /* placed by Floating UI (fixed), so the lanes' scrolling box cannot cut it */
    expect([c.top >= b.bottom || c.bottom <= b.top, await card.evaluate((el) => getComputedStyle(el).position)]).toEqual([true, 'fixed']);
    expect(await reached(bar)).toBe(true);
  });
});
