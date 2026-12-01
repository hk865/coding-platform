/**
 * The task map on a real Host (fe2e2; fe2cut §3 rows 7, 9 and 24): the page in jsdom, every request sent to an
 * in-process Host (`tests/web/helpers/real-page.ts`). The detail's writes W2–W6 (TaskMap spec §4) each click once, check
 * what was sent against the old rows (E3N-CU16 ③④, P2-T34-2, GAPB-4, E34-11; `git show 9af8b97c:tests/ui/<file>`), that
 * the Host took it, and what the page shows after it reread. Rows 7 (NRU U8) and 9 (E34C-1) read a real world.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { s6aCardsWorkspace } from '../../helpers/S6A-cards-fixture.js';
import { S6A_SECOND_SCOPE, openS6ATwoWorkspaceWorld } from '../../helpers/S6A-request-fixture.js';
import { openNRBPendingNode } from '../../helpers/S7D2-DNR-node-world.js';
import { intOpenCompletedGoal } from '../../helpers/INT-world.js';
import { int2SubmitEndedGoalRequest } from '../../helpers/INT2-world.js';
import { E3U_WD_LATER, openWDeps } from '../helpers/E3N-world.js';
import { openOnHost, type HostPage, type HostTarget } from '../helpers/real-page.js';
import { GATE, openGateWorld, openHoldWorld, openPinWorld } from '../helpers/taskmap-worlds.js';

const SLOW = { timeout: 30_000 };
const LATER = `Independent work ${E3U_WD_LATER}`;
const node = async (title: string) => (await screen.findAllByRole('button', { name: new RegExp('^' + title + '，') }, SLOW))
  .find((button) => button.classList.contains('dg-node'))!;
const detail = () => screen.findByRole('region', { name: '节点详情' }, SLOW);

async function openMap(target: HostTarget, goalId: string, row: (page: HostPage, user: HostPage['user'], router: HostPage['router']) => Promise<void>,
  close: () => Promise<void>): Promise<void> {
  const page = openOnHost(target, `/tasks?goal=${goalId}`);
  try {
    const { user, router } = page;
    await row(page, user, router);
  } finally {
    page.close();
    await close();
  }
}

const proposeOf = (page: HostPage) => page.callsTo('plans/propose').at(-1)!;
const disposition = (page: HostPage, taskId: string) => ((proposeOf(page).input as { draft: { tasks: Array<Record<string, unknown>> } })
  .draft.tasks.find((task) => task['taskId'] === taskId) ?? {})['disposition'];
const goalRevision = (page: HostPage) => [...page.callsTo('goals/read')].reverse()
  .map((call) => (call.reply as { value?: { goal?: { revision?: number } } }).value?.goal?.revision).find((revision) => revision !== undefined);

describe('the task map on a real Host: the detail’s writes', () => {
  it('W3 延后任务 with a note: one propose with the note and the read Goal revision, one apply; the Host defers it and the detail offers 恢复任务', async () => {
    const { world, goal } = await openWDeps();
    await openMap(world, goal.goalId, async (page, user) => {
      await user.click(await node(LATER));
      await user.click(within(await detail()).getByRole('button', { name: '延后任务' }));
      const card = screen.getByRole('alertdialog', { name: '延后这个任务？' });
      await user.type(within(card).getByLabelText('原因（可选）'), '先放一放');
      const revision = goalRevision(page);
      await user.click(within(card).getByRole('button', { name: '延后任务' }));
      await waitFor(() => expect(page.callsTo('plans/apply').map(page.status)).toEqual(['committed']), SLOW);
      expect(page.callsTo('plans/propose').map(page.status)).toEqual(['committed']);
      /* 具名改坏: 理由丢掉说明、钉旧的目标版本或改错任务；Host 拒或本行红。 */
      expect(disposition(page, E3U_WD_LATER)).toBe('deferred');
      expect(proposeOf(page).input).toMatchObject({ reason: { text: '先放一放', affectedTaskIds: [E3U_WD_LATER] } });
      expect(proposeOf(page).meta.expected).toEqual([{ ref: goal, revision }]);
      expect(await within(await detail()).findByRole('button', { name: '恢复任务' }, SLOW)).toBeInTheDocument();
      expect(within(await detail()).queryByRole('button', { name: '延后任务' })).toBeNull();
    }, () => world.close());
  }, 180_000);

  it('W3/W4 取消任务 without a note sends 取消任务 as the reason; the cancelled Task leaves the map and 恢复 from 另有已取消 brings it back', async () => {
    const { world, goal } = await openWDeps();
    await openMap(world, goal.goalId, async (page, user) => {
      await user.click(await node(LATER));
      await user.click(within(await detail()).getByRole('button', { name: '取消任务' }));
      await user.click(within(screen.getByRole('alertdialog', { name: '取消这个任务？' })).getByRole('button', { name: '取消任务' }));
      await waitFor(() => expect(page.callsTo('plans/apply').map(page.status)).toEqual(['committed']), SLOW);
      expect(disposition(page, E3U_WD_LATER)).toBe('cancelled');
      expect(proposeOf(page).input).toMatchObject({ reason: { text: '取消任务' } });
      const dropped = await screen.findByText(/另有已取消 1 个任务/, {}, SLOW);
      await user.click(dropped.closest('button') ?? dropped);
      await user.click(await screen.findByRole('button', { name: '恢复' }, SLOW));
      await waitFor(() => expect(page.callsTo('plans/apply').map(page.status)).toEqual(['committed', 'committed']), SLOW);
      expect(disposition(page, E3U_WD_LATER)).toBe('active');
      await waitFor(() => expect(screen.queryByText(/另有已取消 1 个任务/)).toBeNull(), SLOW);
      expect(await node(LATER)).toBeInTheDocument();
    }, () => world.close());
  }, 180_000);

  it('W2 撤销暂缓 sends one tasks/hold/release for the held Task; the Host commits it and the button goes', async () => {
    const p1 = await openHoldWorld();
    const title = 'Independent work p1-tb';
    await openMap(p1.world, p1.goal.goalId, async (page, user) => {
      await user.click(await node(title));
      await user.click(await within(await detail()).findByRole('button', { name: '撤销暂缓' }, SLOW));
      await waitFor(() => expect(page.callsTo('tasks/hold/release').map(page.status)).toEqual(['committed']), SLOW);
      /* 具名改坏: 发别的任务或带上版本钉；Host 拒，本行红。 */
      expect(page.callsTo('tasks/hold/release')[0]!.input).toEqual({ taskRef: p1.task.tB });
      await waitFor(() => expect(within(screen.getByRole('region', { name: '节点详情' })).queryByRole('button', { name: '撤销暂缓' })).toBeNull(), SLOW);
    }, () => p1.close());
  }, 180_000);

  it('W5 放开 needs a reason, sends one release with the gate’s revision; the Host releases it and the gate row goes', async () => {
    const { w, gate } = await openGateWorld();
    await openMap(w.world, w.goal.goalId, async (page, user) => {
      await user.click(await node(GATE.task));
      const d = await detail();
      await waitFor(() => expect(d).toHaveTextContent('同模块门'), SLOW);
      await user.click(within(d).getByRole('button', { name: /^放开/ }));
      const card = screen.getByRole('alertdialog', { name: '放开同模块门？' });
      const go = within(card).getByRole('button', { name: '放开' });
      expect(go).toBeDisabled();
      await user.type(within(card).getByLabelText('理由（必填）'), '先做完这边');
      await user.click(go);
      await waitFor(() => expect(page.callsTo('goals/overlap-release')).toHaveLength(1), SLOW);
      const [call] = page.callsTo('goals/overlap-release');
      /* 具名改坏: 不钉门的版本或丢掉理由；Host 回 stale/invalid，不是 released。 */
      expect(call!.input).toMatchObject({ gate: gate.ref, revision: gate.revision, reason: '先做完这边' });
      expect(JSON.stringify(call!.reply)).toContain('released');
      await waitFor(() => expect(screen.getByRole('region', { name: '节点详情' })).not.toHaveTextContent('同模块门'), SLOW);
    }, () => w.close());
  }, 180_000);

  it('W6 a track row’s pin reads the registration, commits lines/pin with a bare SessionRef, and the reread row is pinned', async () => {
    const { world, goal } = await openPinWorld();
    await openMap(world.world, goal.goalId, async (page, user) => {
      await node('PL stage 1 e34-11-a');
      await user.click(screen.getByRole('button', { name: '轨道' }));
      const pin = (await screen.findAllByRole('button', { name: '固定这条工作线（排在最前）' }, SLOW))[0]!;
      await user.click(pin);
      await waitFor(() => expect(page.callsTo('lines/pin').map(page.status)).toEqual(['committed']), SLOW);
      const routes = page.calls.map((call) => call.route);
      expect(routes.lastIndexOf('workspaces/registration')).toBeLessThan(routes.indexOf('lines/pin'));
      const input = page.callsTo('lines/pin')[0]!.input as { add: Array<Record<string, unknown>>; remove: unknown[] };
      /* The WorkspaceSnapshot codec takes exactly projectId + sessionId (an extra workspaceId was the old 503). */
      expect(Object.keys(input.add[0]!).sort()).toEqual(['projectId', 'sessionId']);
      expect(input.remove).toEqual([]);
      expect(await screen.findAllByRole('button', { name: /取消固定/ }, SLOW)).not.toHaveLength(0);
    }, () => world.close());
  }, 180_000);
});

