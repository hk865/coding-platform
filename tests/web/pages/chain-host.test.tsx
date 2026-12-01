/**
 * The Chain page's writes on a real Host (fe2e2; fe2cut §3 rows 15, 16 and 24): the page in jsdom, every request sent to
 * an in-process Host whose model answers by script (`tests/web/helpers/real-page.ts`). Each row clicks, checks what was
 * sent against the old E3C-5 / E3C-11 rows (`git show 9af8b97c:tests/ui/E3C-5-bar.test.ts`), that the Host committed
 * it, and that the page reread through the Host's own change stream shows the new state.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { openS7C1World } from '../../helpers/S7C-member-fixture.js';
import { cleanupScenarios } from '../../scenarios/harness.js';
import { CHAIN_B_TITLE, failChainTask, goalRevisionOf, openPausedRun, scenarioTarget, seedCrossGoalLine } from '../helpers/line-worlds.js';
import { lineSearch, openOnHost, type HostPage, type HostTarget } from '../helpers/real-page.js';

afterEach(cleanupScenarios);

const SLOW = { timeout: 20_000 };
const bar = () => screen.getByRole('group', { name: '任务状态' });

async function openChain(target: HostTarget, search: string): Promise<{ page: HostPage; user: HostPage['user'] }> {
  const page = openOnHost(target, '/chain' + search);
  await screen.findByRole('group', { name: '任务状态' }, SLOW);
  return { page, user: page.user };
}

const committed = async (page: HostPage, route: string, count = 1) => {
  await waitFor(() => expect(page.callsTo(route).map(page.status)).toEqual(Array(count).fill('committed')), SLOW);
};

describe('Chain on a real Host: the task bar’s writes', () => {
  it('E3C-12 ①/#16 暂停 on a held Run sends one controls/submit with lines/read’s pins; the Host commits it', async () => {
    const s7c = await openS7C1World({ backend: 'memory', firstRun: 'held' });
    let page: HostPage | undefined;
    try {
      const opened = await openChain(s7c.world, lineSearch('s7c-goal', s7c.lines.module.ref));
      page = opened.page;
      await opened.user.click(await within(bar()).findByRole('button', { name: '暂停' }, SLOW));
      await committed(page, 'controls/submit');
      const [call] = page.callsTo('controls/submit');
      /* 具名改坏: 发 kind:'resume' 或不带 lines/read 给的 pins；Host 拒（stale/invalid），本行红。 */
      expect(call!.input).toMatchObject({ runRef: s7c.run.runRef, kind: 'pause' });
      const control = (page.callsTo('lines/read').at(-1)?.reply as { value: { row: { controls: Array<{ kind: string; pins: unknown }> } } })
        .value.row.controls.find((entry) => entry.kind === 'pause');
      expect(call!.meta.expected).toEqual(control?.pins);
      /* The write is read back through the stream: the bar no longer offers 暂停 for a Run whose pause is pending. */
      await waitFor(() => expect(within(bar()).queryByRole('button', { name: '暂停' })).toBeNull(), SLOW);
    } finally {
      page?.close();
      await s7c.close();
    }
  }, 180_000);

  it('E3C-12 ③ 取消 asks first; 取消这次执行 sends one cancel the Host commits', async () => {
    const s7c = await openS7C1World({ backend: 'memory', firstRun: 'held' });
    let page: HostPage | undefined;
    try {
      const opened = await openChain(s7c.world, lineSearch('s7c-goal', s7c.lines.module.ref));
      page = opened.page;
      await opened.user.click(await within(bar()).findByRole('button', { name: '取消' }, SLOW));
      expect(page.callsTo('controls/submit')).toHaveLength(0);
      await opened.user.click(screen.getByRole('button', { name: '取消这次执行' }));
      await committed(page, 'controls/submit');
      expect(page.callsTo('controls/submit')[0]!.input).toMatchObject({ runRef: s7c.run.runRef, kind: 'cancel', reason: null });
      await waitFor(() => expect(within(bar()).queryByRole('button', { name: '取消' })).toBeNull(), SLOW);
    } finally {
      page?.close();
      await s7c.close();
    }
  }, 180_000);

  it('E3C-12 ④ 继续 on a line paused at its safe point sends one resume the Host commits', async () => {
    const w4 = await openPausedRun();
    let page: HostPage | undefined;
    try {
      const opened = await openChain(scenarioTarget(w4.h), lineSearch('ag2b-goal', w4.line));
      page = opened.page;
      await opened.user.click(await within(bar()).findByRole('button', { name: '继续' }, SLOW));
      await committed(page, 'controls/submit');
      /* 具名改坏: 继续发 `pause`；本行的 kind 红，Host 也不会 committed。 */
      expect(page.callsTo('controls/submit')[0]!.input).toMatchObject({ runRef: w4.run, kind: 'resume' });
      /* Codex #13 (old E3C-12): a fresh UUID per click, here after the client's route prefix. */
      expect(page.callsTo('controls/submit')[0]!.meta.requestId).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      await waitFor(() => expect(within(bar()).queryByRole('button', { name: '继续' })).toBeNull(), SLOW);
    } finally {
      page?.close();
      await w4.h.dispose();
    }
  }, 180_000);

  it('E3C-13 重新入队 on a failed Task sends one tasks/requeue with the Goal and Run pins; the Host requeues it and the button goes', async () => {
    const s7c = await openS7C1World({ backend: 'memory', firstRun: 'ended' });
    let page: HostPage | undefined;
    try {
      await failChainTask(s7c);
      const goalRevision = await goalRevisionOf(s7c.world, s7c.goal);
      const opened = await openChain(s7c.world, lineSearch('s7c-goal', s7c.lines.module.ref));
      page = opened.page;
      await opened.user.click(await within(bar()).findByRole('button', { name: '重新入队' }, SLOW));
      await committed(page, 'tasks/requeue');
      const [call] = page.callsTo('tasks/requeue');
      expect(call!.input).toEqual({ taskRef: s7c.tasks[0], afterRunRef: s7c.run.runRef, reason: '人工重新入队' });
      expect(call!.meta.expected).toEqual(expect.arrayContaining([{ ref: s7c.goal, revision: goalRevision }]));
      /* A35: `committed` alone is not the outcome; the Host's answer says the Task was requeued. */
      expect(JSON.stringify(call!.reply)).toContain('"requeued"');
      await waitFor(() => expect(within(bar()).queryByRole('button', { name: '重新入队' })).toBeNull(), SLOW);
    } finally {
      page?.close();
      await s7c.close();
    }
  }, 180_000);

  it('E3C-24/#15 another Goal’s line shows that Goal’s task, reads its tasks/query, and 重新入队 carries that Goal’s pin', async () => {
    const s7c = await openS7C1World({ backend: 'memory', firstRun: 'ended' });
    let page: HostPage | undefined;
    try {
      const cross = await seedCrossGoalLine(s7c);
      const goalRevision = await goalRevisionOf(s7c.world, cross.goal);
      const opened = await openChain(s7c.world, lineSearch(cross.goal.goalId, cross.line));
      page = opened.page;
      expect(await screen.findAllByText(CHAIN_B_TITLE, {}, SLOW)).not.toHaveLength(0);
      /* 具名改坏: 读地址栏以外的目标（第一个目标）的 tasks/query；本行红。 */
      expect(page.callsTo('tasks/query').some((call) =>
        (call.input as { goalRef?: { goalId: string } }).goalRef?.goalId === cross.goal.goalId)).toBe(true);
      await opened.user.click(await within(bar()).findByRole('button', { name: '重新入队' }, SLOW));
      await committed(page, 'tasks/requeue');
      const [call] = page.callsTo('tasks/requeue');
      expect(call!.input).toMatchObject({ afterRunRef: cross.run, taskRef: { goalId: cross.goal.goalId, taskId: 'chain-b' } });
      expect(call!.meta.expected).toEqual(expect.arrayContaining([{ ref: cross.goal, revision: goalRevision }]));
    } finally {
      page?.close();
      await s7c.close();
    }
  }, 180_000);
});
