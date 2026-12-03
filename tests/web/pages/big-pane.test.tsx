/**
 * 任务图 and 架构图 as the big pane (layout 121-176 “任务图、架构图”, decision 121-176) on the Main board scene. Expected
 * values come from the layout's thresholds at 字号 13 (rail 232, or 208 at ≤ 1240px; conversation 360; big pane 640;
 * the other pane 320, 480 before a drag): beside the other panes at 1920, over them at 1440, the whole page at 1100 and
 * back by itself; 字号 10 makes 1100 room enough again. A drag of the conversation stops where the big pane would be
 * under 640; widening the other panes squeezes the conversation first. Opening and closing the big pane keeps Main
 * mounted (its draft stays). Lead ruling 12-01: over the other panes the line between them drags (the big pane at least
 * 320 high, the panes under it fold below 160) and is kept; the line open in the conversation stays through all of it.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scene } from '../scenes/Main.scene.mjs';
import { scene as ARCH } from '../scenes/ArchOverview.scene.mjs';
import { scene as TASKS } from '../scenes/TaskMap.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

/* the conversation's draws, counted by a wrapper that draws the real thread (A3) */
const draws = vi.hoisted(() => ({ thread: 0 }));
vi.mock('../../../src/web/pages/Main/MainThread.js', async (load) => {
  const real = await load<typeof import('../../../src/web/pages/Main/MainThread.js')>();
  return { ...real, MainThread: (props: Parameters<typeof real.MainThread>[0]) => { draws.thread += 1; return real.MainThread(props); } };
});

const setWidth = (width: number) => act(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.dispatchEvent(new Event('resize'));
});
const open = (path: string) => renderRoute(path, sceneHost(scene).runtime());
/* the big pane's own reads the conversation's scene leaves out (the track, the architecture's observation and
   operations) as their pages' scenes answer them, so both maps draw */
const WIDE = { reply: (route: string, input?: unknown, body?: unknown) => scene.reply(route, input, body)
  ?? (route.startsWith('activity/') || route === 'tasks/timeline' ? TASKS : ARCH).reply(route, input, body) };
const shell = () => document.querySelector('.kit.app') as HTMLElement | null;
/* the big pane, once its page (a chunk of its own) has drawn its bar */
const big = async (name = '大窗格：任务图') => {
  const pane = await screen.findByRole('region', { name }, { timeout: 5000 });
  await within(pane).findByRole('banner', {}, { timeout: 5000 });
  return pane;
};
const vars = () => ['--centre-x', '--rest-w'].map((name) => shell()!.style.getPropertyValue(name));
const drag = (name: string, from: number, to: number) => {
  const line = screen.getByRole('separator', { name });
  fireEvent.pointerDown(line, { pointerId: 1, button: 0, clientX: from });
  fireEvent.pointerMove(line, { pointerId: 1, buttons: 1, clientX: to });
  fireEvent.pointerUp(line, { pointerId: 1 });
};

beforeEach(() => { window.localStorage.clear(); });
afterEach(() => { setWidth(1024); });

