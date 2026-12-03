/**
 * The Plan page (Plan spec §9) on the board-check scene (`tests/web/scenes/Plan.scene.mjs`): the real route table, the
 * Host gate and the api layer on a scene Host. Expected words are the board's (Plan.dc.html template and its data-mode
 * values) and the old E3P tests'; what a click sends is read from the Host's recorded calls. Behaviours the shared
 * components own (the Goal bar's pause/cancel/requeue, the line view's controls) are tested with those components.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Plan.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Call = { route: string; input: unknown; body: unknown };
const calls = (host: { calls: Call[] }, route: string) => host.calls.filter((call) => call.route === route);
/** Every write the page can send (a read such as `controls/read` is not one). */
const WRITE = /submit|send|decisions\/answer|apply|confirm|select-idea|requests\/ask|cancel|hold/;
const writes = (host: { calls: Call[] }) => host.calls.filter((call) => WRITE.test(call.route));
const mainRead = (goalId: string) => (scene.reply('main/read', { goalId }) as {
  value: { requests: Array<{ requestRoot: { queryJobId: string }; rounds: Array<{ ref: { queryJobId: string }; goalCardDrafts?: unknown[]; ideas: unknown[] }> }> };
}).value;

async function open(path = '/plan?goal=scene-goal', reply?: (route: string, input: unknown, body: unknown) => unknown) {
  const host = sceneHost(reply === undefined ? scene : { now: scene.now, reply: (route, input, body) => reply(route, input, body) ?? scene.reply(route, input, body) });
  const view = renderRoute(path, host.runtime());
  await screen.findByRole('region', { name: '方案' }, { timeout: 4000 });
  return { host, ...view };
}
const card = (name: string) => within(screen.getByRole('region', { name }));

describe('Plan page: shell and conversation', () => {
  it('PA-S1/PA-01/PA-02 draws the read Goal with no sample words; 需要你决定 counts this Goal; other Goals link to Main', async () => {
    const { router } = await open();
    const head = document.querySelector('header.head')!;
    expect(within(head as HTMLElement).getByText('场景目标')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/coding-platform|工作台界面改版|目标 1 也在改/);
    const rail = screen.getByRole('navigation', { name: '项目、目标与工作线' });
    expect(within(rail).getByRole('link', { name: /请知悉/ })).toHaveAttribute('href', '/main?goal=scene-goal');
    expect(within(rail).getByRole('link', { name: /场景目标二/ })).toHaveAttribute('href', '/main?goal=scene-goal-2');
    const mine = within(rail).getByText('场景目标').closest('.row')!;
    expect(mine).toHaveAttribute('aria-current', 'true');
    expect(mine.tagName).toBe('DIV');
    expect(within(rail).getByRole('button', { name: /需要你决定/ })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?goal=scene-goal');
  });

  it('PA-06 your words are bubbles, the answers the secretary’s lines, and each round’s Run block reads its own steps', async () => {
    const { host } = await open();
    expect(screen.getByText('先说说这个项目要做什么').closest('.msg-user')).not.toBeNull();
    expect(screen.getByText('第 2 轮有两项没过：类型检查和单元测试。可以只重跑这两项。').closest('.msg-agent')).not.toBeNull();
    expect(await screen.findByText('读不到这一次的步骤：原始记录损坏。')).toBeInTheDocument();
    await waitFor(() => expect(calls(host, 'executions/steps').length).toBeGreaterThanOrEqual(4));
  });

  it('A6 a Run block opens on a click and shows its steps, 再看 50 步 and 看原始记录 (Member)', async () => {
    const { user } = await open();
    const head = await screen.findByText(/用时 4 分/);
    await user.click(head.closest('button')!);
    expect(head.closest('button')).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('button', { name: '再看 50 步' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /看原始记录/ }).getAttribute('href')).toMatch(/^\/member\?goal=scene-goal&lineProject=/);
  });

  it('PA-05/07 轨迹 reads the owner’s raw record once and shows time, kind and id', async () => {
    const { host, user } = await open();
    expect(calls(host, 'sessions/history')).toHaveLength(0);
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    expect(await screen.findByText('原始记录，按时间排列。编号和枚举只出现在这里。')).toBeInTheDocument();
    await waitFor(() => expect(calls(host, 'sessions/history')).toHaveLength(1));
    expect(calls(host, 'sessions/history')[0]!.input).toMatchObject({ sessionRef: { sessionId: 'scene-secretary' }, limit: 100 });
  });

  it('PA-02/E3P-7 a line row opens the line in the centre and the address; 回到主对话 comes back without a write', async () => {
    const { host, user, router } = await open();
    await user.click(screen.getByRole('button', { name: /执行者 · 场景线/ }));
    expect(router.state.location.search).toContain('lineSession=scene-executor');
    const back = await screen.findByRole('button', { name: '回到主对话' });
    await user.click(back);
    expect(router.state.location.search).toBe('?goal=scene-goal');
    expect(await screen.findByRole('region', { name: '方案' })).toBeInTheDocument();
    expect(writes(host)).toEqual([]);
  });

  it('E6, E8: the map’s 图例 closed by 关闭图例 gives the focus back to 图例; Esc with the focus on that switch closes it', async () => {
    const { user } = await open();
    const toggle = screen.getByRole('button', { name: '图例' });
    await user.click(toggle);
    await user.click(within(screen.getByRole('dialog', { name: '图例' })).getByRole('button', { name: '关闭图例' }));
    expect(toggle).toHaveFocus();
    await user.click(toggle);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: '图例' })).toBeNull();
  });

  it('P16-6 在大窗格里打开 (was 整页查看, layout 121-176) takes the read Goal when the address has none; N51 完整架构图 keeps the Goal', async () => {
    const { router, user } = await open('/plan');
    await waitFor(() => expect(router.state.location.search).toBe('?goal=scene-goal'));
    expect(screen.getByRole('link', { name: /在大窗格里打开/ })).toHaveAttribute('href', '/tasks?goal=scene-goal');
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    expect(await screen.findByRole('link', { name: /完整架构图/ })).toHaveAttribute('href', '/architecture?goal=scene-goal');
  });
});

