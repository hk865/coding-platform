/**
 * 主对话, second half (M2): the dock (Goal bar, card slot, composer), the node review card, the one-time entries
 * (`?review=1`, `#flow=`) and the right panel's maps, on the Main board scene (`tests/web/scenes/Main.scene.mjs`: five
 * cards of 场景目标 — 没有覆盖验收的检查, 规划问题, the node review of 场景工作二 then 场景工作三, two candidates — and one
 * plan-adoption notice; `goals/delivery` with two pending nodes; three semantic flows). Expected words are the old
 * tests' (E3U-main-card, NRU-node-review, GAPB-8-recipient, GAPB-9, E3U-main-aux-semantic, E3U-main-aux-task) and the
 * rulings' (9, 17, 截图审裁定乙 5/7).
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Main.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Reply = (route: string, input: unknown) => unknown;
type Write = { input: Record<string, unknown>; meta: { expected: unknown[] } };

const QUEUED = { status: 'queued', requestRoot: { projectId: 'e3w-scene', queryJobId: 'scene-req-new' }, round: { projectId: 'e3w-scene', queryJobId: 'scene-req-new' } };
const COMMITTED = { status: 'committed', value: {} };
const WRITES: Reply = (route) => (route === 'requests/submit' ? QUEUED
  : ['nodes/commit', 'nodes/rework', 'decisions/notices/seen'].includes(route) ? COMMITTED : undefined);

function open(path = '/main?goal=scene-goal', reply: Reply = () => undefined) {
  const host = sceneHost({ reply: (route, input, body) => reply(route, input) ?? WRITES(route, input) ?? scene.reply(route, input, body) });
  const view = renderRoute(path, host.runtime());
  const calls = (route: string) => host.calls.filter((call) => call.route === route);
  return { host, calls, ...view };
}
const card = async (level = '要决定') => within(await screen.findByRole('region', { name: level }));
/** A reverted knowledge notice first in the queue, its two files still to recover (the Decide scene's shapes). */
const REVERTED: Reply = (route, input) => {
  if (route === 'knowledge/recovery-items') return { status: 'ready', value: { items: [
    { itemNo: 1, kind: 'reverted', path: '.workbench/modules/core.json' }, { itemNo: 2, kind: 'reverted', path: '.workbench/architecture.json' }] } };
  if (route !== 'decisions/queue') return undefined;
  const queue = structuredClone(scene.reply(route, input)) as { value: { notices: unknown[] } };
  queue.value.notices.unshift({ itemKey: 'project_notice:scene-reverted', category: 'project_notice', subject: { kind: 'project',
    projectRef: { projectId: 'e3w-scene' } }, position: { kind: 'commit', cursor: 'c0000000001', itemKey: 'project_notice:scene-reverted' },
  summary: '架构图和注记被撤回了 2 处', objects: [], rework: null, noticeKind: 'knowledge_reverted' });
  return queue;
};
const composer = () => screen.queryByRole('textbox', { name: '发给秘书' });

