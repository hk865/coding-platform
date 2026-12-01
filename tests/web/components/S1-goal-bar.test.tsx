/**
 * The Goal bar, its three cards and the autonomy menu (shared components §4) on the Main board scene: Goal 1
 * RUNNING (Goal revision 1, no completion recorded: GoalPhase 0, 1 of 2 Tasks satisfied), the 4b Goals (paused with
 * one live Run of 「暂停中的工作一」, cancelled with a copy draft of two interventions). The scene answers no
 * control write, so each test answers the one it clicks. Expected words and pins come from E3U-4b-goal-control
 * ①–⑧, E3N-4-goal-control N30, GAPA2-goal-autonomy-queue T1/T3/T9/T10, E35-6-refresh 6.1 and lead ruling 18.
 */
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AutonomyMenuContainer } from '../../../src/web/components/AutonomyMenu/index.js';
import { GoalBarContainer, type GoalBarContainerProps } from '../../../src/web/components/GoalBar/index.js';
import { scene } from '../../ui/scenes/Main.scene.mjs';
import { renderInApp } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Answer = (route: string, input: unknown) => unknown;

function renderBar(goalId: string, answer: Answer = () => undefined, props: Partial<GoalBarContainerProps> = {}) {
  const host = sceneHost({ reply: (route, input, body) => answer(route, input) ?? scene.reply(route, input, body) });
  const onReport = vi.fn();
  const view = renderInApp(<GoalBarContainer page="main" goalId={goalId} onReport={onReport} {...props} />,
    host.runtime(), '/main?goal=' + goalId);
  const writes = (route: string) => host.calls.filter((call) => call.route === route);
  return { host, onReport, writes, ...view };
}

const goalRef = (goalId: string) => ({ aggregateType: 'Goal', projectId: 'e3w-scene', goalId });
const fanOut = (control: string) => ({ status: 'committed', value: { goal: { ref: goalRef('scene-goal') }, fanOut: { control, runs: [], problem: null } } });

