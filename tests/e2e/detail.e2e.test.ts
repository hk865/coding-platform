/**
 * A decision card's 详情 (polish 121-178 第 4 包) in Chromium on the Decide scene's plan candidate: beside the page it is
 * the pane's 详情 tab, at the fixed breakpoints (rule 7); with the right panel hidden, or in one column (≤ 960px), it
 * opens in the card, whose buttons can still be brought into the window. Either way a label as long as 会装上的检查
 * keeps one line (MISSED 标签列太窄).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { scene as DECIDE } from '../web/scenes/Decide.scene.mjs';
import { longTaskbook, longTitles, openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const openCandidate = async (page: Page) => {
  await page.getByRole('region', { name: '要决定' }).waitFor();
  await page.locator('.dq .row', { hasText: '改计划' }).first().click();
};
/** Each label of the 详情 that runs past one line (its words' line boxes; the label's own box is as tall as its row). */
const wrapped = (detail: Locator) => detail.locator('dt').evaluateAll((labels) => labels.filter((label) => {
  const words = document.createRange(); words.selectNodeContents(label); return new Set([...words.getClientRects()].map((r) => r.top)).size > 1;
}).map((label) => label.textContent));

describe('the 详情 of a decision card', () => {
  it.each([[1024, 600, 13], [1280, 768, 13], [1440, 900, 13], [1440, 900, 10], [1920, 1080, 13], [2560, 1440, 10]] as const)(
    '%i×%i at 字号 %i: the pane shows it, every label on one line, a long 任务书 name wrapped', async (width, height, font) => {
      const page = await openScene(browser, longTaskbook(longTitles(DECIDE)), '/decide', { width, height }, font === 13 ? {} : { 'workbench.fontSize': String(font) });
      await openCandidate(page);
      const detail = page.getByRole('region', { name: '决定卡详情' });
      await detail.getByText('会装上的检查').waitFor();
      expect([await page.getByRole('tab', { name: '详情' }).getAttribute('aria-selected'), await wrapped(detail),
        await detail.evaluate((el) => el.scrollWidth - el.clientWidth)]).toEqual(['true', [], 0]);
      await page.close();
    });

  it('2560×1440: the pane is wide, the 详情’s rows stop at the reading column’s 40rem (review D4; catches a row as wide as the pane)', async () => {
    const page = await openScene(browser, DECIDE, '/decide', { width: 2560, height: 1440 });
    await openCandidate(page);
    const detail = page.getByRole('region', { name: '决定卡详情' });
    await detail.getByText('会装上的检查').waitFor();
    expect(await detail.evaluate((el) => [el.clientWidth > 1000, Math.max(...[...el.children].map((part) => part.getBoundingClientRect().width))])).toEqual([true, 640]);
    await page.close();
  });

  /* at 1024×600 the tabs not open are their icons alone (polish 121-178 第 5 包) and all six fit; the 480 pane at 1280
     has their names, and the open 详情 sticks to the strip's end over 命令 and Diff */
  it('1280×768: the tab the open 详情 sits over is listed under …n, and opens from there', async () => {
    const page = await openScene(browser, DECIDE, '/decide', { width: 1280, height: 768 });
    await page.getByRole('tab', { name: '详情' }).waitFor();
    await page.getByRole('button', { name: '还有 2 个页签' }).click();
    await page.getByRole('menuitem', { name: 'Diff' }).click();
    expect(await page.getByRole('tab', { name: 'Diff' }).getAttribute('aria-selected')).toBe('true');
    await page.close();
  });

  it.each([[1280, 768], [1440, 900]] as const)(
    '%i×%i, a card open: a tab listed under …n is not drawn half and takes no Tab; every tab drawn owns its middle (review D2)', async (width, height) => {
      const page = await openScene(browser, DECIDE, '/decide', { width, height });
      await page.getByRole('button', { name: '还有 2 个页签' }).waitFor();
      expect(await page.locator('.pt-list [data-tab]').evaluateAll((tabs) => tabs.filter((tab) => getComputedStyle(tab).visibility === 'visible')
        .map((tab) => { const r = tab.getBoundingClientRect(); return [tab.dataset['tab'], tab.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))]; })))
        .toEqual([['task', true], ['arch', true], ['files', true], ['card', true]]);
      const focusedTab = () => page.evaluate(() => document.activeElement?.closest<HTMLElement>('[data-tab]')?.dataset['tab'] ?? null);
      const walked = new Set<string>();
      await page.getByRole('tab', { name: '任务图' }).focus();
      for (let tab = await focusedTab(); tab !== null; tab = await focusedTab()) { walked.add(tab); await page.keyboard.press('Tab'); }
      expect([...walked]).toEqual(['task', 'arch', 'files', 'card']);
      await page.close();
    });

  it.each([[1280, 600, { 'workbench.panel': 'hidden' }], [900, 700, {}]] as const)(
    '%i×%i with the panes away: the card opens it in place; its labels keep one line, the Goal’s long text folds, and its buttons can be brought into the window', async (width, height, prefs) => {
      const page = await openScene(browser, longTitles(DECIDE), '/decide', { width, height }, prefs);
      await openCandidate(page);
      const card = page.locator('section.decision');
      await card.getByRole('button', { name: '详情' }).click();
      const detail = card.getByRole('group', { name: '详情' });
      await detail.getByText('会装上的检查').waitFor();
      expect(await wrapped(detail)).toEqual([]);
      /* the Goal's whole text runs past four lines here: folded with 展开 (W9) */
      expect(await detail.locator('dd', { hasText: '完成标准' }).getByRole('button', { name: '展开' }).count()).toBe(1);
      const buttons = card.locator('.dc-foot button');
      await buttons.last().scrollIntoViewIfNeeded();
      expect(await buttons.evaluateAll((els) => els.filter((el) => {
        const r = el.getBoundingClientRect(); return r.top < 0 || r.bottom > window.innerHeight;
      }).map((el) => el.textContent))).toEqual([]);
      await page.close();
    });
});
