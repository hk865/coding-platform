/**
 * The page frame and the centre's head in Chromium (polish 121-178 package 1, rules 1, 2 and 4; review M4, occ-02,
 * WI-1 and the MISSED frame and head items; review A13, X1 for the Chain page's head): Goals whose objectives are long,
 * and a long Task title on the Chain page, on the board scenes (`scene-browser.ts`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { scene as CHAIN } from '../web/scenes/Chain.scene.mjs';
import { scene as DECIDE } from '../web/scenes/Decide.scene.mjs';
import { scene as DONE } from '../web/scenes/Done.scene.mjs';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { scene as PLAN } from '../web/scenes/Plan.scene.mjs';
import { blockedControls, longTask, longTitles, openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

/* Each page, and the head's part that stays whole while the other gives way (rule 1: the Goal's name gives way after
   秘书（主对话）; on 需要你决定 the filtered Goal gives way after the page's name; on the Chain page the line's name and
   the Goal give way before the Task's title, which goes last). */
const PAGES = [
  ['main', MAIN, '/main?goal=scene-goal', '.head-sub'], ['plan', PLAN, '/plan?goal=scene-goal', '.head-sub'],
  ['done', DONE, '/done?goal=ag2b-goal', '.head-sub'], ['decide', DECIDE, '/decide?goal=ag2b-goal', '.head-title'],
  ['chain', longTask(CHAIN, 'Independent work s7c-m1'), '/chain?goal=s7c-goal&lineProject=ag2b-collab-project'
    + '&lineSession=session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1', '.head-title'],
] as const;
const ready = (page: Page) => page.waitForFunction(() => (document.querySelector('.main .head')?.textContent ?? '').includes('遮挡一起修好'));

describe('the centre’s head with a long Goal title', () => {
  it.each(PAGES.flatMap(([name, scene, path, whole]) => ([[1024, 600], [1440, 900], [2560, 1440]] as const)
    .map(([width, height]) => [name + ' ' + width + '×' + height, scene, path, whole, width, height] as const)))(
    '%s: every head control and every pane button is where a click reaches it; one part of the title gives way first',
    async (name, scene, path, whole, width, height) => {
      const page = await openScene(browser, longTitles(scene), path, { width, height });
      await ready(page);
      /* the Chain page's right panel is a raw record's, opened from 轨迹 */
      if (!name.startsWith('chain')) expect(await page.getByRole('button', { name: '显示或隐藏右栏' }).first().isVisible()).toBe(true);
      expect(await blockedControls(page)).toEqual([]);
      /* the part that stays whole is cut only once the part that gives way is gone */
      expect(await page.evaluate((part) => {
        const words = [...document.querySelectorAll('.main .head > :is(.head-title, .head-sub)')];
        return words.some((el) => !el.matches(part) && el.clientWidth > 0)
          ? words.filter((el) => el.matches(part) && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent) : [];
      }, whole)).toEqual([]);
      await page.close();
    });

  /* review C6: a centre of 33.75rem or less leaves the quiet words out on every head whose title gives way, as the plan's */
  it.each([['main', MAIN, '/main?goal=scene-goal'], ['done', DONE, '/done?goal=ag2b-goal']] as const)(
    '%s at 1024×600: the quiet words are left out before the Goal’s name is cut', async (_name, scene, path) => {
      const page = await openScene(browser, longTitles(scene), path, { width: 1024, height: 600 });
      await ready(page);
      expect(await page.locator('.main .head > .head-sub').evaluateAll((subs) => subs.map((sub) => getComputedStyle(sub).display))).toEqual(['none']);
      await page.close();
    });
});

describe('the page frame', () => {
  it('Tab onto a card button cut off below the window does not scroll the frame away', async () => {
    /* the card opens its own 详情 with the right panel hidden (polish 121-178 第 4 包) */
    const page = await openScene(browser, DECIDE, '/decide?goal=ag2b-goal', { width: 1280, height: 600 }, { 'workbench.panel': 'hidden' });
    await page.getByRole('region', { name: '要决定' }).waitFor();
    /* the dock's own limit (rule 3) keeps the card on screen; lifted here so the card still runs past the window and
       only the frame is tested */
    await page.addStyleTag({ content: '.dock.is-limited { max-height: none; }' });
    await page.getByRole('button', { name: '详情', exact: true }).first().click();
    const last = page.locator('section.decision .dc-foot button').last();
    expect(await last.evaluate((button) => button.getBoundingClientRect().bottom)).toBeGreaterThan(600);
    await page.locator('section.decision .dc-foot button').nth(-2).focus();
    await page.keyboard.press('Tab');
    expect(await last.evaluate((button) => button === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => [document.querySelector('.kit.app')!.scrollTop, document.scrollingElement!.scrollTop])).toEqual([0, 0]);
    await page.close();
  });
});
