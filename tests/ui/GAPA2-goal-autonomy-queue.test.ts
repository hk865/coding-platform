import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GoalConfirmDraftReceiptV1 } from '../../src/contracts/goal-card.js';
import type { GoalRef } from '../../src/contracts/ledger.js';
import { findAllClass, findButton, findClass, findElement, type BootedPage } from './helpers/boot-page.js';
import { FakeElement } from './helpers/dom.js';
import { click } from './helpers/E3N-interact.js';
import {
  bootE3N, callsTo, countRoute, descendants, goalRowNamed, hasClass, lineRows, quietPage, sentWrite, textOf, waitFor,
  type PageLog, type RecordedCall,
} from './helpers/E3N-page.js';
import { lineOrder, openW4 } from './helpers/E3N-world.js';
import { typeInto } from './helpers/E3D-page.js';
import { radio } from './helpers/E3M-world.js';
import { decideConflict, e3gSettled, openE3GW1 } from './helpers/E3G-world.js';
import { answerOf, goalCard, openPAW1, openPAW5, planReady, planCard } from './helpers/E3P-world.js';
import { openS7D2QueueWorld } from '../helpers/S7D2-queue-world.js';
import { acceptPartial, bkdControl, bkdDisplay, openBKDWorld, type BKDWorld } from '../helpers/BKD-world.js';
import { intOpenCompletedGoal, intStartNewGoalFromLine } from '../helpers/INT-world.js';
import { int2ReadPage, int2SubmitEndedGoalRequest } from '../helpers/INT2-world.js';
import { plain } from '../helpers/AG2b-collaboration-fixture.js';
import { S6A_GOAL_1, S6A_SCOPE, S6A_WORK_ROLE, type S6ARequestWorld } from '../helpers/S6A-request-fixture.js';
import type { S6AHostWorld } from '../helpers/S6A-host-fixture.js';
import { committed, ready, s7aGoalControlPins } from '../helpers/S7A-fixture.js';
import { plToolPlanOf } from '../helpers/PL-workflow-fixture.js';
import { firstPlan } from '../helpers/S7B-V-fixture.js';
import { roundStatus, secretaryAnswer, submitRound } from '../helpers/S6A-history-fixture.js';

/**
 * 7D2 GAPA2 (w2-start §7 A2, lead A2 rulings): the Main/Done head autonomy menu, the
 * adviser-queue position, the 9-2 relation on both Goals, partial acceptance and the
 * task map's "之后加的工作" row. Every state is a public route; expected words are the
 * run sheet's literals. Production A2 is not on this tree yet, so the cells that need
 * it are red today and say so in their first body comment.
 */

const ACCEPT = '接受现有结果、结束目标';
/** lead A2 1: the delivery page's own sentence, written after a 直接干预 on a completed Goal's line. */
const FOLLOW_UP = '已发给秘书。目标已经完成，会先请你确认一个接续的新目标。';
const RATIONALE = '现有结果已经够用，剩下的不做了。';

type GoalReadV1 = {
  goal: { revision: number; activePlanRevision: { planId?: string; revision?: number } | null;
    settings: { autonomy: 'every_step' | 'after_plan_confirmation'; waitForGoalRef: GoalRef | null } };
};

const worlds: Array<() => Promise<void>> = [];
afterEach(async () => { await Promise.allSettled(worlds.splice(0).map((close) => close())); });

function track(world: { close(): Promise<void> }): void {
  worlds.push(() => world.close());
}

async function goalSnapshotOf(world: Pick<S6ARequestWorld, 'post'>, goal: GoalRef): Promise<GoalReadV1> {
  return ready<GoalReadV1>(await world.post('goals/read', plain(S6A_SCOPE, goal)), 'goals/read');
}

function mainHead(root: FakeElement): FakeElement | undefined {
  return findClass(root, 'head');
}

function headSubs(root: FakeElement): FakeElement[] {
  const head = mainHead(root);
  return head === undefined ? [] : descendants(head).filter((element) => hasClass(element, 'head-sub'));
}

function autonomyButton(root: FakeElement): FakeElement | undefined {
  const head = mainHead(root);
  return head === undefined ? undefined : descendants(head).find((element) =>
    element.tagName.toLowerCase() === 'button' && element.getAttribute('role') !== 'menuitemradio'
    && (textOf(element) === '方案确认后自动' || textOf(element) === '每一步都等你确认'));
}

function autonomyItems(root: FakeElement): FakeElement[] {
  const head = mainHead(root);
  return head === undefined ? [] : descendants(head)
    .filter((element) => element.getAttribute('role') === 'menuitemradio');
}

async function openAutonomyMenu(page: BootedPage): Promise<FakeElement[]> {
  const button = autonomyButton(page.root);
  expect(button, 'the Main head carries the autonomy menu button').toBeDefined();
  click(button!);
  await waitFor(() => autonomyItems(page.root).length === 2, 3_000);
  return autonomyItems(page.root);
}

