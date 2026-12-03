/**
 * 主对话, first half (M1): the head, the conversation, the ideas card and the line view, on the Main board scene
 * (`tests/web/scenes/Main.scene.mjs`: four requests, the second with two ideas and a quoted file; Run blocks not started,
 * ended with steps, unreadable and live; a plan-adoption notice, an automatic-rework fold, a check notice; an answered
 * card; lines 秘书 1 and 执行者 · 场景线, one archived line). Expected words are the old tests' (E3U-main-thread,
 * E3U-main-notconnected, CU4A-main-body, GAPA2, E3N-1/2/3) and the rulings' (4, 9, 10, 15, 16).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Main.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Reply = (route: string, input: unknown) => unknown;

function open(path = '/main?goal=scene-goal', reply: Reply = () => undefined) {
  const host = sceneHost({ reply: (route, input, body) => reply(route, input) ?? scene.reply(route, input, body) });
  const view = renderRoute(path, host.runtime());
  const calls = (route: string) => host.calls.filter((call) => call.route === route);
  return { host, calls, ...view };
}

const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const title = () => document.querySelector('.head-title')?.textContent;

describe('主对话 conversation', () => {
  it('T-A01/T-A14/M1: rounds in order, a round’s Run block between your bubble and its answer, 交给 秘书 1 opens that line (catches a reordered thread or a dead 交给 link)', async () => {
    const { user, router } = open();
    const ask = await screen.findByText('第 2 轮检查为什么没过？', {}, { timeout: 5000 });
    const run = await screen.findByText('用时 4 分，已读取 2 个文件、编辑 1 个文件、运行命令 1 次（可能还有）');
    const answer = screen.getByText('第 2 轮有两项没过：类型检查和单元测试。可以只重跑这两项。');
    expect(before(screen.getByText('先说说这个项目要做什么'), ask) && before(ask, run) && before(run, answer)).toBe(true);
    expect(screen.getByText('这一次还没开始。')).toBeInTheDocument();
    expect(screen.getByText('读不到这一次的步骤：原始记录损坏。')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: '交给 秘书 1' })[0]!);
    expect(new URLSearchParams(router.state.location.search).get('lineSession')).toBe('scene-secretary');
    expect(await screen.findByRole('button', { name: /回到主对话/ })).toBeInTheDocument();
  });

  it('T-A12: an unknown Goal stops at the navigation read with its words and 重试, and never reads main/read', async () => {
    const { calls } = open('/main?goal=missing', (route, input) =>
      route === 'goals/read' && JSON.stringify(input).includes('missing') ? { status: 'rejected', code: 'not_found', reason: 'no goal' } : undefined);
    expect(await screen.findByText('找不到这个目标。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument();
    expect(calls('main/read')).toEqual([]);
  });

  it('T-A13: main/read unavailable writes the code’s words and no thread; 重试 reads it again (catches example rows or a dead retry)', async () => {
    let down = true;
    const { user } = open('/main?goal=scene-goal', (route) =>
      route === 'main/read' && down ? { status: 'rejected', code: 'unavailable', reason: 'busy' } : undefined);
    expect(await screen.findByText('暂时读不到，可以重试。')).toBeInTheDocument();
    expect(screen.queryByText('先说说这个项目要做什么')).toBeNull();
    down = false;
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('先说说这个项目要做什么')).toBeInTheDocument();
  });

  it('T-A16: 还有更早的对话 reads the page after the first page’s next', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByText('还有更早的对话，点这里展开'));
    await waitFor(() => expect(calls('main/read').map((call) => (call.input as { cursor: unknown }).cursor))
      .toContainEqual({ phase: 'pre', since: 'c0000000002', rootKey: 'scene-req-1' }));
  });

  it('T-A20/PA-36: the ideas card makes up no version or state; 采用方案 B selects that round’s idea 1 (ruling 9: no 还没接通)', async () => {
    const { user, calls } = open('/main?goal=scene-goal', (route) => route === 'requests/select-idea' ? { status: 'queued' } : undefined);
    const card = within(await screen.findByRole('region', { name: '方案' }));
    for (const word of ['第 1 版', '未采用', '还没接通']) expect(card.queryByText(new RegExp(word))).toBeNull();
    expect(card.getByText('下一轮只跑类型检查和单元测试。')).toBeInTheDocument();
    await user.click(card.getByRole('radio', { name: /整轮重跑/ }));
    expect(card.getByText('所有检查都重跑一遍。')).toBeInTheDocument();
    await user.click(card.getByRole('button', { name: '采用方案 B' }));
    await waitFor(() => expect(calls('requests/select-idea')).toHaveLength(1));
    expect(calls('requests/select-idea')[0]!.input).toMatchObject({ round: { queryJobId: 'scene-req-2' }, index: 1 });
  });

  it('M4/A4/M8: the rework fold reads no snapshot; the check notice reads it once and 撤回 writes once', async () => {
    const { user, calls } = open();
    await user.click(within((await screen.findByText('请知悉：2 条自动返工')).parentElement!).getByRole('button', { name: '展开' }));
    expect(calls('settings/snapshot')).toEqual([]);
    const notice = (await screen.findByText(/加了检查「scene-docs-check」/)).parentElement!;
    await user.click(within(notice).getByRole('button', { name: '展开' }));
    const withdraw = await screen.findByRole('button', { name: '撤回' });
    expect(calls('settings/snapshot')).toHaveLength(1);
    /* two clicks in one go, as a double click lands before the Host answers */
    fireEvent.click(withdraw);
    fireEvent.click(withdraw);
    await waitFor(() => expect(calls('settings/checks/withdraw')).toHaveLength(1));
    expect(calls('settings/checks/withdraw')[0]!.input).toMatchObject({ checkId: 'scene-docs-check' });
  });

  it('M2: an answered card’s fold reads its body once and shows your words (ruling 7: a body is not read again)', async () => {
    const { user, calls } = open();
    const row = (await screen.findByText('你答了：只重跑没过的两项 · 已落实')).parentElement!;
    await user.click(within(row).getByRole('button', { name: '展开' }));
    expect(await screen.findByText('你的话：先等目标 2')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: '收起' }));
    await user.click(within(row).getByRole('button', { name: '展开' }));
    expect(calls('materials/open')).toHaveLength(1);
  });
});

