/**
 * The task map page (`/workbench/tasks`) on the board scene `tests/web/scenes/TaskMap.scene.mjs` (goal g1 at 10-04 14:15
 * in Asia/Shanghai): the behaviour TaskMap spec §9 pins, through what a person sees and clicks. Expected words are the
 * old tests' and the board's (E32-1, E34-1, E34-9, E35-2, E35-7, E35-A, E3N-1, E3N-CU6, E3N-CU16, GAPB-4, E34-11,
 * P2-T34, E33-page-stream) and ruling 4 (view and task in the address). Each test names what a break would look like.
 */
process.env.TZ = 'Asia/Shanghai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';
import { scene } from '../scenes/TaskMap.scene.mjs';

type Reply = (route: string, input: unknown) => unknown;

function open(path = '/tasks?goal=g1', override?: Reply) {
  const host = sceneHost(override ? { now: scene.now, reply: (route, input) => override(route, input) ?? scene.reply(route, input) } : scene);
  const view = renderRoute(path, host.runtime());
  const routes = () => host.calls.map((c) => c.route);
  return { host, ...view, routes };
}
const node = async (name: string) => (await screen.findAllByRole('button', { name: new RegExp('^' + name + '，') })).find((b) => b.classList.contains('dg-node'))!;
const detail = () => screen.findByRole('region', { name: '节点详情' });
const bar = () => document.querySelector('.tm-bar')!;

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(scene.now)); });
afterEach(() => { vi.useRealTimers(); });