describe('Plan page: conflict and goal card', () => {
  it('PA-10/13 the conflict card names the other Goal and the overlap; 确定 without a pick sends nothing', async () => {
    const { host, user } = await open();
    const cf = card('目标 1 与目标 2 冲突');
    expect(cf.getByText('重叠 2 个文件')).toBeInTheDocument();
    expect(cf.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['等前一个目标', '调整顺序', '接受风险并行']);
    await user.click(cf.getByRole('button', { name: '确定' }));
    expect(calls(host, 'decisions/answer')).toHaveLength(0);
    await user.click(cf.getByRole('radio', { name: '调整顺序' }));
    await user.click(cf.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(calls(host, 'decisions/answer')).toHaveLength(1));
  });

  it('PA-14 问秘书 quotes the two Goals without file names and sends nothing', async () => {
    const { host, user } = await open();
    await user.click(card('目标 1 与目标 2 冲突').getByRole('button', { name: '问秘书' }));
    const quote = document.querySelector('.composer-ref')!;
    expect(quote.textContent).toMatch(/^引用：/);
    expect(quote.textContent).not.toMatch(/.ts/);
    expect(writes(host)).toEqual([]);
  });

  it('E3P-8 ④ 在架构图里看 lights the two overlap files on 全部', async () => {
    const { user } = await open();
    await user.click(card('目标 1 与目标 2 冲突').getByRole('button', { name: '在架构图里看' }));
    expect(await screen.findByText('两个目标都要改的 2 个文件')).toBeInTheDocument();
    expect(screen.getByText('两个目标都要改的 2 个文件')).toHaveAttribute('title', '两个目标都要改的 2 个文件');
    expect(screen.getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '不再点亮重叠的文件' })).toBeInTheDocument();
  });

  it('PA-20/21 ④ the draft shows its objective, check and the draft’s own level; a completed Goal’s request says what confirming means', async () => {
    await open();
    const gc = card('目标卡');
    expect(gc.getByText('把检查链做稳')).toBeInTheDocument();
    expect(gc.getByText('每轮检查都留下记录')).toBeInTheDocument();
    expect(gc.getByRole('button', { name: '每一步都等你确认' })).toBeInTheDocument();
    expect(gc.getByText(/这是加在已完成的目标 4「场景已完成目标」上的工作，要确认成一个接续的新目标/)).toBeInTheDocument();
    expect(gc.queryByText('还没接通')).toBeNull();
  });

  it('PA-22 确认目标卡 confirms draft 0 of its round and stays on the page', async () => {
    const { host, user, router } = await open();
    await user.click(card('目标卡').getByRole('button', { name: '确认目标卡' }));
    await waitFor(() => expect(calls(host, 'goals/confirm-draft')).toHaveLength(1));
    const round = mainRead('scene-goal').requests.flatMap((r) => r.rounds).find((r) => (r.goalCardDrafts?.length ?? 0) > 0)!;
    expect(calls(host, 'goals/confirm-draft')[0]!.input).toMatchObject({ round: { queryJobId: round.ref.queryJobId }, index: 0 });
    expect(router.state.location.search).toBe('?goal=scene-goal');
  });

  it('PA-23 在对话里修改 on the goal card continues that request without a Goal', async () => {
    const { host, user } = await open();
    await user.click(card('目标卡').getByRole('button', { name: '在对话里修改' }));
    expect(document.querySelector('.composer-to')).toHaveTextContent('改目标卡：发出后交给秘书处理');
    await user.type(screen.getByRole('textbox', { name: '改目标卡：发出后交给秘书处理' }), '加一条验收');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/submit')).toHaveLength(1));
    const root = mainRead('scene-goal').requests.find((r) => r.rounds.some((x) => (x.goalCardDrafts?.length ?? 0) > 0))!.requestRoot;
    expect(calls(host, 'requests/submit')[0]!.input).toMatchObject({ goalId: null, text: '加一条验收', continues: { queryJobId: root.queryJobId } });
    await waitFor(() => expect(document.querySelector('.composer-to')).toBeNull());
  });
});

