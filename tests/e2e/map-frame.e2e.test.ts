/**
 * The maps' frame (polish 121-178 package 3, review M7, M11, M12, occ-05) in Chromium on the board scenes: the side as
 * an inspector (folded beside a canvas under 400, opened by a pick, its edge dragged between 240 and half the pane and
 * kept), the lines over Main's node detail and over the DAG's track (moved, kept, folded to one line), the canvas
 * dragged by its blank space (a press that moves under 4px is no drag), 回到当前, and one column bringing a pick's
 * detail into view.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { scene as ARCH } from '../web/scenes/ArchOverview.scene.mjs';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { scene as TASKMAP } from '../web/scenes/TaskMap.scene.mjs';
import { openScene, withObjective } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const tasks = async (width: number, height: number) => {
  const page = await openScene(browser, TASKMAP, '/tasks?goal=g1', { width, height });
  await page.locator('.dg-node').first().waitFor();
  return page;
};
const box = (el: Locator) => el.evaluate((node) => { const r = node.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: r.top }; });
/** A click at the element's middle reaches it. */
const reached = (el: Locator) => el.evaluate((node) => {
  const r = node.getBoundingClientRect();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return at !== null && node.contains(at);
});
const drag = async (page: Page, [x, y]: readonly number[], [dx, dy]: readonly number[]) => {
  await page.mouse.move(x!, y!);
  await page.mouse.down();
  await page.mouse.move(x! + dx!, y! + dy!, { steps: 4 });
  await page.mouse.up();
};
const value = async (line: Locator) => Number(await line.getAttribute('aria-valuenow'));

describe('the side as an inspector', () => {
  it('beside a 360 canvas it starts folded and a pick opens it; its edge drags from 280 to at most half the 640 pane, Home goes back, the next visit keeps it', async () => {
    const page = await tasks(1920, 1080);
    expect(await page.locator('.tm-side').count()).toBe(0);
    await page.getByRole('complementary', { name: '竖条所在时刻与详情' }).getByRole('button', { name: '展开侧栏' }).waitFor();
    await page.locator('.dg-node', { hasText: '接续说明' }).click();
    await page.getByRole('region', { name: '节点详情' }).waitFor();
    const side = page.locator('.tm-side');
    const edge = page.getByRole('separator', { name: '调整侧栏宽度' });
    expect((await box(side)).w).toBe(280);
    await drag(page, [await edge.evaluate((el) => el.getBoundingClientRect().left), 500], [-30, 0]);
    expect((await box(side)).w).toBe(310);
    await edge.focus();
    await page.keyboard.press('Home');
    expect((await box(side)).w).toBe(280);
    await page.keyboard.press('Shift+ArrowLeft');
    expect([(await box(side)).w, await value(edge)]).toEqual([320, 320]);
    await page.reload();
    await page.getByRole('region', { name: '节点详情' }).waitFor();
    expect((await box(side)).w).toBe(320);
    await page.getByRole('button', { name: '收起侧栏' }).click();
    expect(await side.count()).toBe(0);
    await page.close();
  });

  it('the architecture: a pick that opens the side over its node keeps the node in view', async () => {
    const page = await openScene(browser, ARCH, '/architecture', { width: 1440, height: 900 });
    const head = page.locator('.ov-node').filter({ has: page.locator('.ov-name', { hasText: /^Host$/ }) }).locator('.ov-head');
    /* the node 450px into the 612 canvas, where the opened side will lie */
    const [x, y] = await head.evaluate((el) => {
      const canvas = el.closest('.ov-canvas')!;
      canvas.scrollLeft += el.getBoundingClientRect().left - canvas.getBoundingClientRect().left - 450;
      const r = el.getBoundingClientRect();
      return [r.left + 20, r.top + r.height / 2];
    });
    await page.mouse.click(x!, y!);
    await page.getByRole('region', { name: '节点详情' }).waitFor();
    expect(await reached(page.locator('.ov-node.is-sel .ov-head'))).toBe(true);
    await page.close();
  });

  it('收起侧栏 and 展开侧栏 from the keyboard leave the focus on the one button, which says whether the side is open (E5, C4)', async () => {
    const page = await tasks(1440, 900);
    await page.locator('.dg-node', { hasText: '接续说明' }).click();
    await page.getByRole('button', { name: '收起侧栏' }).focus();
    await page.keyboard.press('Enter');
    const focused = () => page.evaluate(() => [document.activeElement?.getAttribute('aria-label'), document.activeElement?.getAttribute('aria-expanded')]);
    expect(await focused()).toEqual(['展开侧栏', 'false']);
    await page.keyboard.press('Enter');
    expect(await focused()).toEqual(['收起侧栏', 'true']);
    await page.close();
  });

  it('a long field folds by what the side shows: no 展开 at 640, 展开 once the side is dragged to 240; the focus going into it opens it (W9)', async () => {
    const goal = '把状态机的每一次迁移都收进构造器里，失败时写下原因和下一步，回放时按事件重建，最后核对一遍，见[规格](https://example.test/spec)。';
    const page = await openScene(browser, withObjective(TASKMAP, goal), '/tasks?goal=g1&view=outline', { width: 1920, height: 1080 }, { 'workbench.mapSide.tasks': '640' });
    await page.getByRole('button', { name: '放大这个窗格' }).click();
    await page.locator('.outline button.nb').first().click();
    const detail = page.getByRole('region', { name: '节点详情' });
    await detail.getByText('目标原文').waitFor();
    expect(await detail.getByRole('button', { name: '展开' }).count()).toBe(0);
    const edge = page.getByRole('separator', { name: '调整侧栏宽度' });
    await drag(page, [await edge.evaluate((el) => el.getBoundingClientRect().left + 2), 500], [400, 0]);
    expect((await box(page.locator('.tm-side'))).w).toBe(240);
    await detail.getByRole('button', { name: '展开' }).waitFor();
    await detail.locator('.d-crumbs button').last().focus();
    await page.keyboard.press('Tab');
    expect([await detail.getByRole('link', { name: '规格' }).evaluate((el) => el === document.activeElement),
      await detail.getByRole('button', { name: '收起' }).getAttribute('aria-expanded')]).toEqual([true, 'true']);
    await page.close();
  });

  it('in one column (900×700) a pick brings its detail into view', async () => {
    const page = await tasks(900, 700);
    await page.locator('.dg-node', { hasText: '接续说明' }).click();
    const top = (await box(page.getByRole('region', { name: '节点详情' }))).top;
    expect(top >= 0 && top < 700).toBe(true);
    await page.close();
  });
});

