/**
 * Reading in Chromium (polish 121-178 第 5 包, on the board scenes, `scene-browser.ts`): the reading column's width is
 * its own (review WI-2): 40rem until its edges are dragged, kept in rem, the composer as wide as its text, code and
 * tables scrolling inside it; a centre never dragged is the column and its margins, the panes take the rest. A Run
 * step's command and the trace's summary of it are in the mono face, as a path is (review C8).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Locator, type Page } from 'playwright';
import { scene as CHAIN } from '../web/scenes/Chain.scene.mjs';
import { scene as GOALS } from '../web/scenes/Goals.scene.mjs';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import type { Scene } from '../web/helpers/scene-host.js';
import { openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

const box = async (at: Locator) => (await at.boundingBox())!;
const column = (page: Page) => page.locator('.thread .col').first();
const edge = (page: Page) => page.getByRole('separator', { name: '调整正文宽度' });
/** Where the thread shows the column's edges: the thread scrolls (to its end on Main), the edges run its whole height. */
const edgeY = async (page: Page) => (await box(page.locator('.thread').first())).y + 120;
/** A point on the column's edge: its 8px grab area lies inside the column (its padding). */
const onEdge = (col: { x: number; width: number }, edge: 'start' | 'end') => (edge === 'start' ? col.x + 3 : col.x + col.width - 3);
/** Drags the column's edge at x by dx. */
async function drag(page: Page, x: number, dx: number) {
  const y = await edgeY(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
}
/** The column's text runs inside its edges by the column's padding (kit `.col`: 2rem, 1rem in one column); the composer's column. */
async function textAndComposer(page: Page) {
  const col = await box(column(page));
  const pad = await column(page).evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  const dock = await box(page.locator('.dock-col'));
  return { text: [col.x + pad, col.x + col.width - pad], composer: [dock.x, dock.x + dock.width] };
}

/* An answer with a fenced line longer than any column and a wide table (they scroll inside the column, never out). */
const LONG = 'npm run test -- --reporter=verbose ' + 'packages/workbench/src/'.repeat(12);
const TABLE = '| 检查 | 命令 | 结果 | 说明 |\\n|---|---|---|---|\\n| ' + ['typecheck', LONG, '通过', '说明'.repeat(30)].join(' | ') + ' |';
const WIDE: Scene = { reply: (route, input, body) => {
  const reply = MAIN.reply(route, input, body);
  if (route !== 'main/read' || reply === undefined) return reply;
  return JSON.parse(JSON.stringify(reply).replace('"answer":"这个项目做一套可靠的检查链。',
    '"answer":"这个项目做一套可靠的检查链。\\n\\n```\\n' + LONG + '\\n```\\n\\n' + TABLE + '\\n\\n'));
} };

describe('the reading column (review WI-2)', () => {
  it('with the panes hidden the column is 40rem in the middle; its edges drag both sides at once, ← → move 1rem, a double click puts it back, the width stays in rem; the composer is as wide as the text', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1440, height: 900 }, { 'workbench.panel': 'hidden' });
    await column(page).waitFor();
    const centre = await box(page.locator('main.main'));
    const middle = centre.x + centre.width / 2;
    let col = await box(column(page));
    expect([col.width, col.x + col.width / 2]).toEqual([640, middle]);
    expect(await textAndComposer(page)).toEqual({ text: [col.x + 32, col.x + 608], composer: [col.x + 32, col.x + 608] });
    expect(await edge(page).count()).toBe(1); // the keyboard's one; the left edge is the pointer's only
    expect(await edge(page).getAttribute('aria-valuemax')).toBe('1120'); // untouched yet: 1440 − 232 − 88 (review C7)
    await drag(page, onEdge(col, 'end'), 50);
    col = await box(column(page));
    expect([col.width, col.x + col.width / 2]).toEqual([740, middle]);
    await drag(page, onEdge(col, 'start'), 20); // the left edge inwards: 20 off each side
    col = await box(column(page));
    expect([col.width, col.x + col.width / 2]).toEqual([700, middle]);
    expect(await edge(page).getAttribute('aria-valuenow')).toBe('700');
    const { text, composer } = await textAndComposer(page);
    expect(composer).toEqual(text);
    await page.mouse.dblclick(onEdge(col, 'end'), await edgeY(page));
    expect((await box(column(page))).width).toBe(640);
    await edge(page).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect((await box(column(page))).width).toBe(672);
    expect(await page.evaluate(() => window.localStorage.getItem('workbench.readWidth'))).toBe('42');
    await page.reload();
    await column(page).waitFor();
    expect((await box(column(page))).width).toBe(672);
    await page.close();
  });

  it('a centre never dragged is the column and its margins, the panes take the rest: 1920 wide → 728 | 960; a 30rem column → 568; its one edge widens the column and the centre with it; 1280 wide the panes keep their width and the column is min(its width, the centre), also while the centre’s divider crosses its width + 88 (W7, R-2); in one column the composer is as wide as the text (C5)', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1920, height: 1080 });
    await column(page).waitFor();
    expect([(await box(page.locator('main.main'))).width, (await box(page.locator('aside.panel'))).width]).toEqual([728, 960]);
    await page.evaluate(() => window.localStorage.setItem('workbench.readWidth', '30'));
    await page.reload();
    await column(page).waitFor();
    expect([(await box(page.locator('main.main'))).width, (await box(column(page))).width]).toEqual([568, 480]);
    expect(await edge(page).count()).toBe(1);
    const col = await box(column(page));
    await drag(page, onEdge(col, 'end'), 40);
    expect([(await box(page.locator('main.main'))).width, (await box(column(page))).width]).toEqual([608, 520]);
    expect((await box(page.locator('aside.panel'))).width).toBe(1920 - 232 - 608);
    /* 1280 wide the panes keep their 480; the centre (568) holds the 520 column with 24 of margin each side */
    await page.setViewportSize({ width: 1280, height: 800 });
    expect([(await box(page.locator('main.main'))).width, (await box(column(page))).width]).toEqual([568, 520]);
    const centre = await box(page.locator('main.main'));
    expect(await textAndComposer(page)).toEqual({ text: [centre.x + 56, centre.x + 512], composer: [centre.x + 56, centre.x + 512] });
    await page.mouse.move(centre.x + centre.width, centre.y + 200);
    await page.mouse.down();
    const seen: number[][] = [];
    for (const width of [640, 608, 607, 500]) { await page.mouse.move(centre.x + width, centre.y + 200); seen.push([(await box(page.locator('main.main'))).width, (await box(column(page))).width]); }
    expect(seen).toEqual([[640, 520], [608, 520], [607, 520], [500, 500]]);
    await page.setViewportSize({ width: 900, height: 700 }); // one column: the 520 column, text and composer 1rem inside
    const one = await box(column(page));
    expect(await textAndComposer(page)).toEqual({ text: [one.x + 16, one.x + 504], composer: [one.x + 16, one.x + 504] });
    await page.close();
  });

  it('1280 wide, nothing dragged: the column fills the centre, its edge reads the width drawn, its grab area touching neither the text nor the centre’s divider; 2px left is 2 narrower, ← 1rem (review R-2)', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1280, height: 800 });
    await column(page).waitFor();
    const centre = await box(page.locator('main.main'));
    expect([centre.width, (await box(column(page))).width, await edge(page).getAttribute('aria-valuenow')]).toEqual([568, 568, '568']);
    const seen = await page.evaluate(([right, y]) => Array.from({ length: 70 }, (_, i) => document.elementFromPoint(right - 60 + i, y))
      .map((at) => (at?.matches('.for-read') ? 'R' : at?.matches('.for-panel') ? 'C' : '.')).join(''), [centre.x + centre.width, await edgeY(page)] as const);
    expect(seen).toBe('.'.repeat(28) + 'R'.repeat(8) + '.'.repeat(20) + 'C'.repeat(8) + '.'.repeat(6)); // from 60 inside the side: the text ends at 32
    await drag(page, (await box(edge(page))).x - 3, -2);
    expect((await box(column(page))).width).toBe(566);
    await edge(page).press('ArrowLeft');
    expect((await box(column(page))).width).toBe(550);
    await edge(page).press('End'); // while the column fills the centre its top is the centre: End and a drag back reach it again
    expect((await box(column(page))).width).toBe(568);
    const [x, y] = [(await box(edge(page))).x - 3, await edgeY(page)];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 30, y, { steps: 4 });
    expect((await box(column(page))).width).toBe(538);
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.up();
    expect((await box(column(page))).width).toBe(568);
    await page.close();
  });

  it('a long fenced line and a wide table scroll inside the column, at a narrow 28rem too', async () => {
    const page = await openScene(browser, WIDE, '/main?goal=scene-goal', { width: 1440, height: 900 }, { 'workbench.readWidth': '28', 'workbench.panel': 'hidden' });
    const code = page.locator('.code-box pre').first();
    await code.waitFor();
    const col = await box(column(page));
    for (const part of [page.locator('.code-box').first(), page.locator('.md-table').first()]) {
      const at = await box(part);
      expect(at.x).toBeGreaterThanOrEqual(col.x + 32);
      expect(at.x + at.width).toBeLessThanOrEqual(col.x + col.width - 32);
      expect(await part.evaluate((el) => (el.matches('.code-box') ? el.querySelector('pre')! : el).scrollWidth
        > (el.matches('.code-box') ? el.querySelector('pre')! : el).clientWidth)).toBe(true);
    }
    expect(col.width).toBe(448);
    await page.close();
  });

  it('目标页 shares the width: a 30rem column there too', async () => {
    const page = await openScene(browser, GOALS, '/goals?goal=scene-goal', { width: 1440, height: 900 }, { 'workbench.readWidth': '30' });
    await column(page).waitFor();
    expect((await box(column(page))).width).toBe(480);
    await page.close();
  });
});