describe('主对话 dock: the Goal bar and the card slot', () => {
  it('T-A06/T-A07: 需要你决定 5 opens this Goal’s first card from the read queue, the composer steps aside, 下一条 steps on and writes nothing', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /需要你决定 5/ }));
    const first = await card();
    expect(first.getByText('没有覆盖验收的检查')).toBeInTheDocument();
    expect(first.getByText('1 / 5')).toBeInTheDocument();
    /* 3a-2: 全部 is every Goal of this Goal's project, not this Goal's filter */
    expect(first.getByRole('link', { name: '全部' })).toHaveAttribute('href', '/decide?goal=scene-goal&all=1');
    expect(composer()).toBeNull();
    const reads = calls('decisions/queue').length;
    await user.click(first.getByRole('button', { name: '下一条' }));
    expect((await card()).getByText('场景目标 · 规划问题')).toBeInTheDocument();
    expect(calls('decisions/queue')).toHaveLength(reads);
    expect(calls('decisions/answer')).toEqual([]);
    /* ruling 9: the board's greyed 还没接通 acts are not drawn */
    expect(screen.queryByRole('button', { name: '延后任务' })).toBeNull();
    await user.click((await card()).getByRole('button', { name: '稍后处理' }));
    expect(await screen.findByRole('textbox', { name: '发给秘书' })).toBeInTheDocument();
  });

  it('T-A10/B9-4: 问秘书 on a card without a round submits only your words on the card’s Goal; the composer says what it is about until then', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /需要你决定 5/ }));
    await user.click((await card()).getByRole('button', { name: '问秘书' }));
    expect(await screen.findByText('引用：没有覆盖验收的检查')).toBeInTheDocument();
    expect(screen.queryByText(/将交给/)).toBeNull();
    await user.type(composer()!, '为什么没有覆盖');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls('requests/submit')).toHaveLength(1));
    expect(calls('requests/submit')[0]!.input).toMatchObject({ goalId: 'scene-goal', text: '为什么没有覆盖', continues: null, references: [] });
    await waitFor(() => expect(screen.queryByText('引用：没有覆盖验收的检查')).toBeNull());
  });

  it('T-A15: 请知悉 opens from the rail without a write; 全部标为已读（1 条） writes once with the page token and the Workspace revision', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /请知悉/ }));
    const notice = await card('请知悉');
    expect(calls('decisions/notices/seen')).toEqual([]);
    expect(notice.queryByRole('button', { name: '标为已读' })).toBeNull();
    await user.click(notice.getByRole('button', { name: '全部标为已读（1 条）' }));
    await waitFor(() => expect(calls('decisions/notices/seen')).toHaveLength(1));
    const sent = calls('decisions/notices/seen')[0]!.input as Write;
    expect(sent.input).toMatchObject({ displayToken: 'scene-display-token' });
    expect(sent.meta.expected).toEqual([expect.objectContaining({ revision: 1 })]);
  });

  it('W3: while files can still be recovered 全部标为已读 asks first with Decide’s card and words; 取消 sends nothing and gives the focus back', async () => {
    const { user, calls } = open('/main?goal=scene-goal', REVERTED);
    await user.click(await screen.findByRole('button', { name: /请知悉/ }));
    await (await card('请知悉')).findByText(/要恢复文件，到“需要你决定”页。/);
    await user.click((await card('请知悉')).getByRole('button', { name: '全部标为已读（2 条）' }));
    const ask = () => within(screen.getByRole('alertdialog', { name: '确认全部标为已读' }));
    expect(ask().getByText('还有 2 个文件没恢复，标为已读后这里就看不到恢复入口了。')).toBeInTheDocument();
    await user.click(ask().getByRole('button', { name: '取消' }));
    expect(calls('decisions/notices/seen')).toEqual([]);
    await waitFor(() => expect(screen.getByRole('button', { name: '全部标为已读（2 条）' })).toHaveFocus());
    /* review rl-2: leaving the card while it asks ends the question; back on 请知悉 the notice itself shows */
    await user.click(screen.getByRole('button', { name: '全部标为已读（2 条）' }));
    await user.click(screen.getByTitle('打开第一条要决定的事'));
    await user.click(screen.getByRole('button', { name: /请知悉/ }));
    expect([screen.queryByRole('alertdialog'), (await card('请知悉')).getByText('架构图和注记被撤回了 2 处')]).toEqual([null, expect.anything()]);
    await user.click(screen.getByRole('button', { name: '全部标为已读（2 条）' }));
    await user.click(ask().getByRole('button', { name: '全部标为已读' }));
    await waitFor(() => expect(calls('decisions/notices/seen')).toHaveLength(1));
  });
});

describe('主对话 dock: the composer', () => {
  it('T-A02/B8-1: 发送 submits on the page’s Goal and shows your words at once; the footnote names the secretary the words go to', async () => {
    const { user, calls } = open();
    expect(await screen.findByText('将交给 秘书 1')).toBeInTheDocument();
    await user.type(composer()!, '再跑一次检查');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls('requests/submit')).toHaveLength(1));
    expect(calls('requests/submit')[0]!.input).toMatchObject({ goalId: 'scene-goal', text: '再跑一次检查', continues: null, recipient: null });
    expect(await within(document.querySelector<HTMLElement>('.thread')!).findByText('再跑一次检查')).toBeInTheDocument();
    expect(composer()).toHaveValue('');
  });

  it('B8-3: a failed recipient read writes no sentence and the page goes on', async () => {
    open('/main?goal=scene-goal', (route) => (route === 'requests/recipient' ? { status: 'rejected', code: 'unavailable', reason: 'busy' } : undefined));
    expect(await screen.findByRole('textbox', { name: '发给秘书' })).toBeInTheDocument();
    await screen.findByText('先说说这个项目要做什么');
    expect(screen.queryByText(/将交给/)).toBeNull();
  });

  it('B9-1: 在对话里修改 sends a Goal-less request that continues the one that made the ideas', async () => {
    const { user, calls } = open();
    await user.click(await screen.findByRole('button', { name: /在对话里修改/ }));
    expect(screen.getByText('正在修改这组方案')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('说说你想怎么改'), '只重跑类型检查');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls('requests/submit')).toHaveLength(1));
    const input = calls('requests/submit')[0]!.input as Record<string, unknown>;
    expect(input).toMatchObject({ goalId: null, text: '只重跑类型检查' });
    expect(input.continues).not.toBeNull();
  });
});

