/**
 * The pane area (layout 121-176, docs/refactor/design/frontend-2026-11/layout.md “窗格区”, Panes/README.md “规则”) in a
 * shell with a rail, on a scene Host with one changed file and one installed check. Expected values come from the
 * layout's rules: six layouts chosen at the area's top and kept; with two panes the maps sit in the first and 文件 /
 * 命令 / Diff in the second; a page's open goes into the pane last clicked; a pane below 320 wide or 160 high (13px; the
 * height lead ruling 12-01) folds into the right strip as its open tab's icon with what that tab has waiting, and the
 * layout steps down a cell; the area is at least
 * its columns of 320 wide, and a window without room for them draws the pane used longest ago fewer, kept on the right
 * strip but not folded until a fold by hand takes it along (lead 12-02). Sizes: the area measures 960 × 720, the window
 * and the shell 1440 (rail 232).
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import { AppShell, usePanel } from '../../../src/web/components/AppShell/index.js';
import { AuxPanelContainer, useAuxState, type AuxState } from '../../../src/web/components/AuxPanel/index.js';
import { sceneHost } from '../helpers/scene-host.js';

const scope = { projectId: 'p1', workspaceId: 'w1' };
const ready = (value: unknown) => ({ status: 'ready', value });
const TM = 'src/core/task-machine.ts';

function hostOf() {
  return sceneHost({
    reply(route, input) {
      const i = (input ?? {}) as { version?: { kind: string } };
      if (route === 'bootstrap') return { workspaces: [{ scope, name: 'w', workspaceRevision: 1, commandsAllowed: true }], review: null, execution: {} };
      if (route === 'files/list') return ready({ paths: [TM, 'README.md'], partial: false });
      if (route === 'files/uncommitted') return ready({ repository: 'git', head: 'h1', files: [{ path: TM, state: 'uncommitted', lines: { added: 3, deleted: 1 } }] });
      if (route === 'files/read') {
        const content = i.version?.kind === 'git' ? 'a\nb\nc\n' : 'a\nB\nc\nd\n';
        return ready({ path: TM, content, digest: 'd1', digestBasis: 'raw_bytes', sizeBytes: content.length, readAt: '2026-12-01T06:00:00.000Z' });
      }
      if (route === 'verification/installed-checks') return ready({ checks: [{ checkId: 'typecheck', command: 'npm run typecheck', cwd: '.', timeoutMs: 60000 }] });
      if (route === 'commands/start') return ready({ commandId: 'c1' });
      if (route === 'commands/read') {
        return ready({ state: 'running', stdout: '', stderr: '', outputTruncated: false, exitCode: null, signal: null, timedOut: false, cancelled: false, error: null, executionMs: null });
      }
      return undefined;
    },
  });
}

/** Main's frame: a rail, the conversation, and the panes, whose 任务图 has a path that opens its file page. */
function Panes({ aux }: { aux: AuxState }) {
  const panel = usePanel();
  if (!panel.shown) return null;
  return (
    <AuxPanelContainer aux={aux} scope={scope} panel={panel} quotes={null}
      content={(key) => (key === 'task' ? {
        map: <><button type="button" onClick={() => aux.openFile(TM)}>任务图上的 task-machine.ts</button><input aria-label="查找节点" /></>,
      } : key === 'arch' ? { map: <p>架构图内容</p> } : {})} />
  );
}
/** Main's frame, or with `goals` the frame without a rail whose one divider sets the panel (Goals). */
function Page({ goals }: { goals: boolean }) {
  const aux = useAuxState();
  return <AppShell page={goals ? 'goals' : 'main'} panes={{ recent: aux.panes.recent }} panelLabel="辅助区"
    rail={goals ? undefined : <span>左栏</span>} panel={<Panes aux={aux} />}
    centre={<button type="button" onClick={() => aux.openFile('README.md')}>对话里的 README.md</button>} />;
}

