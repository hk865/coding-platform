/**
 * What gives way when a place is short (polish 121-178 package 1, rules 1 and 4; review occ-07, 3a-5, occ-10 and the
 * MISSED tab strip), in Chromium on the board scenes: a decision card's head keeps 要决定 / 请知悉 and 1 / 4 on one line
 * beside a long path; a 320px pane folds its map tools into … and keeps its search box; a tab strip that cannot show
 * every tab lists the rest under …n; a short window folds a line's facts to one line and leaves its record 7.5rem
 * (occ-09); a long 任务书 file name wraps inside its card (review C1); the architecture's bar gives way at the Goal's
 * name only, folds its switches into … when narrow and keeps its level whole (review C2, A6, A7); a folded line keeps
 * its state and attempt beside a long task name (review A3).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { scene as ARCH } from '../web/scenes/ArchOverview.scene.mjs';
import { scene as DECIDE } from '../web/scenes/Decide.scene.mjs';
import { scene as MAIN } from '../web/scenes/Main.scene.mjs';
import { scene as MEMBER } from '../web/scenes/Member.scene.mjs';
import { scene as PLAN } from '../web/scenes/Plan.scene.mjs';
import { scene as TASKMAP } from '../web/scenes/TaskMap.scene.mjs';
import { LONG_TASK, longTask, longTaskbook, longTitles, openScene } from './scene-browser.js';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

describe('what gives way', () => {
  it('a decision card’s head beside a long path: its level and place stay on one line', async () => {
    const page = await openScene(browser, longTitles(DECIDE), '/decide?goal=ag2b-goal', { width: 1024, height: 600 });
    await page.locator('section.decision .dc-head').waitFor();
    expect(await page.locator('section.decision .dc-head > :is(.lvl, .pos)').evaluateAll((els) => els.filter((el) =>
      el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5).map((el) => el.textContent))).toEqual([]);
    await page.close();
  });

  it('a long 任务书 file name at 1024×600 wraps: a plan candidate card’s body and the plan page do not scroll sideways', async () => {
    /* the card's own 详情, with the right panel hidden (polish 121-178 第 4 包; the pane's is measured in detail.e2e) */
    const decide = await openScene(browser, longTaskbook(DECIDE), '/decide?goal=ag2b-goal', { width: 1024, height: 600 }, { 'workbench.panel': 'hidden' });
    await decide.getByRole('button', { name: /^改计划/ }).first().click();
    await decide.locator('section.decision').getByRole('button', { name: '详情' }).click();
    await decide.locator('.dc-body .d-file').waitFor();
    expect(await decide.locator('.dc-body').evaluate((body) => body.scrollWidth - body.clientWidth)).toBe(0);
    await decide.close();
    const plan = await openScene(browser, longTaskbook(PLAN), '/plan?goal=scene-goal', { width: 1024, height: 600 });
    await plan.locator('.opt-kv .d-file').first().waitFor();
    expect(await plan.locator('.main .thread').evaluate((thread) => thread.scrollWidth - thread.clientWidth)).toBe(0);
    await plan.close();
  });

  /* 1440×900: the big pane beside the conversation (639px); 1024×600, 900×700: the whole page; three levels deep (UI / views) */
  it.each([[1024, 600, ''], [1024, 600, '&level=src/ui/views'], [1440, 900, ''], [1440, 900, '&level=src/ui/views'], [2560, 1440, '&level=src/ui/views'],
    [900, 700, '']] as const)(
    'the architecture’s bar at %i×%i%s with a long Goal: the level is whole, the search keeps 6rem, every control is where a click reaches it; the whole page names its Goal',
    async (width, height, level) => {
      const page = await openScene(browser, longTitles(ARCH), '/architecture?goal=arch-goal' + level, { width, height });
      await page.locator('.ov-bar .crumbs .c.is-on').waitFor();
      expect(await page.locator('.ov-bar').evaluate((bar) => {
        const on = bar.querySelector('.crumbs .c.is-on')!;
        const blocked = [...bar.querySelectorAll('button, a, input')].filter((el) => {
          const r = el.getBoundingClientRect();
          const at = r.width === 0 ? el : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.right > bar.getBoundingClientRect().right + 0.5 || at === null || !el.contains(at);
        });
        return [on.scrollWidth <= on.clientWidth && on.getBoundingClientRect().right <= on.parentElement!.getBoundingClientRect().right + 0.5,
          bar.querySelector('.ov-search')!.getBoundingClientRect().width >= 96, blocked.map((el) => el.getAttribute('aria-label') ?? el.textContent),
          /* review rl-4: only beside the conversation (a big pane, whose head and rail name it) may the Goal's name leave */
          bar.closest('.big-pane') !== null || [...bar.querySelectorAll('.ov-goal')].some((goal) => goal.getBoundingClientRect().width > 0 && goal.getAttribute('title') === goal.textContent)];
      })).toEqual([true, true, [], true]);
      await page.close();
    });

  it('the task map’s bar with a long Goal at 1024×600: the Goal’s name gives way, 任务图 stays whole', async () => {
    const page = await openScene(browser, longTitles(TASKMAP), '/tasks?goal=g1', { width: 1024, height: 600 });
    const title = page.locator('.tm-bar > .head-title');
    await page.locator('.dg-node').first().waitFor();
    expect(await title.evaluate((el) => [el.textContent, el.scrollWidth <= el.clientWidth])).toEqual(['任务图', true]);
    await page.close();
  });

  it('a 320px pane: 图例 and the rest fold into …, the search box keeps 6rem', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1440, height: 900 }, { 'workbench.paneLayout': 'cols2' });
    const tools = page.locator('.pane .ptools').first();
    await tools.waitFor();
    expect(await tools.getByRole('button', { name: '图例' }).isVisible()).toBe(false);
    expect((await tools.locator('.search').boundingBox())!.width).toBeGreaterThanOrEqual(96);
    await tools.getByRole('button', { name: '更多工具' }).click();
    /* 图例 is a switch of its own, not one choice among the menu's (review A9) */
    await page.getByRole('menu', { name: '地图工具' }).getByRole('menuitemcheckbox', { name: '图例' }).click();
    expect(await page.locator('.pane .legend').count()).toBeGreaterThan(0);
    await page.close();
  });

  it('the member page at 1024×600: the facts fold to one line, the record keeps 7.5rem; 展开 brings the facts back', async () => {
    const page = await openScene(browser, longTask(MEMBER, 'Independent work s7c-m1'), '/member?goal=s7c-goal&lineProject=ag2b-collab-project'
      + '&lineSession=session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1', { width: 1024, height: 600 });
    const facts = page.getByRole('region', { name: '工作线信息与控制' });
    await facts.locator('.lv-task').waitFor();
    expect((await facts.boundingBox())!.height).toBeLessThan(48);
    /* review A3: with a long task name only the name gives way (…, whole on hover); the state and the attempt stay whole */
    expect(await facts.evaluate((box, long) => {
      const [state, , tries] = [...box.querySelectorAll('.lv-f.is-sum')];
      const name = [...box.querySelectorAll('.lv-task *')].find((el) => el.textContent === long)!;
      return [state!.scrollWidth <= state!.clientWidth, tries!.getBoundingClientRect().right <= box.querySelector('.lv-facts')!.getBoundingClientRect().right + 0.5,
        name.scrollWidth > name.clientWidth && getComputedStyle(name).textOverflow === 'ellipsis', box.querySelector('.lv-task')!.getAttribute('title')!.startsWith(long)];
    }, LONG_TASK)).toEqual([true, true, true, true]);
    expect((await page.locator('.thread.lv-thread').boundingBox())!.height).toBeGreaterThanOrEqual(120);
    await page.getByRole('button', { name: '展开工作线信息' }).click();
    expect(await facts.getByText('状态', { exact: true }).isVisible()).toBe(true);
    await page.close();
  });

  it('a tab strip short of room lists the hidden tabs under …n; picking one opens it', async () => {
    const page = await openScene(browser, MAIN, '/main?goal=scene-goal', { width: 1024, height: 768 });
    /* tabs not open are their icons alone in a pane this narrow (polish 121-178 第 5 包): it takes six more to run short */
    for (let opened = 0; opened < 6; opened += 1) {
      await page.getByRole('button', { name: '新建页签' }).click();
      await page.getByRole('menu', { name: '新建页签' }).getByRole('menuitem').filter({ hasNotText: '已打开' }).first().click();
    }
    const rest = page.getByRole('button', { name: /^还有 \d+ 个页签$/ });
    await rest.click();
    const rows = page.getByRole('menu', { name: /^还有 \d+ 个页签$/ }).getByRole('menuitem');
    expect(await rows.count()).toBeGreaterThan(0);
    const name = (await rows.first().textContent())!;
    await rows.first().click();
    /* exact: a tab under the open one is listed too, and 命令 is a part of 命令 2 */
    expect(await page.getByRole('tab', { name, exact: true }).getAttribute('aria-selected')).toBe('true');
    await page.close();
  });

  it('1920×1080, three panes side by side: a long-named node page moved to pane 3 stays drawn, its name cut, its × a Tab away; …n lists the others (review R-1)', async () => {
    const page = await openScene(browser, longTask(MAIN, '改重叠文件一'), '/main?goal=scene-goal', { width: 1920, height: 1080 }, { 'workbench.paneLayout': 'cols3' });
    const panes = page.locator('.panes > .pane');
    await panes.first().getByRole('button', { name: new RegExp('^' + LONG_TASK) }).click({ button: 'right' });
    await panes.first().getByRole('button', { name: '新建或移动页签' }).click();
    await page.getByRole('menuitem', { name: /移到窗格 3$/ }).click();
    const open = panes.nth(2).getByRole('tab', { name: LONG_TASK, includeHidden: true });
    expect(await open.evaluate((name) => [name.closest('[data-tab]')!, name.closest('[data-tab]')!.querySelector('.x')!].map((el) => { // the tab, its ×
      const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }))).toEqual([true, true]);
    await open.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toMatch(new RegExp('^关闭 .*' + LONG_TASK + '$'));
    await panes.nth(2).getByRole('button', { name: '还有 3 个页签' }).click();
    expect(await page.getByRole('menu', { name: '还有 3 个页签' }).getByRole('menuitem').allInnerTexts()).toEqual(['文件', '命令', 'Diff']);
    await page.close();
  });
});