describe('GoalBar', () => {
  it('① ⑥ N30: two 暂停 clicks in one turn send one goals/control with the Goal and GoalPhase pins; the receipt goes to the page', async () => {
    const { writes, onReport } = renderBar('scene-goal', (route) => route === 'goals/control' ? fanOut('pause') : undefined);
    const bar = within(await screen.findByRole('group', { name: '目标状态' }));
    expect(bar.getByText('1/2 已满足')).toBeInTheDocument();
    const pause = bar.getByRole('button', { name: '暂停' });
    expect(pause).toHaveAttribute('title', '在下一个安全点停下；已完成的步骤保留，之后由你继续');
    act(() => { pause.click(); pause.click(); });
    await vi.waitFor(() => expect(onReport).toHaveBeenCalledWith([{ text: '暂停目标：新的领取、进入和检查已停下。没有在跑的执行。', tick: true }]));
    expect(writes('goals/control')).toHaveLength(1);
    expect(writes('goals/control')[0]!.input).toMatchObject({
      input: { goalRef: goalRef('scene-goal'), control: 'pause', reason: null },
      meta: { expected: [{ ref: goalRef('scene-goal'), revision: 1 }, { ref: { ...goalRef('scene-goal'), aggregateType: 'GoalPhase' }, revision: 0 }] },
    });
  });

  it('③ a refused control says why on the bar, also on Done (it used to stay silent there)', async () => {
    const { user } = renderBar('scene-goal', (route) => route === 'goals/control'
      ? { status: 'rejected', code: 'busy', reason: 'the Goal is already paused' } : undefined, { page: 'done' });
    const pause = await screen.findByRole('button', { name: '暂停' });
    expect(pause).toHaveAttribute('title', '补做任务先不领取；已完成的步骤保留，之后由你继续');
    await user.click(pause);
    expect(await screen.findByRole('alert')).toHaveTextContent('目标已经暂停了。');
  });

  it('④ the cancel card names the Run that will stop; 不取消 and Esc send nothing and give the focus back to 取消', async () => {
    const { user, writes } = renderBar('scene-goal-4b-paused', (route) => route === 'goals/control' ? fanOut('cancel') : undefined);
    const cancel = await screen.findByRole('button', { name: '取消' });
    await user.click(cancel);
    const card = screen.getByRole('alertdialog', { name: '确认取消目标' });
    expect(card).toHaveTextContent('取消目标：进行中的执行会停下，已完成的步骤和记录保留，之后可以重新入队。会停下的执行：「暂停中的工作一」');
    expect(within(card).getByRole('button', { name: '不取消' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(cancel).toHaveFocus();
    await user.click(cancel);
    await user.click(screen.getByRole('button', { name: '取消目标' }));
    await vi.waitFor(() => expect(writes('goals/control')).toHaveLength(1));
    expect(writes('goals/control')[0]!.input).toMatchObject({ input: { control: 'cancel' } });
  });

  it('⑤ ⑦ ⑧ 重新入队 reads the draft, focuses 不复制, rereads it after a conflict keeping the tick, then copies with that ref', async () => {
    let tries = 0;
    const { user, writes, onReport } = renderBar('scene-goal-4b-cancelled', (route) => {
      if (route !== 'goals/copy-confirm') return undefined;
      tries += 1;
      return tries === 1 ? { status: 'rejected', code: 'revision_conflict', reason: 'moved' } : { status: 'committed', value: { retractions: [] } };
    });
    const requeue = await screen.findByRole('button', { name: '重新入队' });
    await user.click(requeue);
    const card = await screen.findByRole('alertdialog', { name: '确认重新入队' });
    expect(within(card).getByRole('button', { name: '不复制' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(requeue).toHaveFocus();
    await user.click(requeue);
    const dialog = within(await screen.findByRole('alertdialog', { name: '确认重新入队' }));
    expect(dialog.getByRole('checkbox', { name: '这一条已经生效了，不能再勾（已生效）' })).toBeDisabled();
    await user.click(dialog.getByRole('checkbox', { name: '这一条旧的干预要在新目标里接着用' }));
    await user.click(dialog.getByRole('button', { name: '复制成新目标' }));
    expect(await dialog.findByText('原目标刚变过，已重新读取，请再确认一次。')).toHaveClass('tx-failed');
    expect(dialog.getByRole('checkbox', { name: '这一条旧的干预要在新目标里接着用' })).toBeChecked();
    await user.click(dialog.getByRole('button', { name: '复制成新目标' }));
    await vi.waitFor(() => expect(onReport).toHaveBeenCalledWith([{ text: '已复制成新目标。', tick: true }]));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writes('goals/copy-confirm')[1]!.input).toMatchObject({
      sourceGoalRef: goalRef('scene-goal-4b-cancelled'), expectedSourceRevision: 3,
      selectedInterventions: [{ messageId: 'scene-4b-message-a' }],
    });
  });

  it('ruling 18: a COMPLETED Goal offers 查看交付 to its delivery page and no controls', async () => {
    renderBar('scene-delivered', (route, input) => route === 'goals/display' && (input as { goalRef: { goalId: string } }).goalRef.goalId === 'scene-delivered'
      ? { status: 'ready', value: { goal: { ref: goalRef('scene-delivered'), objective: '交付检查报告' },
        display: { phase: 'COMPLETED', cause: null, causes: [], runStops: null }, liveRuns: [], resumePending: [], reentryFailures: [] } }
      : undefined);
    expect(await screen.findByRole('link', { name: '查看交付' })).toHaveAttribute('href', '/done?goal=scene-delivered');
    expect(screen.queryByRole('button', { name: '暂停' })).toBeNull();
  });

  it('ruling 10 (lead 12-01): while the stream is down the reason slot keeps the Goal\'s own reason (catches the connection text said twice)', async () => {
    const { host } = renderBar('scene-goal');
    await screen.findByRole('group', { name: '目标状态' });
    const why = document.querySelector('.gb-why')!.textContent;
    act(() => host.stream.end());
    expect(document.querySelector('.gb-why')!.textContent).toBe(why);
    expect(screen.queryByText('连接断开，正在重连。')).toBeNull();
  });

  it('T10: a paused Goal draws 接受现有结果 off with 目标已暂停，先继续, and a click opens nothing', async () => {
    const { user } = renderBar('scene-goal-4b-paused', (route, input) => {
      if (route !== 'goals/list') return undefined;
      const list = scene.reply(route, input) as { value: { goals: Array<{ ref: { goalId: string } }> } };
      return { ...list, value: { ...list.value, goals: list.value.goals.map((goal) => goal.ref.goalId !== 'scene-goal-4b-paused' ? goal
        : { ...goal, activePlanRevision: { planId: 'scene-plan', revision: 1 } }) } };
    });
    const accept = await screen.findByRole('button', { name: '接受现有结果、结束目标' });
    expect(accept).toHaveAttribute('aria-disabled', 'true');
    expect(accept).toHaveAttribute('title', '目标已暂停，先继续');
    await user.click(accept);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('T9: ending with the existing result needs a reason and sends one goals/accept-partial with both pins', async () => {
    const { user, writes } = renderBar('scene-goal');
    await user.click(await screen.findByRole('button', { name: '接受现有结果、结束目标' }));
    const card = within(screen.getByRole('alertdialog', { name: '接受现有结果、结束目标' }));
    expect(card.getByRole('button', { name: '确认结束目标' })).toBeDisabled();
    await user.type(card.getByLabelText('接受现有结果的理由'), '现有结果够用了');
    await user.click(card.getByRole('button', { name: '确认结束目标' }));
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(writes('goals/accept-partial')).toHaveLength(1);
    expect(writes('goals/accept-partial')[0]!.input).toMatchObject({
      input: { goalRef: goalRef('scene-goal'), rationale: '现有结果够用了' },
      meta: { expected: [{ revision: 1 }, { ref: { aggregateType: 'GoalPhase' }, revision: 0 }] },
    });
  });
});

describe('AutonomyMenu', () => {
  const renderMenu = (lock?: { off: boolean; tip: string }) => {
    const host = sceneHost(scene);
    const view = renderInApp(<header className="head"><AutonomyMenuContainer page="main" goalId="scene-goal" lock={lock} /></header>,
      host.runtime(), '/main?goal=scene-goal');
    return { host, ...view };
  };

  it('T3: a lock draws both levels disabled with its reason and writes nothing', async () => {
    const { user, host } = renderMenu({ off: true, tip: '先采用一版架构' });
    await user.click(await screen.findByRole('button', { name: /方案确认后自动/ }));
    const every = screen.getByRole('menuitemradio', { name: /每一步都等你确认/ });
    expect(every).toHaveAttribute('aria-disabled', 'true');
    expect(every).toHaveAttribute('title', '先采用一版架构');
    await user.click(every);
    expect(host.calls.filter((call) => call.route === 'goals/settings/set')).toHaveLength(0);
  });

  it('T1: choosing 每一步都等你确认 writes one goals/settings/set with the Goal pin and closes the menu', async () => {
    const { user, host } = renderMenu();
    await user.click(await screen.findByRole('button', { name: /方案确认后自动/ }));
    expect(screen.getByRole('menu', { name: '自治档位' })).toHaveTextContent('改了只影响以后的动作；已经在等你的派活或叫停仍逐条等你。');
    await user.click(screen.getByRole('menuitemradio', { name: /每一步都等你确认/ }));
    await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    const writes = host.calls.filter((call) => call.route === 'goals/settings/set');
    expect(writes).toHaveLength(1);
    expect(writes[0]!.input).toMatchObject({
      input: { goalRef: goalRef('scene-goal'), autonomy: 'every_step', waitForGoalRef: null },
      meta: { expected: [{ ref: goalRef('scene-goal'), revision: 1 }] },
    });
  });
});