describe('the big pane (layout 121-176)', () => {
  it('在大窗格里打开 puts the task map beside the conversation; 放大, 还原 and 关闭 keep the draft (catches a remounted Main or a lost back link)', async () => {
    setWidth(1920);
    const { user, router } = open('/main?goal=scene-goal');
    await user.type(await screen.findByRole('textbox', { name: '发给秘书' }, { timeout: 5000 }), '先别动');
    await user.click(await screen.findByRole('link', { name: /在大窗格里打开/ }, { timeout: 5000 }));
    const pane = within(await big());
    expect(router.state.location.pathname).toBe('/tasks');
    /* 1920: 232 + 360 + 640 + 320 fits side by side; the other pane keeps 480, the conversation 1920 − 232 − 640 − 480 */
    expect(shell()).toHaveClass('has-big');
    expect(shell()).not.toHaveClass('big-stack');
    expect(vars()).toEqual(['568px', '480px']);
    expect(pane.queryByRole('link', { name: /返回工作台|回到对话/ })).toBeNull();
    await user.click(pane.getByRole('button', { name: '放大这个窗格' }));
    expect(shell()).toHaveClass('big-max');
    expect(pane.getByRole('link', { name: /回到对话/ })).toHaveAttribute('href', '/main?goal=scene-goal');
    await user.click(pane.getByRole('button', { name: '还原' }));
    expect(shell()).not.toHaveClass('big-max');
    await user.click(pane.getByRole('link', { name: '关闭大窗格' }));
    expect(router.state.location.pathname).toBe('/main');
    expect(screen.queryByRole('region', { name: '大窗格：任务图' })).toBeNull();
    expect(screen.getByRole('textbox', { name: '发给秘书' })).toHaveValue('先别动');
  });

  it('side by side → over the other panes → the whole page, and back by itself; 字号 10 makes room (catches a fixed full page or a stuck 放大)', async () => {
    setWidth(1920);
    const view = open('/tasks?goal=scene-goal');
    const pane = within(await big());
    setWidth(1440);
    /* 1440: 232 + 360 + 640 + 320 > 1440, 232 + 360 + 640 fits: stacked, the conversation 1440 − 232 − 640 */
    expect(shell()).toHaveClass('big-stack');
    expect(vars()[0]).toBe('568px');
    setWidth(1100);
    /* 1100: 208 + 360 + 640 > 1100: the whole page, with no 还原 (no room) */
    expect(shell()).toHaveClass('big-max');
    expect(pane.queryByRole('button', { name: '还原' })).toBeNull();
    expect(pane.getByRole('link', { name: /回到对话/ })).toBeInTheDocument();
    setWidth(1920);
    expect(shell()).not.toHaveClass('big-max');
    expect(shell()).not.toHaveClass('big-stack');
    view.unmount();
    /* 字号 10: 1100 is 1430 design px, 208 + 360 + 640 + 320 > 1430 ≥ 208 + 360 + 640: stacked */
    window.localStorage.setItem('workbench.fontSize', '10');
    setWidth(1100);
    open('/tasks?goal=scene-goal');
    await big();
    expect(shell()).toHaveClass('big-stack');
    expect(shell()).not.toHaveClass('big-max');
  });

  it('opened straight in a narrow window it is the whole page on its own; a wider window brings the conversation (catches Main mounted under it)', async () => {
    open('/architecture?goal=scene-goal');
    expect(await screen.findByRole('link', { name: /回到对话/ }, { timeout: 5000 })).toHaveAttribute('href', '/main?goal=scene-goal');
    expect(shell()).toBeNull();
    expect(screen.queryByRole('button', { name: /放大这个窗格|还原/ })).toBeNull();
    expect(await screen.findByRole('main', { name: '分层架构图' }, { timeout: 5000 })).toBeInTheDocument();
    setWidth(2560);
    await big('大窗格：完整架构图');
    expect(shell()).toHaveClass('has-big');
    expect(await screen.findByRole('region', { name: '分层架构图' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(await screen.findByRole('textbox', { name: '发给秘书' }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('over the other panes the line between drags, stops at 320 and is kept after a reload; the panes under it dragged below 160 fold and the big pane has the whole height (lead 12-01; catches a fixed two thirds or a pane squeezed to nothing)', async () => {
    setWidth(1440);
    let view = open('/tasks?goal=scene-goal');
    await big();
    const line = () => screen.getByRole('separator', { name: '调整大窗格和下面窗格的高度' });
    const drag = (from: number, to: number) => {
      const el = line();
      fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientY: from });
      fireEvent.pointerMove(el, { pointerId: 1, buttons: 1, clientY: to });
      fireEvent.pointerUp(el, { pointerId: 1 });
    };
    /* the frame is the window's 768 high: two thirds is 512; at most 768 − 160 */
    expect(line()).toHaveAttribute('aria-valuenow', '512');
    expect(line()).toHaveAttribute('aria-valuemax', '608');
    drag(500, 400);
    view.unmount();
    view = open('/tasks?goal=scene-goal');
    await big();
    expect(line()).toHaveAttribute('aria-valuenow', '412');
    drag(500, 300);
    expect(line()).toHaveAttribute('aria-valuenow', '320');
    drag(300, 600);
    expect(shell()).not.toHaveClass('big-stack');
    expect(shell()).toHaveClass('panes-off');
    await view.user.click(within(screen.getByRole('navigation', { name: '收起的窗格' })).getByRole('button', { name: /^窗格 1：/ }));
    expect(shell()).toHaveClass('big-stack');
    expect(line()).toHaveAttribute('aria-valuenow', '320');
  });

  it('an open line stays through 在大窗格里打开, 放大, 还原 and 关闭; the whole page’s 回到对话 carries it too (lead 12-01; catches the conversation jumping back to the secretary)', async () => {
    setWidth(1920);
    const LINE = 'goal=scene-goal&lineProject=e3w-scene&lineSession=scene-executor';
    const { user, router, unmount } = open('/main?' + LINE);
    const lineOpen = () => expect(screen.getByRole('button', { name: /回到主对话/ })).toBeInTheDocument();
    await screen.findByRole('button', { name: /回到主对话/ }, { timeout: 5000 });
    await user.click(await screen.findByRole('link', { name: /在大窗格里打开/ }, { timeout: 5000 }));
    const pane = within(await big());
    expect(router.state.location.search).toContain(LINE);
    lineOpen();
    await user.click(pane.getByRole('button', { name: '放大这个窗格' }));
    expect(pane.getByRole('link', { name: /回到对话/ })).toHaveAttribute('href', '/main?' + LINE);
    await user.click(pane.getByRole('button', { name: '还原' }));
    lineOpen();
    await user.click(pane.getByRole('link', { name: '关闭大窗格' }));
    expect(router.state.location.search).toBe('?' + LINE);
    lineOpen();
    unmount();
    setWidth(1024);
    open('/architecture?' + LINE);
    expect(await screen.findByRole('link', { name: /回到对话/ }, { timeout: 5000 })).toHaveAttribute('href', '/main?' + LINE);
  });

  it('三个并排 at 1440: the big pane goes over the two panes there is room for, not the whole page (lead 12-02; catches the whole page when a pane fewer fits)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols3');
    setWidth(1440);
    const { user } = open('/tasks?goal=scene-goal');
    await big();
    /* 1440 − 232 − 360 = 848: two panes and the strip (684) fit under the big pane, three (960) do not */
    expect(shell()).toHaveClass('big-stack');
    expect(screen.getAllByRole('region', { name: /^窗格 / })).toHaveLength(2);
    /* the line dragged down past 160 folds the third pane too: the big pane has the whole height (lead 12-01) */
    act(() => screen.getByRole('separator', { name: '调整大窗格和下面窗格的高度' }).focus());
    await user.keyboard('{End}{ArrowDown}');
    expect(shell()).toHaveClass('panes-off');
    expect(shell()).not.toHaveClass('big-stack');
  });

  it('the other pane beside the big pane dragged below 320 folds into the right strip and the drag ends (catches a pane stuck at 320 or a frame left dragging)', async () => {
    setWidth(1920);
    open('/tasks?goal=scene-goal');
    await big();
    const rest = screen.getByRole('separator', { name: '调整大窗格旁窗格的宽度' });
    /* 480 wide; 200 to the right leaves it 280 */
    fireEvent.pointerDown(rest, { pointerId: 1, button: 0, clientX: 1440 });
    fireEvent.pointerMove(rest, { pointerId: 1, buttons: 1, clientX: 1640 });
    expect(within(screen.getByRole('navigation', { name: '收起的窗格' })).getByRole('button', { name: /^窗格 1：/ })).toBeInTheDocument();
    expect(shell()).not.toHaveClass('is-dragging');
  });

  it('drags: the conversation stops where the big pane would be under 640; widening the other panes squeezes the conversation first, and is kept', async () => {
    setWidth(1920);
    const { user } = open('/tasks?goal=scene-goal');
    await big();
    const centre = screen.getByRole('separator', { name: '调整中栏宽度' });
    expect(centre).toHaveAttribute('aria-valuemax', '568');
    centre.focus();
    await user.keyboard('{ArrowLeft}');
    expect(vars()).toEqual(['552px', '480px']);
    const rest = screen.getByRole('separator', { name: '调整大窗格旁窗格的宽度' });
    rest.focus();
    await user.keyboard('{ArrowLeft}');
    expect(window.localStorage.getItem('workbench.panelWidth')).toBe('496');
    expect(vars()).toEqual(['552px', '496px']);
    /* End: the other panes as wide as leaves the big pane 640 with the conversation at 360 */
    await user.keyboard('{End}');
    await waitFor(() => expect(vars()).toEqual(['360px', '688px']));
  });

  it('回到对话 and 关闭大窗格 end 放大 and bring back a conversation folded away (route/F1, ux/F2; catches the next big pane opened 放大, or 回到对话 with no conversation)', async () => {
    setWidth(1920);
    const { user } = open('/main?goal=scene-goal');
    const toBig = async () => { await user.click(await screen.findByRole('link', { name: /在大窗格里打开/ }, { timeout: 5000 })); return within(await big()); };
    let pane = await toBig();
    drag('调整中栏宽度', 800, 400);
    expect(shell()).toHaveClass('centre-off');
    await user.click(pane.getByRole('button', { name: '放大这个窗格' }));
    await user.click(pane.getByRole('link', { name: /回到对话/ }));
    expect(shell()).not.toHaveClass('centre-off');
    pane = await toBig();
    expect(shell()).not.toHaveClass('big-max');
    drag('调整中栏宽度', 800, 400);
    await user.click(pane.getByRole('link', { name: '关闭大窗格' }));
    expect(shell()).not.toHaveClass('centre-off');
  });

  it('设置 beside the big pane comes back to it; another Goal opens a fresh big pane without the last Goal’s task, the view stays (route/F4, route/F7; catches Main with the big pane gone, or the new map on the old selection)', async () => {
    setWidth(1920);
    const { user, router } = open('/tasks?goal=scene-goal&task=scene-work-1&view=lanes');
    await big();
    expect(screen.getByRole('link', { name: '设置' })).toHaveAttribute('href', '/settings?goal=scene-goal&task=scene-work-1&view=lanes&from=tasks');
    await user.click(await screen.findByRole('button', { name: /场景目标二/ }));
    expect(router.state.location.search).toBe('?goal=scene-goal-2&view=lanes');
  });

  it('#flow= from the architecture’s big pane opens that flow in the pane beside the conversation (route/F3; catches the hash read only when Main mounts)', async () => {
    setWidth(1920);
    const { router } = open('/architecture?goal=scene-goal');
    await big('大窗格：完整架构图');
    await act(() => router.navigate('/main?goal=scene-goal#flow=f-flow-1')); // the big pane's 在工作台右栏看这条流程
    await waitFor(() => expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true'));
    expect(await screen.findByRole('button', { name: '取消选中流程' })).toBeInTheDocument();
  });

  it('the big pane’s map gives way in the pane area: its next tab shows, with no 在大窗格里打开; its own tab brings it back (polish 121-178 package 3)', async () => {
    setWidth(1920);
    const { user, router } = open('/tasks?goal=scene-goal');
    await big();
    /* broken: the pane beside the big pane draws the same task tree again, with its 在大窗格里打开 */
    await waitFor(() => expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByRole('tab', { name: '任务图' })).toHaveAttribute('aria-selected', 'false');
    await user.click(screen.getByRole('tab', { name: '任务图' }));
    expect(screen.getByRole('tab', { name: '任务图' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('link', { name: /在大窗格里打开/ })).toBeNull();
    await act(() => router.navigate('/main?goal=scene-goal'));
    expect(await screen.findByRole('link', { name: /在大窗格里打开/ })).toBeInTheDocument();
  });

  it.each([
    ['任务图', '/tasks?goal=scene-goal', '大窗格：任务图', '改重叠文件二'],
    ['架构图', '/architecture?goal=scene-goal-2', '大窗格：完整架构图', 'views.ts'],
  ])('the card head’s jump to the %s the big pane shows selects there; the pane stays on 详情 (P3b ①; catches the jump swallowed by the pane that gave way)', async (_, path, name, node) => {
    setWidth(1920);
    const { user } = renderRoute(path, sceneHost(WIDE).runtime());
    const pane = within(await big(name));
    await user.click(await screen.findByTitle('打开第一条要决定的事', {}, { timeout: 5000 }));
    await waitFor(() => expect(screen.getByRole('tab', { name: '详情' })).toHaveAttribute('aria-selected', 'true'));
    await user.click(screen.getByTitle(/ · 在(任务图里看|架构图里看重叠的文件)$/));
    expect(await pane.findByText(node, { selector: '.d-title' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '详情' })).toHaveAttribute('aria-selected', 'true');
  });

  it('the pane’s other ways in select in the big pane and leave the pane: a file’s task, a node page’s path, #flow= (P3b ①)', async () => {
    setWidth(1920);
    const { user, router } = renderRoute('/tasks?goal=scene-goal', sceneHost(WIDE).runtime());
    const tasks = within(await big());
    /* the file's row in the pane's tree (its detail's path names it too, after the tree) */
    const file = async () => (await within(document.querySelector<HTMLElement>('aside.panel')!).findAllByRole('button', { name: 'core-routes.ts' }, { timeout: 5000 }))[0]!;
    const detail = () => within(document.querySelector<HTMLElement>('aside.panel section.detail')!);
    await user.click(await file());
    await user.click(await detail().findByRole('button', { name: '改重叠文件二' }));
    expect(await tasks.findByText('改重叠文件二', { selector: '.d-title' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true');
    await act(() => router.navigate('/architecture?goal=scene-goal'));
    const arch = within(await big('大窗格：完整架构图'));
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    fireEvent.contextMenu(await file());
    const page = await screen.findByRole('tab', { name: 'core-routes.ts' });
    await user.click(detail().getByRole('button', { name: 'core-routes' }));
    expect(await arch.findByText('core-routes', { selector: '.d-title' }, { timeout: 5000 })).toBeInTheDocument();
    await act(() => router.navigate('/architecture?goal=scene-goal#flow=f-flow-1'));
    expect(await arch.findByText('流程 · 启动时核对没结束的执行', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(page).toHaveAttribute('aria-selected', 'true');
  });

  it('the pane under the task map, folded into the right strip, is named and drawn by what it showed: 架构图 (review A8, D3; catches the strip showing the task map the big pane has)', async () => {
    setWidth(1440);
    const { user } = open('/tasks?goal=scene-goal');
    await big();
    const icon = (await screen.findByRole('tab', { name: '架构图', selected: true })).querySelector('svg')!.innerHTML;
    act(() => screen.getByRole('separator', { name: '调整大窗格和下面窗格的高度' }).focus());
    await user.keyboard('{End}{ArrowDown}');
    const folded = within(screen.getByRole('navigation', { name: '收起的窗格' })).getByRole('button', { name: /^窗格 1：/ });
    expect([folded.getAttribute('aria-label'), folded.querySelector('svg')!.innerHTML]).toEqual(['窗格 1：架构图', icon]);
  });

  it('a wider window or a drag of the rail redraws the frame, not the conversation (route/F5; catches all of Main redrawn every frame)', async () => {
    setWidth(1920);
    open('/tasks?goal=scene-goal');
    await big();
    const before = draws.thread;
    expect(before).toBeGreaterThan(0);
    setWidth(1900);
    drag('调整左栏宽度', 232, 262);
    expect(shell()!.style.getPropertyValue('--rail-x')).toBe('262px');
    expect(draws.thread).toBe(before);
  });

  it('folded away, the conversation’s strip icon counts the 要决定 cards, warm, not the notice (code/F10; catches the notice counted or no count)', async () => {
    window.localStorage.setItem('workbench.railMode', 'strip');
    open('/main?goal=scene-goal');
    await screen.findAllByRole('button', { name: /需要你决定 5/ }, { timeout: 5000 });
    drag('调整中栏宽度', 800, 100);
    /* 场景目标's five 要决定 cards (main-dock), its one notice not counted, no row since the fold */
    expect((await screen.findByRole('button', { name: '主对话已收起 5' })).querySelector('.strip-n')).toHaveClass('is-warm');
  });
});