describe('主对话 node review card (NR-U)', () => {
  it('U1/U2, 截图审裁定乙 7: ?review=1 opens the node card once and leaves the address; the right panel shows its Diff; 通过并提交 commits the row’s files with two pins', async () => {
    const { user, router, calls } = open('/main?goal=scene-goal&review=1');
    const nr = await card();
    expect(await nr.findByText('「场景工作二」做完了，等你审')).toBeInTheDocument();
    expect(new URLSearchParams(router.state.location.search).get('review')).toBeNull();
    expect(composer()).toBeNull();
    expect(nr.getByText('还有「场景工作三」等你审……审完这个就轮到它')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Diff' })).toHaveAttribute('aria-selected', 'true');
    expect(calls('goals/delivery')).toHaveLength(1);
    await user.click(nr.getByRole('button', { name: '通过并提交' }));
    await waitFor(() => expect(calls('nodes/commit')).toHaveLength(1));
    const sent = calls('nodes/commit')[0]!.input as Write;
    expect(sent.input).toMatchObject({ decision: 'commit', message: '场景里秘书写的提交说明', reviewed: [
      { path: 'src/app/core-routes.ts', blob: 'scene-blob-core' }, { path: 'src/ui/views.ts', blob: 'scene-blob-views' }] });
    expect(sent.meta.expected).toHaveLength(2);
  });

  it('U4, 截图审裁定乙 5: 退回去改 sends the reason, no commit, and writes the exact return receipt in the conversation', async () => {
    const { user, calls } = open('/main?goal=scene-goal&review=1');
    const nr = await card();
    await nr.findByText('「场景工作二」做完了，等你审');
    await user.click(nr.getByRole('button', { name: '退回去改' }));
    await user.type(nr.getByRole('textbox', { name: '哪里不对' }), '这里不对。');
    await user.click(nr.getByRole('button', { name: '退回重做' }));
    await waitFor(() => expect(calls('nodes/rework')).toHaveLength(1));
    expect((calls('nodes/rework')[0]!.input as Write).input).toMatchObject({ reason: '这里不对。', taskRef: { taskId: 'scene-work-2' } });
    expect(calls('nodes/commit')).toEqual([]);
    expect(await screen.findByText('已退回「场景工作二」重做：这里不对。这次的改动留在工作区。')).toBeInTheDocument();
  });

  it('U3: a clean working tree turns the main action into 认可, which acknowledges with message null', async () => {
    const { user, calls } = open('/main?goal=scene-goal&review=1', (route, input) => (route === 'files/uncommitted' ? { status: 'ready', value: {
      repository: 'git', head: 'c0', files: ((input as { paths: string[] }).paths).map((path) => ({ path, state: 'clean' })) } } : undefined));
    await user.click(await (await card()).findByRole('button', { name: '认可' }));
    await waitFor(() => expect(calls('nodes/commit')).toHaveLength(1));
    expect((calls('nodes/commit')[0]!.input as Write).input).toMatchObject({ decision: 'acknowledge', message: null });
  });

  it('U11: a failed delivery read says 读不到这一步的改动 and both review actions are off', async () => {
    const { user, calls } = open('/main?goal=scene-goal&review=1',
      (route) => (route === 'goals/delivery' ? { status: 'rejected', code: 'unavailable', reason: 'busy' } : undefined));
    const nr = await card();
    expect(await nr.findByText('读不到这一步的改动：暂时读不到')).toBeInTheDocument();
    expect(nr.getByRole('button', { name: '通过并提交' })).toHaveAttribute('aria-disabled', 'true');
    expect(nr.getByRole('button', { name: '退回去改' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(nr.getByRole('button', { name: '通过并提交' }));
    expect(calls('nodes/commit')).toEqual([]);
  });
});

describe('主对话 right panel', () => {
  it('T-B08/SPEC-12a: the task map draws the navigation’s adopted plan; a Goal with no plan says so', async () => {
    open();
    expect((await screen.findByText('重叠一')).closest('aside.panel')).not.toBeNull();
    open('/main?goal=scene-goal-3');
    expect(await screen.findByText('这个目标还没有采用的计划')).toBeInTheDocument();
  });

  it('B9-M1/B9-M3: #flow opens the architecture map with the semantic layer on that flow and marks its steps on the tree', async () => {
    const { calls } = open('/main?goal=scene-goal#flow=f-flow-1');
    expect(await screen.findByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('第 1 步 · 第 3 步')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '取消选中流程' })).toBeInTheDocument();
    expect(calls('architecture/semantic-flows')).toHaveLength(1);
  });
});
