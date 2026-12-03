/**
 * Hints and the hidden rail in Chromium (polish 121-178 “图标和引导”, on the Main board scene, `scene-browser.ts`): a
 * strip icon's hint opens beside it, inside the window, never over the icon (review MISSED 原生 title); with the rail
 * hidden, the pointer near the left edge shows a small grip that brings it back (review WI-10).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator } from 'playwright';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const box = async (at: Locator) => (await at.boundingBox())!;

describe('hints and the hidden rail', () => {
  it.each([[1440, 900, '13'], [1024, 600, '10']] as const)('%i×%i at 字号 %s: the strip’s 工作线 hint opens beside the icon after a rest of the pointer, whole inside the window; the last icon’s too', async (width, height, size) => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width, height }, { 'workbench.railMode': 'strip', 'workbench.fontSize': size });
    for (const name of [/^工作线/, '设置']) {
      const icon = page.getByRole(typeof name === 'string' ? 'link' : 'button', { name });
      await icon.hover();
      const tip = page.getByRole('tooltip');
      await tip.waitFor();
      const [at, hint] = [await box(icon), await box(tip)];
      expect(hint.x).toBeGreaterThanOrEqual(at.x + at.width);
      expect([hint.x + hint.width <= width, hint.y >= 0, hint.y + hint.height <= height]).toEqual([true, true, true]);
      await page.mouse.move(width / 2, height / 2);
      await tip.waitFor({ state: 'detached' });
    }
    await page.close();
  });

  it.each([[1440, 900, '任务图 · 架构图 · 文件 · 命令 · Diff'], [1024, 600, '任务图']] as const)('%i×%i: a pane’s tabs are an icon and a name; in the 420 pane of a window up to 1240 the tabs not open keep their icon only, and all five fit', async (width, height, named) => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width, height });
    const list = page.getByRole('tablist', { name: '辅助页' }).first();
    await list.getByRole('tab', { name: '任务图' }).waitFor();
    const shown = await list.locator('.tab').evaluateAll((tabs) => tabs.map((tab) => [tab.querySelector('.tab-name')!.getBoundingClientRect().width > 1,
      tab.querySelector('.nm svg') !== null, tab.querySelector('.tab-name')!.textContent!]));
    expect(shown.filter(([wide]) => wide).map(([, , name]) => name).join(' · ')).toBe(named);
    expect(shown.every(([, icon]) => icon)).toBe(true);
    expect(await page.getByRole('button', { name: /^还有 \d+ 个页签$/ }).count()).toBe(0);
    await page.close();
  });

  it('a hidden rail: the pointer near the left edge shows a grip under the head (not over the title), away from the edge it goes; a click on it brings the rail back', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1280, height: 768 }, { 'workbench.railMode': 'hidden' });
    const grip = page.locator('.rail-grip');
    await grip.waitFor({ state: 'attached' });
    const shown = () => grip.evaluate((element) => getComputedStyle(element).opacity);
    await page.mouse.move(600, 400);
    await expect.poll(shown).toBe('0');
    await page.mouse.move(4, 400);
    await expect.poll(shown).toBe('1');
    const [at, head] = [await box(grip), await box(page.locator('main.main .head').first())];
    expect([at.x >= 0, at.y >= head.y + head.height, at.y < 120, at.width >= 20]).toEqual([true, true, true, true]);
    await page.mouse.move(600, 400);
    await expect.poll(shown).toBe('0');
    await page.mouse.move(4, 400);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await page.getByRole('button', { name: '收起左栏' }).waitFor();
    await page.close();
  });
});