function itemNamed(items: readonly FakeElement[], name: string): FakeElement {
  const found = items.find((element) => textOf(element).includes(name));
  expect(found, `the autonomy menu has ${name}`).toBeDefined();
  return found!;
}

async function settingsWrite(log: PageLog): Promise<RecordedCall> {
  await waitFor(() => callsTo(log, 'goals/settings/set').length === 1, 5_000);
  const call = callsTo(log, 'goals/settings/set')[0]!;
  await waitFor(() => call.reply !== undefined, 5_000);
  return call;
}

function dialogOf(root: FakeElement): FakeElement | undefined {
  return findElement(root, (element) => element.getAttribute('role') === 'alertdialog'
    && findElement(element, (inner) => inner.tagName.toLowerCase() === 'textarea') !== undefined);
}

function acceptButton(root: FakeElement): FakeElement | undefined {
  const bar = findClass(root, 'goalbar');
  return bar === undefined ? undefined : findButton(bar, ACCEPT);
}

async function openAcceptDialog(page: BootedPage): Promise<FakeElement> {
  const button = acceptButton(page.root);
  expect(button, 'the goal bar draws 接受现有结果、结束目标').toBeDefined();
  click(button!);
  await waitFor(() => dialogOf(page.root) !== undefined, 3_000);
  return dialogOf(page.root)!;
}

function confirmDialog(dialog: FakeElement, rationale: string): void {
  const box = findElement(dialog, (element) => element.tagName.toLowerCase() === 'textarea')!;
  box.value = rationale;
  box.dispatch('input', { target: box, currentTarget: box });
  const buttons = descendants(dialog).filter((element) => element.tagName.toLowerCase() === 'button');
  click(buttons.at(-1)!);
}

function goalsPageRowNamed(root: FakeElement, name: string): FakeElement | undefined {
  return descendants(root).find((element) => element.tagName.toLowerCase() === 'button'
    && hasClass(element, 'gx-name') && textOf(element).includes(name));
}

function dagNode(root: FakeElement, name: string): FakeElement | undefined {
  return findElement(root, (element) => element.tagName.toLowerCase() === 'button'
    && (element.getAttribute('class') ?? '').split(/\s+/).includes('dg-node')
    && element.textContent.includes(name));
}

function outlineRowButton(root: FakeElement, name: string): FakeElement | undefined {
  return findElement(root, (element) => element.tagName.toLowerCase() === 'button'
    && (hasClass(element, 'tr-lb') || hasClass(element, 'nb'))
    && textOf(findClass(element, 'tr-name')) === name);
}

/** Opens the Goal's node detail from the outline (the DAG draws Tasks only). */
async function openGoalDetail(page: BootedPage, goalName: string): Promise<FakeElement> {
  click(findButton(page.root, '大纲')!);
  await waitFor(() => outlineRowButton(page.root, goalName) !== undefined, 5_000);
  click(outlineRowButton(page.root, goalName)!);
  await waitFor(() => textOf(findClass(page.root, 'detail')).includes(goalName), 5_000);
  return findClass(page.root, 'detail')!;
}

async function confirmGoalCard(world: { base: string; token: string; post: S6ARequestWorld['post'] }): Promise<GoalRef> {
  const plan = await bootE3N(world, 'Plan', { mode: 'controlled', gate: true });
  try {
    await planReady(plan.log);
    const card = goalCard(plan.page.root);
    expect(card, 'the Plan page draws the goal card').toBeDefined();
    click(findButton(card!, '确认目标卡')!);
    const confirmed = await answerOf(plan.log, 'goals/confirm-draft');
    expect(confirmed['status']).toBe('committed');
    const value = confirmed['value'] as { goal: { ref: GoalRef } };
    return value.goal.ref;
  } finally {
    await plan.page.restore();
  }
}

