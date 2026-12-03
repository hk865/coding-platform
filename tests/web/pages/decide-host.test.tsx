/**
 * 需要你决定 on a real Host (fe2cut §3 items 17 and 24): the page in jsdom, its writes answered by the Host worlds the
 * deleted rows opened (E3G W1's conflict, one Host scenario per stop reason, Y3's no_new_basis stop). Each test acts
 * through the card, checks the Host committed what the page sent, and that the reread queue no longer shows the
 * card. Inputs and expected values are the deleted tests' own: E3D-4 D24/D25/D30/D35/D35b, E3D-5 D21/D23/D27/D36/D37,
 * E3D-16-stop-card ①.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { HostScenario } from '../../scenarios/harness.js';
import { openOnHost, type RealCall } from '../helpers/real-page.js';
import * as Worlds from '../helpers/write-worlds.js';

const SLOW = 240_000;
const LOAD = { timeout: 20_000 };

type User = ReturnType<typeof openOnHost>['user'];
const cardEl = () => document.querySelector<HTMLElement>('section.decision');
const stepConfirm = (name: string) => within(document.querySelector<HTMLElement>('.dc-foot')!).getByRole('button', { name });
const isOff = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true';
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const waitingRows = () => [...(screen.queryByRole('group', { name: '要决定' })?.querySelectorAll<HTMLElement>('.row') ?? [])];

/** Opens the first waiting card that offers `name` (the old `openCardWith`) and returns that action. */
async function openCardWith(user: User, name: string): Promise<HTMLElement> {
  await screen.findByRole('group', { name: '要决定' }, LOAD);
  const offered = () => (cardEl() === null ? null : within(cardEl()!).queryByRole('button', { name }));
  for (const row of [null, ...waitingRows()]) {
    if (row !== null) await user.click(row);
    const found = await waitFor(() => { const button = offered(); if (button === null) throw new Error(name); return button; },
      { timeout: 2_000 }).catch(() => null);
    if (found !== null) return found;
  }
  throw new Error(`no waiting card offers ${name}: ${waitingRows().map((row) => row.textContent).join(' | ')}`);
}

const onScenario = (h: HostScenario) => openOnHost({ base: h.host.base, token: h.host.token }, '/decide', { close: () => h.dispose() });
const pinTypes = (call: RealCall | undefined) =>
  call!.meta.expected!.map((pin) => (pin as { ref: { aggregateType: string } }).ref.aggregateType);

describe('需要你决定 on a real Host: answers and the Goal interruption', () => {
  it('D30: waiting for the earlier Goal answers the conflict with the card’s pins; the Host commits and the card leaves', async () => {
    const w = await Worlds.openE3GW1();
    const pins = await Worlds.e3gCardPins(w.world);
    const page = openOnHost(w.world, '/decide', { close: () => w.world.close() });
    await screen.findByRole('group', { name: '要决定' }, LOAD);
    await page.user.click(waitingRows().find((row) => row.textContent?.includes('冲突'))!);
    const go = within(cardEl()!).getByRole('button', { name: '确定' });
    expect(isOff(go)).toBe(true);
    await page.user.click(within(cardEl()!).getAllByRole('radio')[0]!);
    await page.user.click(go);
    await waitFor(() => expect(page.callsTo('decisions/answer')).toHaveLength(1));
    const [answer] = page.callsTo('decisions/answer');
    expect(answer!.input['selection']).toMatchObject({ kind: 'conflict_wait' });
    /* 具名改坏: the answer carries pins of its own instead of the card's; the Host answers `revision_conflict`. */
    expect(answer!.meta.expected).toEqual(pins);
    /* the answer is one receipt: the person's answer, the order it acts out and its application, applied */
    expect(answer!.reply).toMatchObject({ status: 'ready', value: { state: 'applied', answer: { status: 'committed' },
      action: { status: 'committed' }, application: { status: 'committed' } } });
    await waitFor(() => expect(waitingRows().some((row) => row.textContent?.includes('冲突'))).toBe(false), { timeout: 15_000 });
  }, SLOW);

  it('D24: 继续 on the Goal interruption starts the Goal’s driver (not a requeue) and the card leaves', async () => {
    const h = await Worlds.openInterruptedWorld();
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '继续'));
    await waitFor(() => expect(page.callsTo('workflow/driver-start')).toHaveLength(1), { timeout: 10_000 });
    const [start] = page.callsTo('workflow/driver-start');
    expect((start!.input as { advance: Record<string, unknown> }).advance).toMatchObject({ kind: 'select_work',
      goalRef: { aggregateType: 'Goal', projectId: 'ag2b-collab-project', goalId: 'ag2b-goal' } });
    /* 具名改坏: 继续 goes through `tasks/requeue`; the driver-start count and `ready` fail. */
    expect(page.status(start)).toBe('ready');
    expect(page.callsTo('tasks/requeue')).toEqual([]);
    await waitFor(() => expect(waitingRows()).toHaveLength(0), { timeout: 20_000 });
  }, SLOW);
});

