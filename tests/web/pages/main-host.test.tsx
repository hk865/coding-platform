/**
 * 主对话 on a real Host (fe2cut §3 item 24): the page in jsdom, its requests answered by an in-process S6A Host world.
 * Each test clicks the page's own control, checks the Host took what the page sent (`committed`/`queued`), and that
 * the page shows the result read back through the change stream. Expected values are the deleted tests' own:
 * E3U-main-thread T-A02, E3N-4-goal-control N30–N32, E3P-5-plan PA-36, E3U-main-card T-A08/T-A09 (item 18), GAPB-9 B9-2/B9-3
 * (item 19) and NRU-node-review U2–U4.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as DNR from '../../helpers/S7D2-DNR-node-world.js';
import * as E3N from '../helpers/E3N-world.js';
import { openOnHost } from '../helpers/real-page.js';
import * as Worlds from '../helpers/write-worlds.js';


const GOAL = 'ag2b-goal';
/** The first find waits for the page's chunk and first reads. */
const LOAD = { timeout: 15_000 };
const goalBar = () => within(screen.getByRole('group', { name: '目标状态' }));
const SLOW = 240_000;
const card = async () => within(await screen.findByRole('region', { name: '要决定' }, LOAD));
/** Opens this Goal's first waiting card from the Goal bar's 需要你决定 n. */
async function openFirstCard(user: ReturnType<typeof openOnHost>['user']) {
  /* the Goal bar's own button: the rail's 需要你决定 row is a link to the Decide page */
  const bar = within(await screen.findByRole('group', { name: '目标状态' }, LOAD));
  await user.click(await bar.findByRole('button', { name: /^需要你决定 \d+$/ }, LOAD));
  return await card();
}

describe('主对话 on a real Host: the composer and the Goal bar', () => {
  it('T-A02: 发送 queues one request on the page’s Goal and the thread keeps the words after the reread', async () => {
    const { world } = await E3N.openW1();
    const page = openOnHost(world, `/main?goal=${GOAL}`, { close: () => world.close() });
    const box = await screen.findByRole('textbox', { name: '发给秘书' }, LOAD);
    await page.user.type(box, '请总结');
    const send = screen.getByRole('button', { name: '发送' });
    /* 具名改坏 (fixed here): 发送 looked on before the navigation was read and the click was lost */
    await waitFor(() => expect(send).toHaveAttribute('aria-disabled', 'false'));
    await page.user.click(send);
    /* 具名改坏: the composer sends `messages/user-send` instead; the submit count and `queued` fail. */
    await waitFor(() => expect(page.callsTo('requests/submit')).toHaveLength(1));
    const [submit] = page.callsTo('requests/submit');
    expect(submit!.input).toEqual({ commandId: expect.any(String), goalId: GOAL, text: '请总结', continues: null,
      recipient: null, references: [] });
    expect(page.status(submit)).toBe('queued');
    /* the Host's change makes the page read `main/read` again; the bubble is the stored request then */
    await waitFor(() => expect(page.callsTo('main/read').length).toBeGreaterThan(1), { timeout: 10_000 });
    expect(within(document.querySelector<HTMLElement>('.thread')!).getByText('请总结')).toBeInTheDocument();
    expect(page.callsTo('requests/ask')).toEqual([]);
  }, 60_000);

  it('N30–N32: 暂停, 继续 and the confirmed 取消 each commit with the Goal and GoalPhase pins and the bar follows', async () => {
    const { world } = await E3N.openW1();
    const page = openOnHost(world, `/main?goal=${GOAL}`, { close: () => world.close() });
    const pins = (goal: number) => [
      { ref: { aggregateType: 'Goal', projectId: world.scope.projectId, goalId: GOAL }, revision: goal },
      { ref: { aggregateType: 'GoalPhase', projectId: world.scope.projectId, goalId: GOAL }, revision: 0 },
    ];
    const controls = () => page.callsTo('goals/control');
    await page.user.click(await screen.findByRole('button', { name: '暂停' }, LOAD));
    await waitFor(() => expect(controls()).toHaveLength(1));
    expect(controls()[0]!.input).toMatchObject({ control: 'pause', reason: null });
    /* 具名改坏: the bar drops the GoalPhase pin; the Host answers `invalid` and the status line fails. */
    expect(controls()[0]!.meta.expected).toEqual(pins(1));
    expect(page.status(controls()[0])).toBe('committed');
    expect(await goalBar().findByText(/已暂停/, {}, { timeout: 10_000 })).toBeInTheDocument();

    await waitFor(() => expect(goalBar().getByRole('button', { name: '继续' })).not.toHaveAttribute('aria-disabled', 'true'));
    await page.user.click(goalBar().getByRole('button', { name: '继续' }));
    await waitFor(() => expect(controls()).toHaveLength(2));
    /* 具名改坏: 继续 reuses the pause's pins (Goal@1); the Host answers `revision_conflict`. */
    expect(controls()[1]!.meta.expected).toEqual(pins(2));
    expect(page.status(controls()[1])).toBe('committed');
    await waitFor(() => expect(goalBar().queryByText(/已暂停/)).toBeNull(), { timeout: 10_000 });

    await waitFor(() => expect(goalBar().getByRole('button', { name: '暂停' })).not.toHaveAttribute('aria-disabled', 'true'));
    await page.user.click(goalBar().getByRole('button', { name: '取消' }));
    await page.user.click(await screen.findByRole('button', { name: '不取消' }));
    expect(controls()).toHaveLength(2);
    await page.user.click(goalBar().getByRole('button', { name: '取消' }));
    await page.user.click(await screen.findByRole('button', { name: '取消目标' }));
    await waitFor(() => expect(controls()).toHaveLength(3));
    expect(controls()[2]!.input).toMatchObject({ control: 'cancel' });
    expect(controls()[2]!.meta.expected).toEqual(pins(3));
    expect(page.status(controls()[2])).toBe('committed');
    expect(await goalBar().findByText(/已取消/, {}, { timeout: 10_000 })).toBeInTheDocument();
  }, 90_000);
});