describe('reads and states (E32-1, E34-9, ruling 4)', () => {
  it('draws the real Tasks in the DAG and the outline from its own first-screen routes', async () => {
    const { routes, router, user } = open();
    await node('启动核对');
    expect(bar()).toHaveTextContent('目标 1 · 状态机可靠性改造');
    expect(within(bar() as HTMLElement).getByRole('link', { name: /回到对话/ })).toHaveAttribute('href', '/main?goal=g1');
    /* E34-9: the default screen reads these nine (this scene adds the running command, its Run and the waits); no
       execution index, so no 未排期 */
    for (const r of ['goals/read', 'goals/display', 'tasks/query', 'lines/list', 'graph/hover', 'decisions/queue', 'activity/track', 'activity/calendar']) {
      expect(routes()).toContain(r);
    }
    expect(routes().filter((r) => r === 'tasks/query')).toHaveLength(1);
    expect(routes()).not.toContain('executions/list');
    expect(document.body.textContent).not.toContain('未排期');
    await user.click(screen.getByRole('button', { name: '大纲' }));
    expect(screen.getByRole('button', { name: '大纲' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('region', { name: '任务大纲' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?goal=g1&view=outline');
  });

  it('a Goal without an adopted plan shows its name and the no-plan text, without 重试 (E32-1 R2)', async () => {
    open('/tasks?goal=g1', (route) => (route === 'tasks/query' ? { status: 'not_found', reason: 'no plan' }
      : route === 'graph/hover' ? { status: 'rejected', code: 'unavailable', reason: 'no plan' } : undefined));
    expect(await screen.findByText('这个目标还没有采用的计划。')).toBeInTheDocument();
    expect(bar()).toHaveTextContent('目标 1 · 状态机可靠性改造');
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
    for (const v of ['DAG', '大纲', '轨道']) expect(screen.getByRole('button', { name: v })).toHaveAttribute('aria-pressed', 'false');
  });

  it('an unknown Goal says 找不到这个目标。 with 重试; no Goal at all says so without it', async () => {
    open('/tasks?goal=nope', (route) => (route === 'goals/read' ? { status: 'rejected', code: 'not_found', reason: 'none' } : undefined));
    expect(await screen.findByText('找不到这个目标。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument();
  });

  it('without ?goal= and no unfinished Goal: 这个项目还没有目标。', async () => {
    open('/tasks', (route) => (route === 'goals/conflicts' ? { status: 'ready', value: { footprintCompleteness: [] } } : undefined));
    expect(await screen.findByText('这个项目还没有目标。')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
  });

  it('a dropped change stream keeps the map and says 连接断开，正在重连。 in the bar (E33-page-stream)', async () => {
    const { host } = open();
    await node('启动核对');
    act(() => host.stream.end());
    await waitFor(() => expect(bar()).toHaveTextContent('连接断开，正在重连。'));
    expect(await node('启动核对')).toBeInTheDocument();
  });
});

describe('selecting, finding and going elsewhere (E34-1, E35-7, E35-A, E3N-1)', () => {
  it('a click opens the detail and puts the Task in the address; a hover card reads nothing', async () => {
    const { router, user, routes } = open();
    await user.click(await node('启动核对'));
    const d = await detail();
    expect(d).toHaveTextContent('需要你决定：自动返工已达上限（3/3）');
    expect(within(d).getByRole('button', { name: '失败与重新入队' })).toBeInTheDocument();
    expect(within(d).getByRole('link', { name: '在工作台里处理' })).toHaveAttribute('href', '/main?goal=g1');
    expect(router.state.location.search).toBe('?goal=g1&task=T15');
    const before = routes().length;
    await user.hover(await node('SSE 推送'));
    const card = await screen.findByRole('tooltip');
    expect(card).toHaveTextContent('归属服务拆分');
    expect(routes()).toHaveLength(before);
  });

  it('how to read the map is the 图例 popover: the side says one line, the tool row no rule; 怎么读 opens on demand (polish 121-178 package 3, M8, M9)', async () => {
    const { user } = open();
    await node('启动核对');
    /* broken: the side keeps its three paragraphs, or the tool row its 连线：… sentence, or the legend pushes the DAG down */
    expect(screen.getByRole('complementary', { name: '竖条所在时刻与详情' })).toHaveTextContent('点一个任务看详情');
    for (const words of ['连线：下面的任务需要上面任务的产出', '悬停或用键盘聚焦任意节点']) expect(document.body.textContent).not.toContain(words);
    /* A9: the track says where its bar is, not how to drag it (the legend does) */
    expect(document.querySelector('.wl-at')).toHaveTextContent(/^竖条在现在 \d\d:\d\d$/);
    await user.click(screen.getByRole('button', { name: '图例' }));
    const legend = screen.getByRole('dialog', { name: '图例' });
    expect(legend).toHaveTextContent('还没开始：空心');
    expect(legend).not.toHaveTextContent('一条线 = 下面的任务需要上面任务的产出');
    await user.click(within(legend).getByRole('button', { name: '怎么读' }));
    expect(legend).toHaveTextContent('一条线 = 下面的任务需要上面任务的产出');
    await user.click(await node('启动核对'));
    expect(await detail()).toHaveTextContent('启动核对');
    await user.click(screen.getByRole('button', { name: '大纲' }));
    expect(screen.getByRole('dialog', { name: '图例' })).toHaveTextContent('一组：满足了多少');
  });

  it('the detail puts its summary first: the Goal as 目标 n in paths and cards, its whole objective as Markdown, the parts folding (polish 121-178 package 3, M10)', async () => {
    const { user } = open('/tasks?goal=g1&view=outline', (route, input) => {
      if (route !== 'goals/read') return undefined;
      const out = structuredClone(scene.reply(route, input)) as { value: { goal: { objective: string } } };
      out.value.goal.objective = '状态机 `可靠性` 改造\n\n完成标准：\n- 第一条 `x`\n- 第二条';
      return out;
    });
    /* the outline's root draws the inline code, never the backticks (first batch's tail) */
    await waitFor(() => expect(document.querySelector('.tr.root .tr-name')).not.toBeNull());
    const root = document.querySelector('.tr.root .tr-name')!;
    expect(root.textContent).toBe('状态机 可靠性 改造');
    expect(root.querySelector('code')).toHaveTextContent('可靠性');
    await user.hover(within(document.querySelector('.tm-canvas .tree') as HTMLElement).getByText('服务拆分'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('归属目标 1');
    await user.click(root);
    const d = await detail();
    expect(within(d).getByRole('button', { name: '目标 1' })).toHaveAttribute('title', '状态机 `可靠性` 改造');
    expect([...d.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual(['路径/归属', '目标原文']);
    expect([...d.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['第一条 x', '第二条']);
    expect(d.querySelector('summary')).toHaveTextContent(/^关系\d+$/);
    const rw = [...d.querySelectorAll('details')].find((p) => p.querySelector('summary')!.textContent!.startsWith('返工'))!;
    expect(rw.querySelector('summary .num')!.textContent).toBe(String(rw.querySelectorAll('.d-item').length)); // a Goal's 返工 counts the tasks it lists
    await user.click(await screen.findByRole('button', { name: /^DAG$/ }));
    await user.click(await node('启动核对'));
    const parts = [...(await detail()).querySelectorAll('details')].map((p) => [p.querySelector('summary')!.textContent!.replace(/\d+$/, ''), p.open]);
    expect(parts).toEqual([['关系', true], ['返工', false], ['参与', false]]);
    /* A2: 关系 counts what the summary line counts; “无”, “改动未知” and the sentence on what a line means are not */
    for (const [name, sum, rel] of [['前端拆分', '依赖 1 · 后续 1', /^关系2$/], ['状态机规格对齐', '后续 2', /^关系2$/],
      ['重新入队与失败类别', '依赖 2 · 后续 3', /^关系5$/]] as const) { // F4: a running task, its 正在跑 line not counted
      await user.click(await node(name));
      const d2 = await detail();
      expect(within(d2).getByText(sum)).toHaveClass('d-facts');
      expect(d2.querySelector('summary')).toHaveTextContent(rel);
    }
  });

  it('查找 counts the hits by stage, Enter picks the first and Esc clears (E35-7, ruling 12)', async () => {
    const { user } = open();
    await node('启动核对');
    const field = screen.getByPlaceholderText('查找任务');
    await user.type(field, '验收');
    expect(screen.getByText('8 个，在 5 个阶段')).toBeInTheDocument();
    expect(screen.getByText('其余 2 个在图里保持高亮')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(await detail()).toHaveTextContent('规格与验收');
    await user.keyboard('{Escape}');
    expect(field).toHaveValue('');
    expect(screen.queryByText('8 个，在 5 个阶段')).toBeNull();
  });

  it('需要关注 marks the two waiting Tasks and lists them; the waiting card links to Decide (E35-A)', async () => {
    const { user, router } = open();
    await node('启动核对');
    const attn = screen.getByRole('group', { name: '需要关注' });
    await user.click(within(attn).getByRole('button', { name: /需要你决定\s*2$/ }));
    expect(screen.getByText('标出：需要你决定 2')).toBeInTheDocument();
    const list = screen.getByLabelText('需要你决定的任务');
    expect(within(list).getAllByRole('button').map((b) => b.querySelector('.qname')?.textContent)).toEqual(['启动核对', '检查不完整判定']);
    await user.click(within(attn).getByRole('button', { name: /1 张卡/ }));
    expect(router.state.location.pathname).toBe('/decide');
    /* 3a-2: every Goal of this Goal's project (the Goal stays in the address to name the project) */
    expect(router.state.location.search).toBe('?goal=g1&all=1');
  });
});

describe('the cursor and the track (E35-2, E34-9, E34-11, E3N-CU16 ⑥)', () => {
  it('stepping the cursor back replays the map at that moment and 回到现在 comes back', async () => {
    const { user, routes } = open();
    await node('启动核对');
    const slider = screen.getByRole('slider');
    slider.focus();
    await user.keyboard('{Shift>}{ArrowLeft}{ArrowLeft}{/Shift}');
    expect(await screen.findByText('回放 · 10-04 12:15')).toBeInTheDocument();
    await waitFor(() => expect(routes()).toContain('tasks/timeline'));
    await waitFor(() => expect(bar()).toHaveTextContent('1 条工作线工作中 · 4 条在等（10-04 12:15）'));
    expect(screen.getByRole('group', { name: '现在需要关注' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: '回到现在' })[0]!);
    expect(await screen.findByText('现在 · 10-04 14:15')).toBeInTheDocument();
  });

  it('全部 reads the execution index; a pin sends the complete SessionRef; 补算这一段 backfills the read span', async () => {
    const { user, host, routes } = open();
    await node('启动核对');
    await user.click(screen.getByRole('button', { name: '轨道' }));
    await user.click(await screen.findByRole('button', { name: '补算这一段' }));
    await waitFor(() => expect(routes()).toContain('activity/backfill'));
    const fill = host.calls.find((c) => c.route === 'activity/backfill')!.input as { from: string; to: string; cursor: unknown };
    expect([typeof fill.from, typeof fill.to, fill.cursor]).toEqual(['string', 'string', null]);
    await user.click(screen.getAllByRole('button', { name: '固定这条工作线（排在最前）' })[0]!);
    await waitFor(() => expect(routes()).toContain('lines/pin'));
    expect(routes().indexOf('workspaces/registration')).toBeLessThan(routes().indexOf('lines/pin'));
    const pin = (host.calls.find((c) => c.route === 'lines/pin')!.input as { input: { add: Array<Record<string, string>>; remove: unknown[] } }).input;
    expect(Object.keys(pin.add[0]!).sort()).toEqual(['projectId', 'sessionId']);
    expect(pin.remove).toEqual([]);
    await user.click(screen.getByRole('button', { name: '全部' }));
    await waitFor(() => expect(routes()).toContain('executions/list'));
  });
});

describe('the writes of the detail (P2-T34, E3N-CU16, GAPB-4, E3N-CU6)', () => {
  it('撤销暂缓 sends one tasks/hold/release for the Task', async () => {
    const { user, host } = open();
    await user.click(await node('启动核对'));
    await user.click(within(await detail()).getByRole('button', { name: '撤销暂缓' }));
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'tasks/hold/release')).toHaveLength(1));
    expect((host.calls.find((c) => c.route === 'tasks/hold/release')!.input as { input: unknown }).input).toEqual({ taskRef: { projectId: 'ple34b', goalId: 'g1', taskId: 'T15' } });
  });

  it('取消任务 confirms with a note, Esc gives the focus back, and one propose carries the note and the read revision', async () => {
    const { user, host } = open();
    await user.click(await node('启动核对'));
    const opener = within(await detail()).getByRole('button', { name: '取消任务' });
    await user.click(opener);
    expect(screen.getByRole('alertdialog', { name: '取消这个任务？' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '不了' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(within(screen.getByRole('region', { name: '节点详情' })).getByRole('button', { name: '取消任务' })).toHaveFocus());
    await user.click(within(screen.getByRole('region', { name: '节点详情' })).getByRole('button', { name: '取消任务' }));
    await user.type(screen.getByLabelText('原因（可选）'), '不再需要');
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '取消任务' }));
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'plans/propose')).toHaveLength(1));
    const propose = host.calls.find((c) => c.route === 'plans/propose')!;
    const request = propose.input as { input: { reason: { text: string } }; meta: { expected: unknown } };
    expect(request.input.reason.text).toBe('不再需要');
    expect(request.meta.expected)
      .toEqual([{ ref: { aggregateType: 'Goal', projectId: 'ple34b', goalId: 'g1' }, revision: 1 }]);
  });

  it('放开 needs a reason, sends one release with the read revision and the gate row goes', async () => {
    const { user, host } = open();
    await user.click(await node('取消传播'));
    const d = await detail();
    await waitFor(() => expect(d).toHaveTextContent('同模块门'));
    await user.click(within(d).getByRole('button', { name: '放开' }));
    const card = screen.getByRole('alertdialog', { name: '放开同模块门？' });
    const go = within(card).getByRole('button', { name: '放开' });
    expect(go).toBeDisabled();
    await user.type(within(card).getByLabelText('理由（必填）'), '先做完这边');
    await user.click(go);
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'goals/overlap-release')).toHaveLength(1));
    expect(host.calls.find((c) => c.route === 'goals/overlap-release')!.input).toMatchObject({ revision: 2, reason: '先做完这边' });
    await waitFor(() => expect(screen.getByRole('region', { name: '节点详情' })).not.toHaveTextContent('同模块门'));
  });

  it('停止 opens the card on 不取消, Esc returns to 停止, and one cancel turns into 停止请求中', async () => {
    const { user, host } = open();
    await user.click(await node('重新入队与失败类别'));
    const d = await detail();
    await waitFor(() => expect(d).toHaveTextContent('npm test -- --watch=false，已 12 分钟'));
    await user.click(within(d).getByRole('button', { name: '停止' }));
    const card = screen.getByRole('alertdialog', { name: '确认取消这次执行' });
    expect(card).toHaveTextContent('取消这次执行？');
    expect(within(card).getByRole('button', { name: '不取消' })).toHaveFocus();
    fireEvent.keyDown(card, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(within(screen.getByRole('region', { name: '节点详情' })).getByRole('button', { name: '停止' })).toHaveFocus());
    await user.click(within(screen.getByRole('region', { name: '节点详情' })).getByRole('button', { name: '停止' }));
    await user.click(screen.getByRole('button', { name: '取消执行' }));
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'controls/submit')).toHaveLength(1));
    expect(await screen.findByText(/停止请求中/)).toBeInTheDocument();
  });
});