describe('the task map on a real Host: what it reads', () => {
  it('NRU U8/#7 a node done and waiting for review keeps s-satisfied and its detail says 做完了，等你审', async () => {
    const w = await openNRBPendingNode('nru8');
    await openMap(w.world, w.goal.goalId, async (page, user) => {
      const square = await node('Independent work nru8-a');
      /* 具名改坏: 把方格画成待审（不是已满足）；本行红。 */
      expect(square.querySelector('.sq')).toHaveClass('s-satisfied');
      await user.click(square);
      await waitFor(() => expect(page.callsTo('graph/detail').length).toBeGreaterThan(0), SLOW);
      await waitFor(() => expect(screen.getByRole('region', { name: '节点详情' })).toHaveTextContent('做完了，等你审'), SLOW);
    }, () => w.close());
  }, 180_000);

  it('GAPA2 T12/#11 a completed Goal with one request waiting for it: 大纲 writes 之后加的工作 and it opens 方案; no square for it', async () => {
    const opened = await intOpenCompletedGoal('fe2e2-t12');
    await int2SubmitEndedGoalRequest(opened.world, { commandId: 'fe2e2-t12', goal: opened.goal, text: 'T12 再加一个导出' });
    await openMap(opened.world, opened.goal.goalId, async (_page, user, router) => {
      await user.click(await screen.findByRole('button', { name: '大纲' }, SLOW));
      /* 具名改坏: 行按“有请求”而非 n>0 画，或点了去需要你决定；文字或地址红。 */
      await user.click(await screen.findByRole('button', { name: '之后加的工作：1 条请求等你确认' }, SLOW));
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(`/plan?goal=${opened.goal.goalId}`);
      expect(screen.queryByText('T12 再加一个导出')).toBeNull();
    }, () => opened.world.close());
  }, 180_000);

  it('E34C-1/#9 a Goal of the project’s second workspace opens by ?goal= and is read in that workspace', async () => {
    const { world } = await openS6ATwoWorkspaceWorld({ backend: 'memory' });
    await s6aCardsWorkspace(world, S6A_SECOND_SCOPE).createGoal('e34c-2-goal', 'E34C 第二个工作区的目标');
    await openMap(world, 'e34c-2-goal', async (page) => {
      expect(await screen.findByText(/^目标 \d+ · E34C 第二个工作区的目标$/, {}, SLOW)).toBeInTheDocument();
      /* No adopted plan is not an error: the no-plan words, no 重试. */
      expect(screen.getByText(/这个目标还没有采用的计划。/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
      /* 具名改坏: 只按第一个工作区读这个目标（Host 回 forbidden）就停，页面写“找不到这个目标。”。 */
      expect(screen.queryByText('找不到这个目标。')).toBeNull();
      const second = page.calls.filter((call) => (call.body['scope'] as { workspaceId?: string } | undefined)?.workspaceId === S6A_SECOND_SCOPE.workspaceId);
      expect(second.filter((call) => call.route === 'goals/read').map(page.status)).toContain('ready');
      expect(second.map((call) => call.route)).toEqual(expect.arrayContaining(['tasks/query', 'lines/list']));
    }, () => world.close());
  }, 180_000);
});