describe('主对话 on a real Host: the ideas card', () => {
  it('PA-36: 采用方案 A selects idea 0 of the ideas round; once selected it is off and a second click sends nothing', async () => {
    const opened = await Worlds.openPAW1();
    const page = openOnHost(opened.world, `/main?goal=${GOAL}`, { close: () => opened.world.close() });
    const adopt = await screen.findByRole('button', { name: '采用方案 A' }, LOAD);
    expect(adopt).not.toHaveAttribute('aria-disabled', 'true');
    /* the selection's follow-up round is answered, so the ideas round stops being the last answered one */
    await opened.world.scripted.script(opened.secretary, [{ kind: 'text', text: 'PA follow-up answer' }]);
    await page.user.click(adopt);
    await waitFor(() => expect(page.callsTo('requests/select-idea')).toHaveLength(1));
    const [select] = page.callsTo('requests/select-idea');
    /* 具名改坏: 采用 sends the second idea's index; `index: 0` fails. */
    expect(select!.input).toMatchObject({ round: opened.round, index: 0 });
    expect(page.status(select)).toBe('queued');
    expect(await screen.findByText('PA follow-up answer', {}, { timeout: 20_000 })).toBeInTheDocument();
    const again = screen.getByRole('button', { name: '采用方案 A' });
    await waitFor(() => expect(again).toHaveAttribute('aria-disabled', 'true'));
    await page.user.click(again);
    expect(page.callsTo('requests/select-idea')).toHaveLength(1);
  }, 120_000);
});