function mount(goals = false) {
  const host = hostOf();
  const view = render(<ApiProvider runtime={host.runtime()}><Page goals={goals} /></ApiProvider>);
  const root = () => view.container.querySelector('.kit') as HTMLElement;
  const grid = () => view.container.querySelector('.panes') as HTMLElement;
  return { ...view, host, root, grid, user: userEvent.setup() };
}
const setWidth = (width: number) => act(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.dispatchEvent(new Event('resize'));
});
const choose = async (user: ReturnType<typeof userEvent.setup>, from: string, to: string) => {
  await user.click(screen.getByRole('button', { name: '窗格布局：' + from }));
  await user.click(screen.getByRole('menuitemradio', { name: to }));
};
const centreDivider = () => screen.getByRole('separator', { name: '调整中栏宽度' });
/** A mouse drag of a divider from one x to another in one move. */
const drag = async (user: ReturnType<typeof userEvent.setup>, divider: () => HTMLElement, from: number, to: number) => {
  await user.pointer({ keys: '[MouseLeft>]', target: divider(), coords: { clientX: from } });
  await user.pointer({ target: divider(), coords: { clientX: to } });
  await user.pointer({ keys: '[/MouseLeft]', target: divider(), coords: { clientX: to } });
};
const pane = (n: number) => screen.getByRole('region', { name: '窗格 ' + String(n) });
const tabsIn = (el: HTMLElement) => within(el).getAllByRole('tab').map((tab) => tab.textContent);
const strip = () => screen.queryByRole('navigation', { name: '收起的窗格' });
const press = async (user: ReturnType<typeof userEvent.setup>, divider: HTMLElement, key: string, until: () => unknown) => {
  act(() => divider.focus());
  for (let step = 0; step < 8 && !until(); step += 1) await user.keyboard('{Shift>}{' + key + '}{/Shift}');
};

beforeEach(() => {
  window.localStorage.clear();
  setWidth(1440);
  vi.restoreAllMocks();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('panes') ? 960 : 0;
  });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('panes') ? 720 : 0;
  });
});
afterEach(() => { setWidth(1024); });