describe('Plan page: plan card and adoption', () => {
  it('PA-30/32 the card counts the ideas; the live candidate says what changed and its checks', async () => {
    const { user } = await open();
    const plan = card('方案');
    expect(plan.getByText('2 个方案')).toBeInTheDocument();
    expect(plan.getAllByRole('radio')).toHaveLength(2);
    expect(plan.getByText('未采用')).toBeInTheDocument();
    expect(within(plan.getByRole('list', { name: '这一版改了什么' })).getByText('改重叠文件二')).toBeInTheDocument();
    expect(plan.getByText('检查缺口')).toBeInTheDocument();
    await user.click(plan.getByRole('button', { name: /^检查 \d/ }));
    expect(plan.getByLabelText('检查')).toHaveTextContent('场景验收npm run typecheck');
  });

  it('PA-31 picking the second idea writes requests/select-idea for that round', async () => {
    const { host, user } = await open();
    await user.click(card('方案').getAllByRole('radio')[1]!);
    await waitFor(() => expect(calls(host, 'requests/select-idea')).toHaveLength(1));
    const round = mainRead('scene-goal').requests.flatMap((r) => r.rounds).find((r) => r.ideas.length > 0)!;
    expect(calls(host, 'requests/select-idea')[0]!.input).toMatchObject({ round: { queryJobId: round.ref.queryJobId }, index: 1 });
  });

  it('PA-33 ③ 采用方案 pins only the Goal; a stopping adoption waits for the affected Task, then adopts again with a new request id', async () => {
    /* The scene's 改重叠文件二 runs; once the Host is stopping it, the next read has it stopped. */
    let stopping = false;
    const { host, user } = await open('/plan?goal=scene-goal', (route, input) => {
      if (route === 'plans/apply') stopping = true;
      if (route !== 'tasks/query' || !stopping) return undefined;
      const read = structuredClone(scene.reply(route, input)) as { value: { tasks: Array<{ effectivePhase: string }> } };
      read.value.tasks.forEach((task) => { if (task.effectivePhase === 'running') task.effectivePhase = 'satisfied'; });
      return read;
    });
    await user.click(card('方案').getByRole('button', { name: /^采用方案/ }));
    await waitFor(() => expect(calls(host, 'plans/apply').length).toBeGreaterThanOrEqual(2));
    const [first, second] = calls(host, 'plans/apply') as Array<{ body: { request: { input: unknown; meta: { requestId: string; expected: unknown[] } } } }>;
    expect(first!.body.request.input).toMatchObject({ proposalRef: { proposalId: 'scene-candidate' }, expectedProposalRevision: 2, decisionRefs: [] });
    expect(first!.body.request.meta.expected).toEqual([{ ref: { aggregateType: 'Goal', projectId: 'e3w-scene', goalId: 'scene-goal' }, revision: 1 }]);
    expect(second!.body.request.meta.requestId).not.toBe(first!.body.request.meta.requestId);
    expect(card('方案').getByText(/^采用中/)).toBeInTheDocument();
    expect(card('方案').getByRole('button', { name: /^采用方案/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('P09-3 a revision conflict on 采用 shows its sentence and adds no version line', async () => {
    const { user } = await open('/plan?goal=scene-goal', (route) =>
      route === 'plans/apply' ? { status: 'rejected', code: 'revision_conflict', reason: 'goal moved' } : undefined);
    await user.click(await card('方案').findByRole('button', { name: /^采用方案/ }, { timeout: 5000 }));
    expect(await screen.findByText('计划刚变过，等页面刷新后再点一次。')).toBeInTheDocument();
    expect(screen.getAllByText(/^第 \d+ 版 · /)).toHaveLength(1);
  });

  it('② RD-8 a stale candidate says why and its 采用 sends nothing', async () => {
    /* The second Goal's page: the same request root, now effective for that Goal (RD-8: only it reads the candidate). */
    const { host, user } = await open('/plan?goal=scene-goal-2', (route, input) => {
      if (route !== 'main/read') return undefined;
      const read = structuredClone(scene.reply(route, input)) as { value: { requests: Array<{ effectiveGoalId: string }> } };
      read.value.requests.forEach((request) => { request.effectiveGoalId = 'scene-goal-2'; });
      return read;
    });
    expect(calls(host, 'plans/request-candidate').every((call) => (call.input as { goalRef: { goalId: string } }).goalRef.goalId === 'scene-goal-2')).toBe(true);
    const adopt = await card('方案').findByRole('button', { name: /^采用方案/ }, { timeout: 5000 });
    await waitFor(() => expect(adopt).toHaveAttribute('title', expect.stringContaining('撤回')));
    await user.click(adopt);
    expect(calls(host, 'plans/apply')).toHaveLength(0);
  });

  it('PA-34 在对话里修改 asks the round that made the candidate again with it as the card', async () => {
    const { host, user } = await open();
    await user.click(card('方案').getByRole('button', { name: '在对话里修改' }));
    await user.type(screen.getByRole('textbox', { name: /^改方案 A/ }), '去掉一个任务');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/ask')).toHaveLength(1));
    expect(calls(host, 'requests/ask')[0]!.input).toMatchObject({ regenerate: true, text: '去掉一个任务',
      cardRefs: [{ ref: { proposalId: 'scene-candidate' }, revision: 2 }] });
  });

  it('⑤ E3N-CU6 the tail lists the version line, the deviation notice without prefixes, then the gap row', async () => {
    await open();
    expect(screen.getByText('第 1 版 · 先跑通检查链')).toBeInTheDocument();
    const notice = screen.getByText(/^偏差：用量 2,100,000 token/);
    expect(notice.textContent).not.toMatch(/usage:|lines:/);
    const gap = screen.getByText(/^缺项：改重叠文件二/);
    expect(notice.compareDocumentPosition(gap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('121-171 让秘书补检查 prefills the empty composer and puts the caret there, sending nothing', async () => {
    const { host, user } = await open();
    await user.click(screen.getByRole('button', { name: '让秘书补检查' }));
    const box = screen.getByRole('textbox', { name: '发给秘书' });
    expect((box as HTMLTextAreaElement).value).toMatch(/改重叠文件二/);
    await waitFor(() => expect(box).toHaveFocus());
    expect(writes(host)).toEqual([]);
  });
});

describe('Plan page: dock and right panel', () => {
  it('PA-50 the Goal bar’s 需要你决定 opens the Goal’s first card; 稍后处理 brings the composer back', async () => {
    const { user } = await open();
    await user.click(document.querySelector('.gb-decide') as HTMLElement);
    const dc = await screen.findByRole('region', { name: '要决定' });
    expect(within(dc).getByText('目标 1 与目标 2 冲突')).toBeInTheDocument();
    expect(within(dc).getByRole('button', { name: '目标 1 / 场景目标' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '发给秘书' })).toBeNull();
    await user.click(within(dc).getByRole('button', { name: '稍后处理' }));
    expect(screen.getByRole('textbox', { name: '发给秘书' })).toBeInTheDocument();
  });

  it('PA-53 问秘书 on a card without a round asks a new request on the card’s Goal', async () => {
    const { host, user } = await open();
    await user.click(document.querySelector('.gb-decide') as HTMLElement);
    const dc = await screen.findByRole('region', { name: '要决定' });
    while (!within(dc).queryByText('「改重叠文件二」：没有覆盖验收的检查')) await user.click(within(dc).getByRole('button', { name: '下一条' }));
    await user.click(within(dc).getByRole('button', { name: '问秘书' }));
    await user.type(screen.getByRole('textbox', { name: '发给秘书' }), '要补哪条检查');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/submit')).toHaveLength(1));
    expect(calls(host, 'requests/submit')[0]!.input).toMatchObject({ goalId: 'scene-goal', text: '要补哪条检查', continues: null });
  });

  it('E3P-8 ① ③ the task map hangs the adopted plan under the Goal; a change row and a map row open the task', async () => {
    const { user } = await open();
    const panel = screen.getByRole('complementary', { name: '辅助区' });
    expect(within(panel).getByText('已采用的计划 · 第 1 版')).toBeInTheDocument();
    expect(within(panel).getByText('1/2 已满足')).toBeInTheDocument();
    await user.click(card('方案').getByRole('button', { name: '改重叠文件二' }));
    expect(await within(panel).findByRole('region', { name: '节点详情' })).toHaveTextContent('改重叠文件二');
    /* A7: the path names the Goal 目标 n, its whole name in the hover */
    expect(within(panel.querySelector('.d-crumbs') as HTMLElement).getByRole('button', { name: '目标 1' })).toHaveAttribute('title', '场景目标');
    await user.click(within(panel).getByRole('button', { name: '关闭详情' }));
    expect(within(panel).queryByRole('region', { name: '节点详情' })).toBeNull();
  });

  it('E3P-8 ① hiding the panel stops the map’s reads', async () => {
    const { host, user } = await open();
    await user.click(screen.getByRole('button', { name: '隐藏右栏' }));
    const before = host.calls.length;
    await user.click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    await waitFor(() => expect(calls(host, 'architecture/read').length).toBeGreaterThan(0));
    await user.click(screen.getByRole('button', { name: '隐藏右栏' }));
    const hidden = host.calls.length;
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    expect(host.calls.slice(hidden).filter((call) => /^architecture\//.test(call.route))).toEqual([]);
    expect(before).toBeLessThanOrEqual(hidden);
  });

  it('lead 12-01: with no adopted architecture 当前工作 says the old board sentence (catches the spec text 还没有采纳的架构 there)', async () => {
    window.localStorage.clear(); /* the test above leaves the panel hidden */
    const { user } = await open('/plan?goal=scene-goal', (route) => (route === 'architecture/read' ? { status: 'rejected', code: 'not_found', reason: 'none' } : undefined));
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    expect(await screen.findByText('现在没有执行中、需要你决定或失败的任务在改文件。切到“全部”看整棵树。')).toBeInTheDocument();
    expect(screen.queryByText('还没有采纳的架构')).toBeNull();
  });
});