describe('the lines over a map’s lower part', () => {
  it('the DAG’s track: at most 40% of the room, ↑ twice adds 32 and the next visit keeps it; folded it is one line and the DAG takes the room, still folded after a reload (W1)', async () => {
    const page = await tasks(1440, 900);
    const line = page.getByRole('separator', { name: '调整 DAG 和轨道的高度' });
    const before = await value(line);
    expect(before).toBeLessThanOrEqual(Math.round((await box(page.locator('.dg-split'))).h * 0.4));
    await line.focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect([await value(line), (await box(page.locator('.dg-dock'))).h]).toEqual([before + 32, before + 32]);
    await page.reload();
    await page.locator('.dg-node').first().waitFor();
    expect(Math.abs(await value(line) - before - 32)).toBeLessThanOrEqual(1);
    const open = (await box(page.locator('.dg-scroll'))).h;
    await page.getByRole('button', { name: '收起轨道' }).click();
    const folded = /^轨道 · 按角色 · 今天 · 竖条在现在 \d\d:\d\d$/;
    expect(await page.locator('.dg-dock').innerText()).toMatch(folded);
    expect((await box(page.locator('.dg-scroll'))).h).toBeGreaterThan(open);
    await page.reload();
    await page.getByRole('button', { name: '展开轨道' }).waitFor();
    expect(await page.locator('.dg-dock').innerText()).toMatch(folded);
    await page.close();
  });

  it('Main’s node detail under its map: ↑ twice adds 32 and the next visit keeps it; 收起详情 stays put with its hint shown (E1), leaves its head line, still folded after a reload (W1)', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1440, height: 900 });
    const pick = () => page.locator('.panel').getByText('执行中', { exact: true }).first().click();
    await pick();
    const fold = page.getByRole('button', { name: '收起详情' });
    const x = (await fold.boundingBox())!.x;
    await fold.focus();
    await page.locator('.tip', { hasText: '收起详情' }).waitFor();
    expect((await fold.boundingBox())!.x).toBe(x);
    const line = page.getByRole('separator', { name: '调整地图和详情的高度' });
    const before = await value(line);
    await line.focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect([await value(line), (await box(page.locator('.map-detail'))).h]).toEqual([before + 32, before + 32]);
    await page.reload();
    await pick();
    expect(Math.abs(await value(line) - before - 32)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: '收起详情' }).click();
    expect(await page.getByRole('region', { name: '节点详情' }).innerText()).toBe('执行中');
    await page.reload();
    await pick();
    expect(await page.getByRole('region', { name: '节点详情' }).innerText()).toBe('执行中');
    await page.close();
  });
});

describe('dragging the canvas, 回到当前', () => {
  it('the first screen shows the node in progress; the DAG pans with a drag on its blank space, not with a press that moves 3px; 回到当前 brings the picked node back', async () => {
    const page = await tasks(1440, 900);
    expect(await reached(page.locator('.dg-node', { hasText: '启动核对' }))).toBe(true);
    const scroll = page.locator('.dg-scroll');
    const at = () => scroll.evaluate((el) => [el.scrollLeft, el.scrollTop]);
    await scroll.evaluate((el) => { el.scrollLeft = 50; el.scrollTop = 40; });
    const blank = await scroll.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (let y = r.top + 8; y < r.bottom; y += 6) for (let x = r.left + 8; x < r.right; x += 6) {
        const hit = document.elementFromPoint(x, y);
        if (hit !== null && el.contains(hit) && hit.closest('button, p') === null) return [x, y];
      }
      return [];
    });
    await drag(page, blank, [3, 0]);
    expect(await at()).toEqual([50, 40]);
    await drag(page, blank, [30, 20]);
    expect(await at()).toEqual([20, 20]);
    const node = page.locator('.dg-node', { hasText: '规格验收' });
    await node.click();
    await scroll.evaluate((el) => { el.scrollLeft = el.scrollWidth; el.scrollTop = el.scrollHeight; });
    expect(await reached(node)).toBe(false);
    await page.getByRole('button', { name: '回到当前' }).click();
    expect(await reached(node)).toBe(true);
    await page.close();
  });
});