describe('需要你决定 on a real Host: the stop card’s steps (fe2cut item 17)', () => {
  it('D35/D35b: the last budget again keeps 确认重新入队 off with the hint; 500M goes out in tokens and the Host requeues', async () => {
    const h = await Worlds.openBudgetWorld();
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '重新入队'));
    await page.user.type(field('dc-reason'), '先看预算');
    await page.user.clear(field('dc-budget'));
    await page.user.type(field('dc-budget'), '400000K');
    expect(screen.getByText('要大于上次的 400000K')).toBeInTheDocument();
    /* 具名改坏: the minimum is not compared and the last budget goes out; the zero count fails. */
    expect(isOff(stepConfirm('确认重新入队'))).toBe(true);
    await page.user.click(stepConfirm('确认重新入队'));
    expect(page.callsTo('tasks/requeue')).toEqual([]);
    await page.user.clear(field('dc-budget'));
    await page.user.type(field('dc-budget'), '500M');
    await page.user.click(stepConfirm('确认重新入队'));
    await waitFor(() => expect(page.callsTo('tasks/requeue')).toHaveLength(1), { timeout: 10_000 });
    const [requeue] = page.callsTo('tasks/requeue');
    /* 具名改坏: `500M` goes out as 500; the budget fails (and the Host refuses a budget under the minimum). */
    expect(requeue!.input['budget']).toEqual({ tokenBudget: 500_000_000, deadline: null });
    expect(requeue!.input['reason']).toBe('先看预算');
    expect(page.status(requeue)).toBe('committed');
  }, SLOW);

  it('D25: 核对未知结果 sends the Run, the person’s judgement and only the Run pin; the Host commits', async () => {
    const h = await Worlds.openUnknownWorld();
    const taskCard = await Worlds.taskCardOf(h, 'ag2b-work');
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '核对未知结果'));
    expect(isOff(stepConfirm('认定执行已中断'))).toBe(true);
    await page.user.type(field('dc-reason'), '看过 catalog-service.ts 的改动，按中断处理');
    await page.user.click(stepConfirm('认定执行已中断'));
    await waitFor(() => expect(page.callsTo('executions/resolve-unknown')).toHaveLength(1), { timeout: 10_000 });
    const [attest] = page.callsTo('executions/resolve-unknown');
    expect(attest!.input).toMatchObject({ runRef: taskCard.runRef, reason: '看过 catalog-service.ts 的改动，按中断处理' });
    /* 具名改坏: the page builds `kernelTurnOpen` itself; the key list fails. */
    expect(Object.keys(attest!.input).filter((key) => ['kernelTurnOpen', 'inputsConfirmed', 'review'].includes(key))).toEqual([]);
    expect(pinTypes(attest)).toEqual(['Run']);
    expect(page.status(attest)).toBe('committed');
  }, SLOW);

  it('D36/D37/D21: 添加修复任务 waits for a name and a ticked check, then adds one required work Task like the failed one', async () => {
    const lib = Worlds;
    const h = await lib.openCapWorld();
    const plan = await lib.activePlan(h);
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '添加修复任务'));
    /* D36: an empty name keeps the confirm off */
    await page.user.clear(field('dc-name'));
    expect(isOff(stepConfirm('添加修复任务'))).toBe(true);
    await page.user.type(field('dc-name'), '修 gate 检查');
    /* D37: every failing check unticked keeps it off until one is ticked again; the check's id never shows */
    const boxes = within(cardEl()!).getAllByRole('checkbox');
    expect(document.querySelector('.dc-checks')!.textContent).not.toContain('ag2b-static');
    for (const box of boxes) if ((box as HTMLInputElement).checked) await page.user.click(box);
    expect(isOff(stepConfirm('添加修复任务'))).toBe(true);
    await page.user.click(stepConfirm('添加修复任务'));
    expect(page.callsTo('plans/propose')).toEqual([]);
    await page.user.click(boxes[0]!);
    expect(isOff(stepConfirm('添加修复任务'))).toBe(false);
    await page.user.click(stepConfirm('添加修复任务'));
    await waitFor(() => expect(page.callsTo('plans/apply')).toHaveLength(1), { timeout: 10_000 });
    expect(page.calls.map((call) => call.route).filter((route) => route === 'plans/propose' || route === 'plans/apply'))
      .toEqual(['plans/propose', 'plans/apply']);
    /* 具名改坏: the new Task has no assignment; the owner answers `incomplete` and `committed` fails. */
    expect(page.status(page.callsTo('plans/propose')[0])).toBe('committed');
    expect(page.status(page.callsTo('plans/apply')[0])).toBe('committed');
    const draft = page.callsTo('plans/propose')[0]!.input['draft'] as Record<string, unknown>;
    expect(draft['planRevision']).toBe(plan.planRevision + 1);
    const known = new Set(plan.tasks.map((task) => task['taskId']));
    const added = (draft['tasks'] as Array<Record<string, unknown>>).filter((task) => !known.has(task['taskId']));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ taskKind: 'work', requirementLevel: 'required', disposition: 'active', title: '修 gate 检查' });
    expect((draft['assignments'] as Array<Record<string, unknown>>).filter((entry) => entry['taskId'] === added[0]!['taskId']))
      .toEqual([{ taskId: added[0]!['taskId'], role: 'builder', instruction: '修 gate 检查：让失败的检查 ag2b-static 通过' }]);
  }, SLOW);

  it('D27: 恢复任务 on the deferred Task proposes it active again and adopts it', async () => {
    const lib = Worlds;
    const h = await lib.openDeferredWorld();
    const plan = await lib.activePlan(h);
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '恢复任务'));
    if (document.querySelector('.dc-foot') !== null && within(document.querySelector<HTMLElement>('.dc-foot')!)
      .queryByRole('button', { name: '恢复任务' }) !== null) await page.user.click(stepConfirm('恢复任务'));
    await waitFor(() => expect(page.callsTo('plans/apply')).toHaveLength(1), { timeout: 10_000 });
    const sent = page.callsTo('plans/propose')[0]!.input as { draft: { planRevision: number; tasks: Array<Record<string, unknown>> };
      reason: { affectedTaskIds?: string[] } };
    /* 具名改坏: 恢复 sends `deferred`; the disposition fails. */
    expect(sent.draft.tasks.find((task) => task['taskId'] === 'ag2b-work')?.['disposition']).toBe('active');
    expect(sent.draft.planRevision).toBe(plan.planRevision + 1);
    expect(sent.reason.affectedTaskIds).toContain('ag2b-work');
    expect(page.status(page.callsTo('plans/propose')[0])).toBe('committed');
    expect(page.status(page.callsTo('plans/apply')[0])).toBe('committed');
  }, SLOW);

  it('D23: 取消任务 proposes the Task cancelled with no replacement and adopts it', async () => {
    const lib = Worlds;
    const h = await lib.openBudgetWorld();
    const page = onScenario(h);
    await page.user.click(await openCardWith(page.user, '取消任务'));
    await page.user.click(stepConfirm('取消任务'));
    await waitFor(() => expect(page.callsTo('plans/apply')).toHaveLength(1), { timeout: 10_000 });
    const task = (page.callsTo('plans/propose')[0]!.input['draft'] as { tasks: Array<Record<string, unknown>> })
      .tasks.find((entry) => entry['taskId'] === 'ag2b-work');
    /* 具名改坏: 取消 also sends `deferred`; the disposition fails. */
    expect(task?.['disposition']).toBe('cancelled');
    expect(Object.keys(task ?? {})).not.toContain('replacedByTaskId');
    expect(page.status(page.callsTo('plans/propose')[0])).toBe('committed');
    expect(page.status(page.callsTo('plans/apply')[0])).toBe('committed');
  }, SLOW);

  it('①: 撤回这些检查并重新检查 withdraws the named check, then re-verifies with the round and no note', async () => {
    const lib = Worlds;
    const { project, goal } = await lib.openWithdrawWorld();
    const page = openOnHost(project.world, '/decide?goal=' + goal.goalId, { close: () => project.close() });
    await page.user.click(await openCardWith(page.user, '撤回这些检查并重新检查'));
    /* polish 121-178 第 4 包: the command in Code, apart from its range and source */
    const cell = document.querySelector('dl.dc-facts[aria-label="已知的事实"] > dd')!;
    expect([cell.firstChild?.textContent, cell.querySelector('.code-box code')?.textContent]).toEqual(['全部任务 · 已批准清单', 'false']);
    await page.user.click(stepConfirm('撤回并重新检查'));
    await waitFor(() => expect(page.callsTo('verification/reverify')).toHaveLength(1), { timeout: 15_000 });
    const withdraw = page.callsTo('settings/checks/withdraw');
    expect(withdraw).toHaveLength(1);
    expect(withdraw[0]!.input).toMatchObject({ checkId: 'wd-bad' });
    expect(page.status(withdraw[0])).toBe('ready');
    /* 具名改坏: the reverify goes first; the order fails. */
    const routes = page.calls.map((call) => call.route);
    expect(routes.indexOf('settings/checks/withdraw')).toBeLessThan(routes.indexOf('verification/reverify'));
    const reverify = page.callsTo('verification/reverify')[0]!;
    expect(reverify.input['note']).toBeUndefined();
    expect(reverify.meta.expected).toHaveLength(1);
    expect(page.status(page.callsTo('verification/reverify')[0])).toBe('committed');
  }, 400_000);
});