/* the line s7c-m2: its first attempt's Run ran a command */
const CHAIN_PATH = '/chain?goal=s7c-goal&lineProject=ag2b-collab-project'
  + '&lineSession=session-26a072d14b4fa4429dd50ba8335057f5163ab40c1e948c7cdac8be8eaeb73e43';
const face = (at: Locator) => at.evaluate((el) => getComputedStyle(el).fontFamily);
/** 详细 opens Main's Run blocks, so the steps are drawn without a click. */
const OPEN = { 'workbench.density': '详细' };

describe('commands in the mono face (review C8)', () => {
  it('主对话: a Run step’s command is mono like a path; the verb is not', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1440, height: 900 }, OPEN);
    const step = page.locator('.step', { has: page.locator('.step-verb', { hasText: '运行命令' }) }).first();
    await step.waitFor();
    expect(await face(step.locator('.step-obj'))).toMatch(/Mono/);
    expect(await face(step.locator('.step-verb'))).not.toMatch(/Mono/);
    await page.close();
  });

  it('执行链: the step’s command in 对话 and the same command in 轨迹’s summary are mono, a path there too; the summary’s verb is not', async () => {
    const page = await openScene(browser, CHAIN, CHAIN_PATH, { width: 1440, height: 900 });
    await page.getByRole('button', { name: /^用时 \d+ 分/ }).first().click();
    const step = page.locator('.step', { has: page.locator('.step-verb', { hasText: '运行命令' }) }).first();
    const command = step.locator('.step-obj');
    expect(await face(command)).toMatch(/Mono/);
    const text = await command.innerText();
    await page.getByRole('tab', { name: '轨迹' }).click();
    const row = page.getByRole('button', { name: new RegExp('运行命令 · ') }).first();
    expect(await face(row.getByText(text, { exact: true }))).toMatch(/Mono/);
    expect(await face(row.locator('.lg-sum > span').first())).not.toMatch(/Mono/);
    /* a path there is mono as it is in 对话 */
    const read = page.getByRole('button', { name: /读取 · src\/module\.ts/ }).first();
    expect(await face(read.getByText('src/module.ts', { exact: true }))).toMatch(/Mono/);
    await page.close();
  });
});