describe('主对话 head, Goal and lines', () => {
  it('GAPA2 T3: before the first adoption the autonomy menu is locked with its reason and writes nothing', async () => {
    const { user, calls } = open('/main?goal=scene-goal-3');
    await user.click(await screen.findByRole('button', { name: /方案确认后自动/ }));
    const item = await screen.findByRole('menuitemradio', { name: /每一步都等你确认/ });
    await waitFor(() => expect(item).toHaveAttribute('title', '第一个方案采用以前不能改档，改了第一次采用会失败；采用以后再改，只影响以后的动作'));
    expect(item).toHaveAttribute('aria-disabled', 'true');
    await user.click(item);
    expect(calls('goals/settings/set')).toEqual([]);
  });

  it('GAPA2 T1: choosing 每一步都等你确认 writes one goals/settings/set with the Goal pin and closes the menu', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /方案确认后自动/ }));
    expect(screen.getByRole('menu', { name: '自治档位' })).toHaveTextContent('改了只影响以后的动作；已经在等你的派活或叫停仍逐条等你。');
    await user.click(screen.getByRole('menuitemradio', { name: /每一步都等你确认/ }));
    await waitFor(() => expect(screen.queryByRole('menu', { name: '自治档位' })).toBeNull());
    const goal = { aggregateType: 'Goal', projectId: 'e3w-scene', goalId: 'scene-goal' };
    expect(calls('goals/settings/set')).toHaveLength(1);
    expect(calls('goals/settings/set')[0]!.input).toMatchObject({
      input: { goalRef: goal, autonomy: 'every_step', waitForGoalRef: null }, meta: { expected: [{ ref: goal, revision: 1 }] } });
  });

  it('N06/N03/N04: without ?goal the first unfinished Goal shows; a rail pick replaces the address and the head', async () => {
    const { user, router } = open('/main');
    await waitFor(() => expect(title()).toBe('场景目标'));
    await user.click(screen.getByRole('button', { name: /场景目标二/ }));
    await waitFor(() => expect(title()).toBe('场景目标二'));
    expect(router.state.location.search).toBe('?goal=scene-goal-2');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('T-B01/N21/N22, ruling 4: a line opens in the centre from the address, reads lines/read once, and 回到主对话 restores the Goal', async () => {
    const { user, router, calls } = open();
    await user.click(await screen.findByRole('button', { name: /执行者 · 场景线/ }));
    expect(router.state.location.search).toBe('?goal=scene-goal&lineProject=e3w-scene&lineSession=scene-executor');
    await user.click(await screen.findByRole('button', { name: /回到主对话/ }));
    await waitFor(() => expect(title()).toBe('场景目标'));
    expect(router.state.location.search).toBe('?goal=scene-goal');
    expect(calls('lines/read')).toHaveLength(1);
  });

  it('N24/T-B06: an archived line opens from the rail on the one lines/archived read; a line gone from both falls back to the conversation', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /已归档 1/ }));
    const lists = calls('lines/list').length;
    await user.click(await screen.findByRole('button', { name: /任务一/ }));
    expect(await screen.findByRole('button', { name: /回到主对话/ })).toBeInTheDocument();
    expect(calls('lines/archived')).toHaveLength(1);
    expect(calls('lines/list')).toHaveLength(lists);
    open('/main?goal=scene-goal&lineProject=e3w-scene&lineSession=gone');
    expect(await screen.findAllByText('先说说这个项目要做什么')).not.toHaveLength(0);
  });

  it('ruling 15: the density is this browser’s; 详细 opens the Run blocks, a new level shuts them again (Main:4229-4231)', async () => {
    window.localStorage.removeItem('workbench.density');
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: /标准/ }));
    await user.click(screen.getByRole('menuitemradio', { name: /详细/ }));
    expect(await screen.findByText('第 2 轮检查停在类型检查，先看记录。')).toBeInTheDocument();
    expect(window.localStorage.getItem('workbench.density')).toBe('详细');
    await user.click(screen.getByRole('button', { name: /详细/ }));
    await user.click(screen.getByRole('menuitemradio', { name: /简洁/ }));
    await waitFor(() => expect(screen.queryByText('第 2 轮检查停在类型检查，先看记录。')).toBeNull());
    window.localStorage.removeItem('workbench.density');
  });

  it('N10, ruling 10: a dropped stream keeps the page and says it is reconnecting at the top of the centre', async () => {
    const { host } = open();
    await screen.findByText('先说说这个项目要做什么');
    host.stream.end();
    /* said once, at the top of the centre (ruling 10; lead 12-01: the Goal bar's reason slot no longer repeats it) */
    expect(await within(document.querySelector<HTMLElement>('.thread')!).findByText('连接断开，正在重连。')).toBeInTheDocument();
    expect(screen.getAllByText('连接断开，正在重连。')).toHaveLength(1);
    expect(title()).toBe('场景目标');
  });
});