describe('GAPA2 the Main page head autonomy menu', () => {
  it('T1 choosing 每一步都等你确认 writes one goals/settings/set with the Goal pin and rereads the head', async () => {
    // Red today: the head's second `.head-sub` is the static 方案确认后自动, so there is no menu and no write.
    // After A2: the menu opens on the Goal's real value, the write carries `[Goal]`, and the reread shows the new value.
    // 具名改坏: setGoalAutonomy 送 waitForGoalRef: null 或 meta.expected 少 Goal pin；本行红。
    const { world, goal } = await openW4();
    track(world);
    const before = await goalSnapshotOf(world, goal);
    const { page, log } = await bootE3N(world, 'Main', { search: '?goal=' + goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      expect(textOf(mainHead(page.root))).toContain('方案确认后自动');
      const items = await openAutonomyMenu(page);
      expect(items).toHaveLength(2);
      click(itemNamed(items, '每一步都等你确认'));
      const call = await settingsWrite(log);
      const write = sentWrite(call);
      expect(write.input).toEqual({ goalRef: goal, autonomy: 'every_step', waitForGoalRef: null });
      expect(write.meta.expected).toEqual([{ ref: goal, revision: before.goal.revision }]);
      await waitFor(() => textOf(mainHead(page.root)).includes('每一步都等你确认'), 5_000);
    } finally {
      await page.restore();
    }
  }, 120_000);

  it('T2 a Goal waiting for the previous one keeps waitForGoalRef and pins both Goals and the earlier GoalPhase', async () => {
    // Red today: no head menu; after A2 the conflict's wait is sent back in the settings body (never null) with three pins.
    // 具名改坏: 写档位时把 waitForGoalRef 送成 null，或少前一个 Goal/GoalPhase pin；本行红。
    const opened = await openE3GW1();
    track(opened.world);
    const [first, second] = [opened.world.goals.first, opened.world.goals.second];
    const goals = await bootE3N(opened.world, 'Goals');
    try {
      await e3gSettled(goals.log, true);
      await decideConflict(goals.page, 0);
      await waitFor(() => goals.log.answers.length === 1, 3_000);
      expect((goals.log.answers[0] as { value?: { answer?: { status?: string } } }).value?.answer?.status)
        .toBe('committed');
    } finally {
      await goals.page.restore();
    }
    await expect.poll(async () => (await goalSnapshotOf(opened.world, second)).goal.settings.waitForGoalRef, { timeout: 5_000 })
      .toEqual(first);
    // W1 is the request world; the pins helper reads only `post`, so the same object is a host view at runtime.
    const secondPin = await s7aGoalControlPins(opened.world as S6AHostWorld, second);
    const firstPins = await s7aGoalControlPins(opened.world as S6AHostWorld, first);
    const { page, log } = await bootE3N(opened.world, 'Main',
      { search: '?goal=' + second.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      const items = await openAutonomyMenu(page);
      click(itemNamed(items, '每一步都等你确认'));
      const call = await settingsWrite(log);
      const write = sentWrite(call);
      expect(write.input).toEqual({ goalRef: second, autonomy: 'every_step', waitForGoalRef: first });
      expect(write.meta.expected).toEqual([secondPin[0], firstPins[0], firstPins[1]]);
      const rows = ready<{ goals: Array<{ ref: GoalRef; waitForGoalRef: GoalRef | null }> }>(
        await opened.world.post('goals/list', plain(S6A_SCOPE, { workspace: S6A_SCOPE })), 'goals/list').goals;
      expect(rows.find((row) => row.ref.goalId === second.goalId)?.waitForGoalRef).toEqual(first);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T3 the first Goal before any adoption disables the menu with the adoption warning and writes nothing', async () => {
    // Red today: no menu item; after A2 the uninitialized project (`architecture/read` current not_found) greys it.
    // 具名改坏: 不看 architectureLock，菜单项始终可点；aria-disabled/title/零写红。
    const opened = await openPAW5();
    track(opened.world);
    const goal = await confirmGoalCard(opened.world);
    const { page, log } = await bootE3N(opened.world, 'Main',
      { search: '?goal=' + goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      await waitFor(() => callsTo(log, 'architecture/read').some((call) => call.reply !== undefined), 5_000);
      const architecture = callsTo(log, 'architecture/read').find((call) => call.reply !== undefined)!;
      expect(architecture.input).toEqual({ selection: { kind: 'current' } });
      // The Host answers a missing current architecture as `{ status: 'not_found' }`, with no `code` (as E3D-17 reads it).
      expect((architecture.reply as { status?: string }).status).toBe('not_found');
      const items = await openAutonomyMenu(page);
      const other = itemNamed(items, '方案确认后自动');
      expect(other.getAttribute('aria-disabled')).toBe('true');
      expect(other.getAttribute('title')).toBe('第一个方案采用以前不能改档，改了第一次采用会失败；采用以后再改，只影响以后的动作');
      click(other);
      await quietPage(log);
      expect(countRoute(log, 'goals/settings/set')).toBe(0);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T3b a request-path Goal on an initialized project can change autonomy with one write', async () => {
    // Red today: no head menu; after A2 the ready project state leaves the item enabled and the write goes once.
    // 具名改坏: 项目 ready 时也灰掉菜单；可点与恰一条写红。
    const opened = await openPAW1();
    track(opened.world);
    const before = await goalSnapshotOf(opened.world, S6A_GOAL_1);
    expect(before.goal.activePlanRevision, 'the request-path Goal has no adopted Plan').toBeNull();
    const { page, log } = await bootE3N(opened.world, 'Main',
      { search: '?goal=' + S6A_GOAL_1.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      const items = await openAutonomyMenu(page);
      const step = itemNamed(items, '每一步都等你确认');
      expect(step.getAttribute('aria-disabled')).not.toBe('true');
      click(step);
      const call = await settingsWrite(log);
      expect((call.reply as { status?: string }).status).toBe('committed');
      expect(countRoute(log, 'goals/settings/set')).toBe(1);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T4 the Done head shows the finished Goal’s real value as a plain second head-sub', async () => {
    // Green today: openW4's Goal reads 方案确认后自动 and the Done head already writes that literal, with no menu.
    // It stays green after A2 only while the Done head keeps the value read-only (no autonomy menu).
    // 具名改坏: Done 页头写死另一档或加自治菜单；文字与无菜单断言红。
    const { world, goal } = await openW4();
    track(world);
    const { page, log } = await bootE3N(world, 'Done', { search: '?goal=' + goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      const subs = headSubs(page.root);
      expect(subs.length, 'the Done head keeps two head-subs').toBeGreaterThanOrEqual(2);
      expect(textOf(subs[1])).toBe('方案确认后自动');
      expect(autonomyButton(page.root), 'the Done head has no autonomy menu button').toBeUndefined();
      expect(autonomyItems(page.root)).toEqual([]);
    } finally {
      await page.restore();
    }
  }, 120_000);
});

describe('GAPA2 the adviser queue position', () => {
  async function openQueueWorld(): Promise<Awaited<ReturnType<typeof openS7D2QueueWorld>>> {
    const q = await openS7D2QueueWorld({ backend: 'memory', advisers: true, drafts: [
      { name: 'q1', autonomy: 'after_plan_confirmation' }, { name: 'q2', autonomy: 'after_plan_confirmation' }] });
    track(q);
    await q.setOpen('adviser', 2, 'a2-queue-cap');
    expect(await q.confirm('q1')).toMatchObject({ status: 'committed' });
    expect(await q.confirm('q2')).toMatchObject({ status: 'committed' });
    const ids = [q.goalOf('q1').goalId, q.goalOf('q2').goalId];
    await expect.poll(() => q.queueIds(), { timeout: 10_000 }).toEqual(ids);
    return q;
  }

  /** A card-confirmed Goal's objective is the draft objective plus its 完成标准 block (`confirmObjectiveText`),
   * and the rail row names the whole objective. */
  const queueGoal = (name: string): string => `S7D2 queue ${name}\n\n完成标准：\n- S7D2 queue ${name} done`;

  it('T5 two queued Goals say 第 1 位 and 第 2 位 in the rail, and the selected Goal bar repeats its position', async () => {
    // Red today: the rail sub has no queue branch and no `goals/adviser-queue` read exists; after A2 both write the positions.
    // 具名改坏: 位次从 0 起，或目标栏不接位次；第 1/2 位与 gb-why 红。
    const q = await openQueueWorld();
    const q1 = q.goalOf('q1');
    const q2 = q.goalOf('q2');
    const { page, log } = await bootE3N(q.world, 'Main', { search: '?goal=' + q2.goalId, mode: 'controlled', gate: true });
    try {
      await waitFor(() => callsTo(log, 'goals/adviser-queue').some((call) => call.reply !== undefined), 5_000);
      await quietPage(log);
      const first = goalRowNamed(page.root, queueGoal('q1'))!;
      const second = goalRowNamed(page.root, queueGoal('q2'))!;
      expect(textOf(findClass(first, 'row-sub'))).toBe('排队等参谋 · 第 1 位');
      expect(textOf(findClass(second, 'row-sub'))).toBe('排队等参谋 · 第 2 位');
      expect(textOf(findClass(page.root, 'gb-why'))).toContain('排队等参谋 · 第 2 位');
      /* w2 shot ruling 1: a queued Goal's reason spot holds its position, not 没有工作线在工作, and the bar's
         hover repeats the position the one line cuts off.
         具名改坏: goalBarTextOf 排队时照写“没有工作线在工作”，或位次不进 tip；下面两行红。 */
      expect(textOf(findClass(page.root, 'gb-why'))).not.toContain('没有工作线在工作');
      expect(findClass(page.root, 'gb-why')!.getAttribute('title')).toContain('排队等参谋 · 第 2 位');
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T6 a failed queue read writes no position, keeps the page, and logs the route', async () => {
    // Red today: the read does not exist, so the pages neither writes a position nor logs `goals/adviser-queue`.
    // 具名改坏: 读失败当空队列写 0 位；不写位次/页面照常/日志红。
    const q = await openQueueWorld();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { page, log } = await bootE3N(q.world, 'Main',
      { search: '?goal=' + q.goalOf('q2').goalId, mode: 'controlled', gate: true,
        unavailableOnce: 'goals/adviser-queue' });
    try {
      await waitFor(() => callsTo(log, 'goals/adviser-queue').some((call) => call.reply !== undefined), 5_000);
      await quietPage(log);
      expect(textOf(page.root)).not.toContain('排队等参谋');
      expect(goalRowNamed(page.root, queueGoal('q1'))).toBeDefined();
      expect(goalRowNamed(page.root, queueGoal('q2'))).toBeDefined();
      expect(textOf(findClass(page.root, 'gb-state'))).not.toBe('');
      expect(logged.mock.calls.some((args) => args[0] === 'goals/adviser-queue' && args[1] === 'unavailable')).toBe(true);
    } finally {
      logged.mockRestore();
      await page.restore();
    }
  }, 180_000);
});

describe('GAPA2 the 9-2 relations', () => {
  async function openNewGoalWorld(id: string) {
    const opened = await intOpenCompletedGoal(id);
    track(opened.world);
    const made = await intStartNewGoalFromLine(opened.world, { id, line: opened.workedLine, goal: opened.goal,
      secretary: opened.secretary, label: id, taskId: `${id}-work` });
    return { ...opened, ...made };
  }

  it('T7 the new Goal says 接着目标 1 之后加的工作 in the Goal bar and the Goals row', async () => {
    // Red today: `followsCompletedGoal` has no UI projection; after A2 both places append the relation sentence.
    // 具名改坏: 不接 followsCompletedGoal；gb-why 与 gx-line 红。
    const opened = await openNewGoalWorld('a2-92');
    const main = await bootE3N(opened.world, 'Main',
      { search: '?goal=' + opened.newGoal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(main.log);
      expect(textOf(findClass(main.page.root, 'gb-why'))).toContain('接着目标 1 之后加的工作');
    } finally {
      await main.page.restore();
    }
    const goals = await bootE3N(opened.world, 'Goals', { search: '?goal=' + opened.newGoal.goalId });
    try {
      await waitFor(() => goalsPageRowNamed(goals.page.root, 'INT a2-92 Goal') !== undefined, 5_000);
      const row = goalsPageRowNamed(goals.page.root, 'INT a2-92 Goal')!;
      expect(textOf(findClass(row, 'gx-line'))).toContain('接着目标 1 之后加的工作');
    } finally {
      await goals.page.restore();
    }
  }, 180_000);

  it('T8 the earlier Goal says 之后的工作在目标 3 in the Goal bar and the Goals row', async () => {
    // Red today: no reverse `succeededBy` projection; after A2 the same goals/list rows name the later Goal.
    // 具名改坏: 不反查 succeededBy；目标栏与目标 1 的行字红。
    // The world's goals/list numbers S6A goal two 目标 2, so the card-confirmed follow-up Goal is 目标 3 (`ordinalLabel`).
    const opened = await openNewGoalWorld('a2-92b');
    const main = await bootE3N(opened.world, 'Main',
      { search: '?goal=' + opened.goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(main.log);
      expect(textOf(findClass(main.page.root, 'gb-why'))).toContain('之后的工作在目标 3');
    } finally {
      await main.page.restore();
    }
    const goals = await bootE3N(opened.world, 'Goals', { search: '?goal=' + opened.goal.goalId });
    try {
      await waitFor(() => goalsPageRowNamed(goals.page.root, 'S6A goal one') !== undefined, 5_000);
      const row = goalsPageRowNamed(goals.page.root, 'S6A goal one')!;
      expect(textOf(findClass(row, 'gx-line'))).toContain('之后的工作在目标 3');
    } finally {
      await goals.page.restore();
    }
  }, 180_000);

  /** The line view's own composer: the `.composer` holding `#lv-input`. */
  const lineComposer = (root: FakeElement): FakeElement => findAllClass(root, 'composer')
    .find((element) => findElement(element, (child) => child.getAttribute('id') === 'lv-input') !== undefined)!;

  /** One send of `text` the way `mode` names from the open line view; the composer's foot once it is answered. */
  async function sendOnLine(page: BootedPage, log: PageLog, mode: '问一问' | '直接干预', text: string): Promise<string> {
    const route = mode === '问一问' ? 'queries/ask' : 'messages/send';
    click(radio(page.root, mode)!);
    await waitFor(() => radio(page.root, mode)?.getAttribute('aria-checked') === 'true', 3_000);
    typeInto(page.root, 'lv-input', text);
    click(findClass(lineComposer(page.root), 'send')!);
    await waitFor(() => callsTo(log, route)[0]?.reply !== undefined, 5_000);
    await quietPage(log);
    return textOf(findClass(lineComposer(page.root), 'to'));
  }

  it.each([
    ['Main', 'completed', true],
    ['Plan', 'completed', true],
    ['Main', 'unfinished', false],
  ] as const)('T8b %s, a %s Goal’s line: the foot after 直接干预 is the follow-up sentence: %s; after 问一问 never', async (board, goalKind, says) => {
    // lead A2 1 (w2 shot ruling 4): the foot under the line view's composer writes the delivery page's sentence
    // after a 直接干预 on a line of a completed Goal; a 问一问 and a Goal still in work keep the usual foot.
    // The secretary line has no Goal of its own, so the page's `?goal=` is the Goal it is read under.
    // 具名改坏: lineInterventionReceipt 不看目标阶段恒写那句（第 3 行红），或 send 在问一问时也记回执（问一问那句红）。
    const opened = await intOpenCompletedGoal('a2-receipt');
    track(opened.world);
    const row = (await lineOrder(async (route, body) => (await opened.world.post(route, body)).body))
      .indexOf(opened.secretary.ref.sessionId) + 1;
    const goal = goalKind === 'completed' ? opened.goal : opened.world.goals.second;
    const { page, log } = await bootE3N(opened.world, board, { search: '?goal=' + goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      click(descendants(lineRows(page.root)[row]!).find((element) => element.tagName.toLowerCase() === 'button')!);
      await waitFor(() => findClass(page.root, 'lv-headbar') !== undefined, 5_000);
      await quietPage(log);
      expect(await sendOnLine(page, log, '问一问', 'A2 receipt 现在做到哪')).not.toBe(FOLLOW_UP);
      const foot = await sendOnLine(page, log, '直接干预', 'A2 receipt 再加一个导出');
      expect(foot === FOLLOW_UP, 'the foot: ' + foot).toBe(says);
    } finally {
      await page.restore();
    }
  }, 180_000);
});

describe('GAPA2 partial acceptance', () => {
  async function openPartialWorld(): Promise<BKDWorld> {
    const world = await openBKDWorld();
    track({ close: async () => await world.close() });
    return world;
  }

  it('T9 接受现有结果、结束目标 sends one goals/accept-partial with reason and both pins, then rereads 部分完成', async () => {
    // Red today: the goal bar has no accept button and `goals/accept-partial` is never sent; after A2 the write and
    // the reread turn the phase to ACCEPTED_PARTIAL and remove the control.
    // 具名改坏: 不发 rationale 或 meta.expected 只带 Goal；input/pins/部分完成红。
    const w = await openPartialWorld();
    const pins = await s7aGoalControlPins(w.world, w.goal);
    const { page, log } = await bootE3N(w.world, 'Main',
      { search: '?goal=' + w.goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      const dialog = await openAcceptDialog(page);
      confirmDialog(dialog, RATIONALE);
      await waitFor(() => callsTo(log, 'goals/accept-partial').length === 1, 5_000);
      const call = callsTo(log, 'goals/accept-partial')[0]!;
      await waitFor(() => call.reply !== undefined, 5_000);
      const write = sentWrite(call);
      expect(write.input).toEqual({ goalRef: w.goal, rationale: RATIONALE });
      expect(write.meta.expected).toEqual(pins);
      expect((call.reply as { status?: string }).status).toBe('committed');
      expect((await bkdDisplay(w)).phase).toBe('ACCEPTED_PARTIAL');
      await waitFor(() => textOf(findClass(page.root, 'gb-state')).includes('部分完成'), 5_000);
      expect(acceptButton(page.root), 'the accept control disappears after the phase moves').toBeUndefined();
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T10 a paused Goal draws the accept control disabled with 目标已暂停，先继续 and sends nothing', async () => {
    // Red today: no accept control at all; after A2 PAUSED still draws it but with `aria-disabled` and the pause title.
    // 具名改坏: PAUSED 不灰或 title 换字；aria-disabled/title/零写红。
    const w = await openPartialWorld();
    expect(await bkdControl(w, 'pause', 'a2-pause-1')).toMatchObject({ status: 'committed' });
    const { page, log } = await bootE3N(w.world, 'Main',
      { search: '?goal=' + w.goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      const button = acceptButton(page.root);
      expect(button, 'the paused Goal still draws the accept control').toBeDefined();
      expect(button!.getAttribute('aria-disabled')).toBe('true');
      expect(button!.getAttribute('title')).toBe('目标已暂停，先继续');
      click(button!);
      await quietPage(log);
      expect(countRoute(log, 'goals/accept-partial')).toBe(0);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T10b a partly accepted Goal never enters the delivery page: no goals/delivery read, 目标还没完成', async () => {
    // Green today: `done.ts` only treats COMPLETED as delivered, so the page already reads no delivery and says so.
    // 具名改坏: done.ts 把 ACCEPTED_PARTIAL 当 COMPLETED；delivery 计数与“目标还没完成”红。
    const w = await openPartialWorld();
    expect(await acceptPartial(w, { rationale: RATIONALE, requestId: 'a2-partial-done' }))
      .toMatchObject({ status: 'committed' });
    expect((await bkdDisplay(w)).phase).toBe('ACCEPTED_PARTIAL');
    const { page, log } = await bootE3N(w.world, 'Done', { search: '?goal=' + w.goal.goalId, mode: 'controlled', gate: true });
    try {
      await quietPage(log);
      expect(countRoute(log, 'goals/delivery')).toBe(0);
      click(findButton(page.root, '没有做的')!);
      await waitFor(() => textOf(page.root).includes('目标还没完成'), 3_000);
    } finally {
      await page.restore();
    }
  }, 180_000);

  const busy = [
    ['the Goal is paused; a Goal that is not active is not completed', '目标已暂停，先继续再结束。'],
    ['the Goal is cancelled; a Goal that is not active is not completed', '目标已经取消，不能再结束。'],
    ['the Goal is already completed for its active Plan', '这个目标的活动计划已经记了结果，不用再结束。'],
    ['an execution is not settled yet: a2-run still running', '还有执行没停下，等它停下再结束。'],
  ] as const;

  it.each(busy)('T11 busy %j answers %s', async (reason, text) => {
    // Red today: no accept control, so no write reaches the four busy branches; after A2 each reason gets its own sentence.
    // 具名改坏: 四种 busy 都落 writeTextOf；对应句红。
    const w = await openPartialWorld();
    const { page, log } = await bootE3N(w.world, 'Main',
      { search: '?goal=' + w.goal.goalId, mode: 'controlled', gate: true,
        rejectOnce: { route: 'goals/accept-partial', code: 'busy', reason } });
    try {
      await quietPage(log);
      const dialog = await openAcceptDialog(page);
      confirmDialog(dialog, RATIONALE);
      await waitFor(() => callsTo(log, 'goals/accept-partial').length === 1, 5_000);
      const call = callsTo(log, 'goals/accept-partial')[0]!;
      await waitFor(() => call.reply !== undefined, 5_000);
      await waitFor(() => textOf(page.root).includes(text), 5_000);
    } finally {
      await page.restore();
    }
  }, 180_000);
});

describe('GAPA2 之后加的工作 on the task map', () => {
  const PENDING = '之后加的工作：1 条请求等你确认';

  function outlinePending(root: FakeElement): FakeElement | undefined {
    return descendants(root).find((element) => hasClass(element, 'tm-note')
      && textOf(element).includes('之后加的工作'));
  }

  async function assertPendingRows(page: BootedPage, goal: GoalRef, detail: FakeElement): Promise<void> {
    const row = findButton(detail, PENDING);
    expect(row, 'the node detail carries the pending-work line').toBeDefined();
    click(row!);
    expect(page.assigned()).toContain('Plan.dc.html?goal=' + goal.goalId);
    await waitFor(() => outlinePending(page.root) !== undefined, 5_000);
    const outlineRow = findButton(outlinePending(page.root)!, PENDING);
    expect(outlineRow, 'the outline carries the pending-work line').toBeDefined();
    click(outlineRow!);
    expect(page.assigned()).toContain('Plan.dc.html?goal=' + goal.goalId);
  }

  async function openMap(world: Parameters<typeof bootE3N>[0], goal: GoalRef): Promise<{ page: BootedPage; log: PageLog }> {
    const booted = await bootE3N(world, 'TaskMap', { search: '?goal=' + goal.goalId, mode: 'controlled', gate: true });
    await quietPage(booted.log);
    return booted;
  }

  it.each([
    ['one unconfirmed request', true],
    ['no waiting request', false],
  ] as const)('T12 %s: the row is written only for a positive count', async (_name, add) => {
    // Green today: the TaskMap row and its main/read count are already on the tree, so both halves pass now and stay
    // as guard rows for a positive count, its Plan address and the no-new-square rule.
    // 具名改坏: 行按有请求而非 n>0 画，或点击去 Decide；文字/地址/0 条不画红。
    const id = add ? 'a2-t12' : 'a2-t12-zero';
    const opened = await intOpenCompletedGoal(id);
    track(opened.world);
    if (add) {
      await int2SubmitEndedGoalRequest(opened.world, { commandId: id, goal: opened.goal, text: 'T12 再加一个导出' });
    }
    await expect.poll(async () => (await int2ReadPage(opened.world, { goalId: opened.goal.goalId })).pendingSourceRequests,
      { timeout: 5_000 }).toBe(add ? 1 : 0);
    const { page } = await openMap(opened.world, opened.goal);
    try {
      const detail = await openGoalDetail(page, 'S6A goal one');
      if (add) {
        await assertPendingRows(page, opened.goal, detail);
        expect(dagNode(page.root, 'T12 再加一个导出'), 'no square for the unconfirmed request').toBeUndefined();
      } else {
        expect(findButton(detail, PENDING)).toBeUndefined();
        click(findButton(page.root, '大纲')!);
        expect(outlinePending(page.root)).toBeUndefined();
      }
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('T13 the new Goal’s Plan page reads its request candidate once and draws the plan card', async () => {
    // Green today: the INT2 candidate filter and the request-driven planning round are already on the tree.
    // 具名改坏: ideasRoundOf 不按 effectiveGoal 过滤；候选读次数/计划卡红。
    const opened = await intOpenCompletedGoal('a2-t13', { requestDriver: 'on' });
    track(opened.world);
    const plan = (JSON.parse(firstPlan({ label: 'a2-t13', taskId: 'a2-t13-work',
      role: S6A_WORK_ROLE.templateId })) as { plan: Parameters<typeof plToolPlanOf>[0] }).plan;
    await opened.world.scripted.script(opened.secretary, [
      { kind: 'text', text: secretaryAnswer({ body: 'A2 T13 ideas', ideas: [
        { title: 'A2 T13 idea 1', detail: 'A2 T13 detail 1' }, { title: 'A2 T13 idea 2', detail: 'A2 T13 detail 2' }],
        goalCardDrafts: [] }) },
      { kind: 'text', text: secretaryAnswer({ body: 'A2 T13 card', goalCardDrafts: [
        { objective: 'A2 T13 Goal', completion: ['A2 T13 done'], autonomy: 'after_plan_confirmation', screening: null }] }) },
      { kind: 'calls', calls: [{ callId: 'a2-t13-plan', name: 'submit_plan_round',
        args: { answerKind: 'plan', summary: 'A2 T13 summary', plan: plToolPlanOf(plan) } }] },
    ]);
    // The R2 body addressed to the secretary: with `requestDriver: 'on'` the driver claims and runs it, but a
    // recipient-less submit has no owner for the driver to run (int2SubmitEndedGoalRequest ends with no answer).
    const submitted = await submitRound(opened.world, { commandId: 'a2-t13', goalId: opened.goal.goalId,
      text: 'A2 T13 再加一个导出', continues: null, recipient: opened.secretary });
    await opened.world.waitForRequest(submitted.requestRoot,
      (view) => roundStatus(view, submitted.round) === 'ended', 'the ideas round');
    const selected = await opened.world.selectIdea({ commandId: 'a2-t13-select', round: submitted.round, index: 0 });
    if (selected.status !== 'queued') {
      throw new Error(`GAPA2: the idea selection was refused: ${JSON.stringify(selected)}`);
    }
    const cardView = await opened.world.waitForRequest(submitted.requestRoot, (view) => {
      const round = view.rounds.find((entry) => entry.ref.queryJobId === selected.followupRound.queryJobId);
      return round !== undefined && round.status === 'ended' && round.goalCardDrafts.length === 1;
    }, 'the card round');
    const card = cardView.rounds.find((entry) => entry.ref.queryJobId === selected.followupRound.queryJobId)!
      .goalCardDrafts[0]!;
    const newGoal = committed<GoalConfirmDraftReceiptV1>(await opened.world.post('goals/confirm-draft',
      plain(S6A_SCOPE, { commandId: 'a2-t13-confirm', round: selected.followupRound, index: card.index })),
    'the Goal card').goal.ref;
    await opened.world.waitForRequest(submitted.requestRoot, (view) => view.rounds.some((round) =>
      round.kind === 'followup' && round.ref.queryJobId !== submitted.round.queryJobId
      && round.ref.queryJobId !== selected.followupRound.queryJobId && round.status === 'ended'),
    'the planning round the confirmation schedules');
    const { page, log } = await bootE3N(opened.world, 'Plan',
      { search: '?goal=' + newGoal.goalId, mode: 'controlled', gate: true });
    try {
      await planReady(log);
      expect(countRoute(log, 'plans/request-candidate')).toBe(1);
      expect(planCard(page.root), 'the Plan page draws the request candidate card').toBeDefined();
    } finally {
      await page.restore();
    }
  }, 240_000);

  it('lead A2 6 an ACCEPTED_PARTIAL Goal shows 之后加的工作 on the task map and still draws no square', async () => {
    // Green today on this tree: fd2ad4f2 already reads `main/read` for COMPLETED and ACCEPTED_PARTIAL. It is the guard
    // for A2 keeping ACCEPTED_PARTIAL in the ended set; the row's address and the no-square rule are the same as T12.
    // 具名改坏: 已结束集合漏 ACCEPTED_PARTIAL；节点详情/大纲行红。
    const w = await openBKDWorld();
    track({ close: async () => await w.close() });
    expect(await acceptPartial(w, { rationale: RATIONALE, requestId: 'a2-lead6-partial' }))
      .toMatchObject({ status: 'committed' });
    expect((await bkdDisplay(w)).phase).toBe('ACCEPTED_PARTIAL');
    await int2SubmitEndedGoalRequest(w.world, { commandId: 'a2-lead6-r2', goal: w.goal, text: 'A2 lead 6 再加一个导出' });
    await expect.poll(async () => (await int2ReadPage(w.world, { goalId: w.goal.goalId })).pendingSourceRequests,
      { timeout: 5_000 }).toBe(1);
    const { page } = await openMap(w.world, w.goal);
    try {
      const detail = await openGoalDetail(page, 'S6A goal one');
      await assertPendingRows(page, w.goal, detail);
      expect(dagNode(page.root, 'A2 lead 6 再加一个导出')).toBeUndefined();
    } finally {
      await page.restore();
    }
  }, 180_000);
});