describe('the pane area (layout 121-176)', () => {
  it('六种布局 at the area’s top, kept after a reload; two side by side start at 2 × 320 at 1440 (up to 2 × 480 on a wider window) with the maps in 窗格 1 and 文件/命令/Diff in 窗格 2 (catches a layout not kept or tabs lost between panes)', async () => {
    const first = mount();
    expect(screen.queryByRole('region', { name: '窗格 1' })).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['任务图', '架构图', '文件', '命令', 'Diff']);
    await first.user.click(screen.getByRole('button', { name: '窗格布局：一个' }));
    expect(screen.getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual(['一个', '两个并排', '两个叠放', '左一右二', '三个并排', '上二下一']);
    await first.user.click(screen.getByRole('menuitemradio', { name: '两个并排' }));
    expect(tabsIn(pane(1))).toEqual(['任务图', '架构图']);
    expect(tabsIn(pane(2))).toEqual(['文件', '命令', 'Diff']);
    expect(within(pane(2)).getByRole('button', { name: '窗格布局：两个并排' })).toBeInTheDocument();
    expect(within(pane(1)).queryByRole('button', { name: '隐藏右栏' })).toBeNull();
    expect(first.root().style.getPropertyValue('--panel-w')).toBe('clamp(40rem, calc(100% - var(--rail-w, 14.5rem) - 45.5rem), 60rem)');
    expect(screen.getByRole('separator', { name: '调整中栏宽度' })).toHaveAttribute('aria-valuemax', '568');
    expect(screen.getByRole('separator', { name: '调整中栏宽度' })).toHaveAttribute('aria-valuenow', '568');
    first.unmount();
    /* three side by side need 3 × 320 beside the rail and the conversation at 360: 1920 has the room */
    setWidth(1920);
    const again = mount();
    expect(tabsIn(pane(2))).toEqual(['文件', '命令', 'Diff']);
    await again.user.click(screen.getByRole('button', { name: '窗格布局：两个并排' }));
    await again.user.click(screen.getByRole('menuitemradio', { name: '三个并排' }));
    expect([1, 2, 3].map((n) => tabsIn(pane(n)))).toEqual([['任务图'], ['架构图'], ['文件', '命令', 'Diff']]);
  });

  it('a page’s open, from a pane or the conversation, goes into the pane last clicked; a tab drags to another pane or moves with 把「X」移到窗格 n; 关闭窗格 joins its tabs to the first, whose tab takes the focus (catches a tab opened, moved or closed into the wrong pane, or the focus dropped)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols2');
    const { user } = mount();
    await user.click(within(pane(1)).getByRole('button', { name: '任务图上的 task-machine.ts' }));
    expect(tabsIn(pane(1))).toEqual(['任务图', '架构图', 'task-machine.ts']);
    expect(within(pane(1)).getByRole('tab', { name: 'task-machine.ts' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.dragStart(within(pane(2)).getByRole('tab', { name: 'Diff' }).parentElement!);
    fireEvent.dragOver(pane(1));
    expect(pane(1)).toHaveClass('is-drop');
    fireEvent.drop(pane(1));
    expect(tabsIn(pane(1))).toEqual(['任务图', '架构图', 'Diff', 'task-machine.ts']);
    expect(tabsIn(pane(2))).toEqual(['文件', '命令']);
    await user.click(within(pane(2)).getByRole('button', { name: '新建或移动页签' }));
    await user.click(screen.getByRole('menuitem', { name: '把「文件」移到窗格 1' }));
    expect(tabsIn(pane(2))).toEqual(['命令']);
    expect(within(pane(1)).getByRole('tab', { name: '文件' })).toHaveAttribute('aria-selected', 'true');
    await user.click(pane(2));
    await user.click(screen.getByRole('button', { name: '对话里的 README.md' }));
    expect(tabsIn(pane(2))).toEqual(['命令', 'README.md']);
    await user.click(within(pane(1)).getByRole('button', { name: '关闭窗格 1' }));
    expect(screen.queryByRole('region', { name: '窗格 1' })).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['任务图', '架构图', '文件', '命令', 'Diff', 'task-machine.ts', 'README.md']);
    expect(screen.getByRole('tab', { selected: true })).toHaveFocus();
    expect(window.localStorage.getItem('workbench.paneLayout')).toBeNull();
  });

  it('a divider drag keeps its split; below 320 that pane folds into the right strip as its tab’s icon, and a click brings it back (catches a pane that vanishes or a split not kept)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols2');
    const { user, grid } = mount();
    const divider = screen.getByRole('separator', { name: '调整窗格 1和窗格 2的宽度' });
    await user.pointer({ keys: '[MouseLeft>]', target: divider, coords: { clientX: 700 } });
    await user.pointer({ target: divider, coords: { clientX: 620 } });
    await user.pointer({ keys: '[/MouseLeft]', target: divider, coords: { clientX: 620 } });
    expect(grid().style.gridTemplateColumns).toBe('minmax(0px, 0.4167fr) 0px minmax(0px, 0.5833fr)');
    expect(JSON.parse(window.localStorage.getItem('workbench.paneSplits')!)).toEqual({ cols2: [0.4167] });
    await press(user, divider, 'ArrowLeft', strip);
    const folded = within(strip()!).getByRole('button', { name: '窗格 1：任务图' });
    expect(folded).toHaveFocus();
    expect(folded.querySelector('svg path')).toBeInTheDocument();
    expect(window.localStorage.getItem('workbench.paneFolds')).toBe('0');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['文件', '命令', 'Diff']);
    await user.click(folded);
    expect(tabsIn(pane(1))).toEqual(['任务图', '架构图']);
    expect(within(pane(1)).getByRole('tab', { name: '任务图' })).toHaveFocus();
    expect(strip()).toBeNull();
  });

  it('两个叠放: the lower pane dragged to 170 high stays, below 160 it folds into the right strip, and a click brings it back (catches the width’s 320 used for heights, lead 12-01)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'rows2');
    const { user } = mount();
    const divider = screen.getByRole('separator', { name: '调整窗格 1和窗格 2的高度' });
    /* the area is 720 high: the line at 360; 190 down leaves the lower pane 170, 210 down leaves it 150 */
    fireEvent.pointerDown(divider, { pointerId: 1, button: 0, clientY: 400 });
    fireEvent.pointerMove(divider, { pointerId: 1, buttons: 1, clientY: 590 });
    expect(strip()).toBeNull();
    fireEvent.pointerMove(divider, { pointerId: 1, buttons: 1, clientY: 610 });
    const folded = within(strip()!).getByRole('button', { name: '窗格 2：文件' });
    await user.click(folded);
    expect(tabsIn(pane(2))).toEqual(['文件', '命令', 'Diff']);
    expect(strip()).toBeNull();
  });

  it('a fold steps the layout down a cell: 左一右二 without its left pane stacks the other two, 上二下一 without its bottom one puts the two side by side (catches a layout left with a hole)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'l1r2');
    const { user, grid } = mount();
    await press(user, screen.getByRole('separator', { name: '调整窗格 1和窗格 2、窗格 3的宽度' }), 'ArrowLeft', strip);
    expect(grid().style.gridTemplateAreas).toBe('"a" "h" "b"');
    expect([2, 3].map((n) => tabsIn(pane(n)))).toEqual([['架构图'], ['文件', '命令', 'Diff']]);
    await user.click(screen.getByRole('button', { name: '窗格布局：左一右二' }));
    await user.click(screen.getByRole('menuitemradio', { name: '上二下一' }));
    expect(strip()).toBeNull();
    await press(user, screen.getByRole('separator', { name: '调整窗格 1、窗格 2和窗格 3的高度' }), 'ArrowDown', strip);
    expect(grid().style.gridTemplateAreas).toBe('"a v b"');
    expect(within(strip()!).getByRole('button', { name: '窗格 3：文件' })).toBeInTheDocument();
  });

  it('a folded Diff counts its changed files and a folded 命令 its running commands, from the reads already made (catches a strip that reads again or counts nothing)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols2');
    const { user, host } = mount();
    const divider = () => screen.getByRole('separator', { name: '调整窗格 1和窗格 2的宽度' });
    await user.click(within(pane(2)).getByRole('tab', { name: 'Diff' }));
    await within(pane(2)).findByText('@@ -1,3 +1,4 @@');
    const reads = host.calls.length;
    await press(user, divider(), 'ArrowRight', strip);
    expect(within(strip()!).getByRole('button', { name: '窗格 2：Diff 1' })).toBeInTheDocument();
    expect(host.calls).toHaveLength(reads);
    await user.click(within(strip()!).getByRole('button', { name: '窗格 2：Diff 1' }));
    await user.click(within(pane(2)).getByRole('tab', { name: '命令' }));
    await user.click(await within(pane(2)).findByRole('button', { name: '运行' }));
    await within(pane(2)).findByText('运行中 · 输出在结束后显示');
    await press(user, divider(), 'ArrowRight', strip);
    expect(within(strip()!).getByRole('button', { name: '窗格 2：命令 1' })).toBeInTheDocument();
  });

  it('the conversation’s divider stops at the panes’ smallest width (1440 − 232 − 320); → there folds the pane and the panel is the strip alone until a click (catches a pane squeezed below 320 or no way back)', async () => {
    const { user, root } = mount();
    const centre = screen.getByRole('separator', { name: '调整中栏宽度' });
    expect(centre).toHaveAttribute('aria-valuemax', '888');
    act(() => centre.focus());
    await user.keyboard('{End}{ArrowRight}');
    expect(root()).toHaveClass('panes-off');
    expect(screen.queryByRole('tablist')).toBeNull();
    /* the divider moves nothing now: unread and out of the tab order; the focus is on the pane's icon (lead 12-02) */
    expect(screen.queryByRole('separator', { name: '调整中栏宽度' })).toBeNull();
    expect(within(strip()!).getByRole('button', { name: '窗格 1：任务图' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: '对话里的 README.md' })).toHaveFocus();
    await user.click(within(strip()!).getByRole('button', { name: '窗格 1：任务图' }));
    expect(root()).not.toHaveClass('panes-off');
    expect(screen.getByRole('separator', { name: '调整中栏宽度' })).toHaveAttribute('aria-valuenow', '888');
  });

  it('三个并排 at 1440 draws two and keeps the third on the right strip, not folded; its icon swaps it in for the other; 1920 brings all three; the dragged conversation keeps 360 and steps from there (lead 12-02; catches panes under 320 or a conversation squeezed below 360)', async () => {
    const { user } = mount();
    act(() => centreDivider().focus());
    await user.keyboard('{ArrowRight}');
    await choose(user, '一个', '三个并排');
    /* 1440 − 232 − 360 = 848 < 3 × 320: two and the strip, 2 × 320 + 44 = 684; the conversation at most 1440 − 232 − 684 */
    expect([1, 2].map((n) => tabsIn(pane(n)))).toEqual([['任务图'], ['架构图']]);
    expect(within(strip()!).getAllByRole('button').map((icon) => icon.getAttribute('aria-label'))).toEqual(['窗格 3：文件']);
    act(() => within(strip()!).getByRole('button', { name: '窗格 3：文件' }).focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('窗格 3：文件、命令、Diff。窗口放不下，点一下换进来');
    expect(window.localStorage.getItem('workbench.paneFolds')).toBeNull();
    expect(centreDivider()).toHaveAttribute('aria-valuemax', '524');
    expect(centreDivider()).toHaveAttribute('aria-valuenow', '524');
    await user.click(within(strip()!).getByRole('button', { name: '窗格 3：文件' }));
    expect([1, 3].map((n) => tabsIn(pane(n)))).toEqual([['任务图'], ['文件', '命令', 'Diff']]);
    await user.click(pane(1));
    expect([1, 3].map((n) => tabsIn(pane(n)))).toEqual([['任务图'], ['文件', '命令', 'Diff']]);
    expect(within(strip()!).getByRole('button', { name: '窗格 2：架构图' })).toBeInTheDocument();
    act(() => centreDivider().focus());
    await user.keyboard('{ArrowLeft}');
    expect(window.localStorage.getItem('workbench.centreWidth')).toBe('508');
    setWidth(1920);
    expect([1, 2, 3].map((n) => tabsIn(pane(n)))).toEqual([['任务图'], ['架构图'], ['文件', '命令', 'Diff']]);
    expect(strip()).toBeNull();
  });

  it('三个并排 at 1440: End and → on the conversation’s divider fold 窗格 1 and the pane without room, one pane is left and the conversation widens (lead 12-02; catches a fold that only swaps a pane in)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols3');
    const { user } = mount();
    act(() => centreDivider().focus());
    await user.keyboard('{End}{ArrowRight}{ArrowRight}');
    /* 窗格 2 and the strip, 320 + 44: the conversation 524 + 16, up to 1440 − 232 − 364 */
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['架构图']);
    expect(centreDivider()).toHaveAttribute('aria-valuenow', '540');
    expect(centreDivider()).toHaveAttribute('aria-valuemax', '844');
  });

  it('a conversation kept wider than 两个并排 leaves it drags from the width drawn: 10px to the left narrows it and folds nothing (catches a pane folded by a drag the other way)', async () => {
    const { user } = mount();
    act(() => centreDivider().focus());
    await user.keyboard('{ArrowRight}');
    await choose(user, '一个', '两个并排');
    /* 744 kept, drawn at 1440 − 232 − 640 = 568 */
    await drag(user, centreDivider, 800, 790);
    expect(strip()).toBeNull();
    expect(window.localStorage.getItem('workbench.centreWidth')).toBe('558');
  });

  it('the folded conversation comes back with → or a drag out past the panes’ edge, and folds no pane (catches the pane folded instead)', async () => {
    const { user, root } = mount();
    act(() => centreDivider().focus());
    await user.keyboard('{End}');
    /* 888 less 620 is below 360; out again from nothing, 1000 is past 888 */
    await drag(user, centreDivider, 1120, 500);
    expect(root()).toHaveClass('centre-off');
    act(() => centreDivider().focus());
    await user.keyboard('{ArrowRight}');
    expect(root()).not.toHaveClass('centre-off');
    expect(root()).not.toHaveClass('panes-off');
    await drag(user, centreDivider, 1120, 500);
    await drag(user, centreDivider, 300, 1300);
    expect(root()).not.toHaveClass('centre-off');
    expect(root()).not.toHaveClass('panes-off');
  });

  it('a pane keeps what it holds while the one beside it folds and comes back (catches the pane remounted empty)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols2');
    const { user } = mount();
    await user.type(within(pane(1)).getByRole('textbox', { name: '查找节点' }), '状态机');
    await press(user, screen.getByRole('separator', { name: '调整窗格 1和窗格 2的宽度' }), 'ArrowRight', strip);
    expect(screen.getByRole('textbox', { name: '查找节点' })).toHaveValue('状态机');
    await user.click(within(strip()!).getByRole('button', { name: '窗格 2：文件' }));
    expect(within(pane(1)).getByRole('textbox', { name: '查找节点' })).toHaveValue('状态机');
  });

  it('Home on one line of 左一右二 sets back that line only (catches the other line set back too)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'l1r2');
    const { user } = mount();
    act(() => screen.getByRole('separator', { name: '调整窗格 1和窗格 2、窗格 3的宽度' }).focus());
    await user.keyboard('{ArrowLeft}');
    act(() => screen.getByRole('separator', { name: '调整窗格 2和窗格 3的高度' }).focus());
    await user.keyboard('{ArrowDown}{Home}');
    /* 0.5 − 16 / 960, and the line set back to its 0.5 */
    expect(JSON.parse(window.localStorage.getItem('workbench.paneSplits')!)).toEqual({ l1r2: [0.4833, 0.5] });
  });

  it('without a rail a panel width set by hand is drawn as wide as 三个并排 need and drags from there (catches panes under 320 or a fold on the first move)', async () => {
    const { user, root } = mount(true);
    const divider = () => screen.getByRole('separator', { name: '调整右栏宽度' });
    act(() => divider().focus());
    await user.keyboard('{ArrowRight}');
    await choose(user, '一个', '三个并排');
    /* 464 kept; three panes are at least 3 × 320, and 1440 − 360 leaves them that */
    expect(root().style.getPropertyValue('--panel-w')).toBe('960px');
    await drag(user, divider, 480, 470);
    expect(strip()).toBeNull();
    expect(window.localStorage.getItem('workbench.panelWidth')).toBe('970');
  });

  it('two panes each editing a file: each box is named for its own file (catches one id for both boxes)', async () => {
    window.localStorage.setItem('workbench.paneLayout', 'cols2');
    const { user } = mount();
    await user.click(within(pane(1)).getByRole('button', { name: '任务图上的 task-machine.ts' }));
    await user.click(within(pane(2)).getByRole('tab', { name: '命令' }));
    await user.click(screen.getByRole('button', { name: '对话里的 README.md' }));
    for (const n of [1, 2]) await user.click(await within(pane(n)).findByRole('button', { name: '编辑' }));
    expect(pane(2)).toContainElement(screen.getByLabelText('编辑 README.md'));
  });
});
