/**
 * The fixed breakpoints (polish 121-178 rule 7), in Chromium on the board scenes made hard: Goals with long titles,
 * notices ending in long ids, an architecture with no 业务 module. At 1024×600, 1280×768, 1440×900, 1920×1080 and
 * 2560×1440, each at 字号 13 and 10, and at 900×700 (one column) and 1280×600 (the big pane stacked in a short window):
 * the page never scrolls sideways; every control of the centre's head is where a click reaches it; an open decision
 * card's buttons can be brought into the window; the architecture's modules never overlap; at least one DAG node is
 * where a click reaches it (elementFromPoint at its middle hits the node; polish 121-178 package 3).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { scene as ARCH } from '../web/scenes/ArchOverview.scene.mjs';
import { scene as DECIDE } from '../web/scenes/Decide.scene.mjs';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { scene as TASKMAP } from '../web/scenes/TaskMap.scene.mjs';
import { blockedControls, longIds, longTitles, openScene, withoutBusiness } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const SIZES: ReadonlyArray<readonly [number, number, number]> = [[1024, 600], [1280, 768], [1440, 900], [1920, 1080], [2560, 1440]]
  .flatMap(([w, h]) => [[w!, h!, 13], [w!, h!, 10]] as const).concat([[900, 700, 13], [1280, 600, 13]]);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

describe('fixed breakpoints', () => {
  it.each(SIZES)('%i×%i at 字号 %i', async (width, height, font) => {
    const open = (scene: Parameters<typeof openScene>[1], path: string) =>
      openScene(browser, scene, path, { width, height }, font === 13 ? {} : { 'workbench.fontSize': String(font) });

    const main = await open(longTitles(MAIN), '/main?goal=scene-goal');
    await main.waitForFunction(() => (document.querySelector('.main .head')?.textContent ?? '').includes('遮挡一起修好'));
    expect([await sideways(main), await blockedControls(main)]).toEqual([false, []]);
    await main.close();

    const decide = await open(longIds(longTitles(DECIDE)), '/decide?goal=ag2b-goal');
    await decide.getByRole('region', { name: '要决定' }).waitFor();
    /* polish 121-178 第 4 包: the 详情 is in the pane beside the page; in one column the card keeps it closed */
    const buttons = decide.locator('section.decision .dc-foot button');
    await buttons.last().scrollIntoViewIfNeeded();
    expect([await sideways(decide), await buttons.evaluateAll((els) => els.filter((el) => {
      const r = el.getBoundingClientRect(); return r.top < 0 || r.bottom > window.innerHeight;
    }).map((el) => el.textContent))]).toEqual([false, []]);
    await decide.close();

    const tasks = await open(TASKMAP, '/tasks?goal=g1');
    await tasks.locator('.dg-node').first().waitFor();
    expect(await tasks.locator('.dg-node').evaluateAll((els) => els.filter((el) => {
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return at !== null && el.contains(at);
    }).length)).toBeGreaterThan(0);
    await tasks.close();

    const arch = await open(withoutBusiness(ARCH), '/architecture');
    await arch.locator('.ov-node').first().waitFor();
    expect(await arch.locator('.ov-node').evaluateAll((els) => {
      const r = els.map((el) => el.getBoundingClientRect());
      return r.flatMap((a, i) => r.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
        .map(() => i));
    })).toEqual([]);
    await arch.close();
  });
});