describe('主对话 on a real Host: the card slot', () => {
  it('T-A08: the conflict card waits for an option, then 调整顺序 answers with the later Goal first and the card’s pins', async () => {
    const lib = Worlds;
    const w = await lib.openE3GW1();
    const conflict = (await lib.waitingCards(w.world)).find((entry) => entry.source.kind === 'goal_conflict')!;
    const page = openOnHost(w.world, `/main?goal=${(conflict.subject as { goalRef: { goalId: string } }).goalRef.goalId}`, { close: () => w.world.close() });
    const slot = await openFirstCard(page.user);
    /* 具名改坏: 确定 loses its "an option is picked" guard; the zero count fails. */
    await page.user.click(slot.getByRole('button', { name: '确定' }));
    expect(page.callsTo('decisions/answer')).toEqual([]);
    await page.user.click(slot.getAllByRole('radio')[1]!);
    await page.user.click(slot.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(page.callsTo('decisions/answer')).toHaveLength(1));
    const [answer] = page.callsTo('decisions/answer');
    expect(answer!.input['selection']).toEqual({ kind: 'conflict_order', goalOrder: [w.world.goals.second, w.world.goals.first] });
    expect(answer!.meta.expected).toEqual(conflict.source.pins);
    expect(answer!.reply).toMatchObject({ status: 'ready', value: { state: 'applied', answer: { status: 'committed' } } });
    /* M1: an answered card closes and the composer comes back */
    expect(await screen.findByRole('textbox', { name: '发给秘书' }, LOAD)).toBeInTheDocument();
  }, SLOW);

  it('T-A09 (item 18): 问秘书 on a card with requestRef asks that round with the card’s pins and your words only', async () => {
    const lib = Worlds;
    const opened = await lib.openOldAnswerWorld();
    const candidate = (await lib.waitingCards(opened.world)).find((entry) => entry.source.kind === 'candidate')!;
    const page = openOnHost(opened.world, `/main?goal=${GOAL}`, { close: () => opened.world.close() });
    let slot = await openFirstCard(page.user);
    for (let turns = 0; turns < 5 && slot.queryByText(/改计划|定第一版计划/) === null; turns += 1) {
      await page.user.click(slot.getByRole('button', { name: '下一条' }));
      slot = await card();
    }
    await page.user.click(slot.getByRole('button', { name: '问秘书' }));
    const box = await screen.findByRole('textbox', { name: '发给秘书' });
    await page.user.type(box, '这个卡怎么办');
    await page.user.click(screen.getByRole('button', { name: '发送' }));
    /* 具名改坏: the ask goes through `requests/submit`; the ask count fails. */
    await waitFor(() => expect(page.callsTo('requests/ask')).toHaveLength(1));
    const [ask] = page.callsTo('requests/ask');
    expect(ask!.input).toMatchObject({ round: candidate.requestRef, cardRefs: candidate.source.pins, regenerate: false, text: '这个卡怎么办' });
    expect(page.status(ask)).toBe('queued');
    expect(page.callsTo('requests/submit')).toEqual([]);
    expect(await within(document.querySelector<HTMLElement>('.thread')!).findByText('这个卡怎么办', {}, LOAD)).toBeInTheDocument();
  }, SLOW);

  it('B9-2 (item 19): a card with a task opens 任务图 at that task and reads its detail', async () => {
    const lib = Worlds;
    const h = await lib.openCapWorld();
    const waiting = await lib.taskCardOf(h, 'ag2b-work');
    const page = openOnHost({ base: h.host.base, token: h.host.token }, `/main?goal=${GOAL}`, { close: () => h.dispose() });
    let slot = await openFirstCard(page.user);
    const path = () => document.querySelector<HTMLElement>('section.decision button.ellipsis');
    for (let turns = 0; turns < 5 && path()?.getAttribute('aria-disabled') === 'true'; turns += 1) {
      await page.user.click(slot.getByRole('button', { name: '下一条' }));
      slot = await card();
    }
    const before = page.calls.length;
    await page.user.click(path()!);
    /* 具名改坏: the path stays inert (or only selects); the tab, the detail read and the title each fail. */
    await waitFor(() => expect(screen.getByRole('tab', { name: '任务图' })).toHaveAttribute('aria-selected', 'true'));
    await waitFor(() => expect(page.calls.slice(before).some((call) => call.route === 'graph/detail')).toBe(true), LOAD);
    const read = page.calls.slice(before).find((call) => call.route === 'graph/detail')!;
    expect(read.input).toMatchObject({ section: 'summary', node: { kind: 'task', ref: { taskId: waiting.taskRef?.taskId } } });
    expect(page.status(read)).toBe('ready');
    expect(await within(document.querySelector<HTMLElement>('aside.panel')!).findAllByText('Independent work ag2b-work', {}, LOAD))
      .not.toHaveLength(0);
  }, SLOW);

  it('B9-3 (item 19): a conflict card opens 架构图 on the current work, drawing the two files both Goals change', async () => {
    const lib = Worlds;
    const w = await lib.openE3GW1();
    const conflict = (await lib.waitingCards(w.world)).find((entry) => entry.source.kind === 'goal_conflict')!;
    const page = openOnHost(w.world, `/main?goal=${(conflict.subject as { goalRef: { goalId: string } }).goalRef.goalId}`, { close: () => w.world.close() });
    await openFirstCard(page.user);
    const before = page.calls.length;
    await page.user.click(document.querySelector<HTMLElement>('section.decision button.ellipsis')!);
    /* 具名改坏: the conflict path opens 任务图 as Decide's does, or sets 只看当前工作; the tab or the read fails. */
    await waitFor(() => expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true'));
    await waitFor(() => expect(page.calls.slice(before).some((call) => call.route === 'architecture/read')).toBe(true), LOAD);
    expect(page.calls.slice(before).find((call) => call.route === 'architecture/read')!.input).toMatchObject({ selection: { kind: 'current' } });
    expect(page.callsTo('architecture/work-scope')).toEqual([]);
    const panel = within(document.querySelector<HTMLElement>('aside.panel')!);
    expect(await panel.findByText('core-routes.ts', {}, LOAD)).toBeInTheDocument();
    expect(panel.getByText('views.ts')).toBeInTheDocument();
  }, SLOW);
});

describe('主对话 on a real Host: the node review card (NR-U)', () => {
  const openNode = async (label: string, clean = false) => {
    const lib = DNR;
    const w = await lib.openDNRPendingNode(label);
    if (clean) lib.gitOut(w, 'checkout', '--', 'src/module.ts');
    const page = openOnHost(w.world, `/main?goal=${w.goal.goalId}`, { close: () => w.close() });
    const slot = await openFirstCard(page.user);
    expect(await slot.findByText(`「Independent work ${label}-a」做完了，等你审`, {}, LOAD)).toBeInTheDocument();
    return { lib, w, page, slot };
  };

  it('U2: 通过并提交 commits the row’s files with your message and two pins; git has one more commit and the receipt says so', async () => {
    const { lib, w, page, slot } = await openNode('nru2');
    const before = lib.headCount(w);
    const files = (await lib.nrbRow(w, 'nru2-a')).files.map(({ path, blob }) => ({ path, blob }));
    const note = slot.getByRole('textbox', { name: /^提交说明/ });
    await page.user.clear(note);
    await page.user.type(note, 'DRAFT');
    await page.user.click(slot.getByRole('button', { name: '通过并提交' }));
    await waitFor(() => expect(page.callsTo('nodes/commit')).toHaveLength(1), LOAD);
    const [commit] = page.callsTo('nodes/commit');
    /* 具名改坏: `reviewed` goes out empty; the Host refuses and the list fails. */
    expect(commit!.input).toMatchObject({ decision: 'commit', message: 'DRAFT', reviewed: files });
    expect(commit!.meta.expected).toHaveLength(2);
    expect(page.status(commit)).toBe('committed');
    expect(await screen.findByText(/^已提交「Independent work nru2-a」：1 个文件，提交 .+，没有推送$/, {}, LOAD)).toBeInTheDocument();
    expect(lib.headCount(w)).toBe(before + 1);
    expect(screen.queryByRole('region', { name: '要决定' })).toBeNull();
  }, SLOW);

  it('U3: a clean working tree turns the action into 认可, which acknowledges with message null and makes no commit', async () => {
    const { lib, w, page, slot } = await openNode('nru3', true);
    const before = lib.headCount(w);
    await page.user.click(await slot.findByRole('button', { name: '认可' }, LOAD));
    await waitFor(() => expect(page.callsTo('nodes/commit')).toHaveLength(1), LOAD);
    const [ack] = page.callsTo('nodes/commit');
    /* 具名改坏: 认可 sends `commit`; the decision fails (and git would get a commit). */
    expect(ack!.input).toMatchObject({ decision: 'acknowledge', message: null });
    expect(page.status(ack)).toBe('committed');
    expect(await screen.findByText('已认可「Independent work nru3-a」：1 个文件和最近一次提交一样，不用再提交', {}, LOAD)).toBeInTheDocument();
    expect(lib.headCount(w)).toBe(before);
  }, SLOW);

  it('U4: 退回去改 sends the reason, makes no commit, and the conversation keeps the exact return receipt', async () => {
    const { lib, w, page, slot } = await openNode('nru4');
    const before = lib.headCount(w);
    await page.user.click(slot.getByRole('button', { name: '退回去改' }));
    await page.user.type(slot.getByRole('textbox', { name: '哪里不对' }), '这里不对');
    await page.user.click(slot.getByRole('button', { name: '退回重做' }));
    await waitFor(() => expect(page.callsTo('nodes/rework')).toHaveLength(1), LOAD);
    const [rework] = page.callsTo('nodes/rework');
    /* 具名改坏: the reason is cut to its first two characters; the reason fails. */
    expect(rework!.input).toMatchObject({ reason: '这里不对', taskRef: { taskId: 'nru4-a' } });
    expect(rework!.meta.expected).toHaveLength(2);
    expect(page.status(rework)).toBe('committed');
    expect(page.callsTo('nodes/commit')).toEqual([]);
    expect(await screen.findByText(/已退回「Independent work nru4-a」重做：这里不对。这次的改动留在工作区。/, {}, LOAD)).toBeInTheDocument();
    expect(lib.headCount(w)).toBe(before);
  }, SLOW);
});
