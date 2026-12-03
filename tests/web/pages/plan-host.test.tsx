/**
 * 计划 on a real Host (fe2cut §3 item 24): the page in jsdom, its writes answered by the E3P worlds (PA W2's live
 * candidate v2 after v1 was adopted, PA W5's goal card draft, E3P W3's conflict with goal 2 ordered first). Each test
 * acts through the page, checks the Host committed what it sent and that the page shows the result read back.
 * Expected values are the deleted tests' own: E3P-5-plan PA-33, E3P-4-goalcard PA-22, E3P-3-conflict PA-11.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openOnHost } from '../helpers/real-page.js';
import * as Worlds from '../helpers/write-worlds.js';

const LOAD = { timeout: 20_000 };
const SLOW = 240_000;
const region = async (name: string) => within(await screen.findByRole('region', { name }, LOAD));
const region2 = async (name: RegExp) => within(await screen.findByRole('region', { name }, LOAD));

describe('计划 on a real Host', () => {
  it('PA-33: 采用方案 B applies candidate v2 pinned to the Goal only; the versions then read 第 2 版 above 第 1 版', async () => {
    const w = await Worlds.openPAW2();
    const page = openOnHost(w.world, '/plan?goal=ag2b-goal', { close: () => w.world.close() });
    const plan = await region('方案');
    /* `selectedIndex` names the adopt label: W2's one selection is idea B */
    await page.user.click(await plan.findByRole('button', { name: '采用方案 B' }, LOAD));
    await waitFor(() => expect(page.callsTo('plans/apply')).toHaveLength(1), LOAD);
    const [apply] = page.callsTo('plans/apply');
    expect(apply!.input).toMatchObject({ proposalRef: w.v2.ref, expectedProposalRevision: w.v2.revision });
    /* 具名改坏: `meta.expected` carries one more pin; the length fails. */
    expect(apply!.meta.expected).toEqual([{ ref: { aggregateType: 'Goal', projectId: 'ag2b-collab-project',
      goalId: 'ag2b-goal' }, revision: expect.any(Number) }]);
    expect(page.status(apply)).toBe('committed');
    /* the version lines are read back from `plans/versions`, newest first */
    const lines = () => [...document.querySelectorAll('.plan-line')].map((line) => line.textContent ?? '').filter((text) => / 版 · /.test(text));
    await waitFor(() => expect(lines()).toHaveLength(2), LOAD);
    expect(lines()[0]).toMatch(/^第 2 版/);
    expect(lines()[1]).toMatch(/^第 1 版/);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^采用方案/ })).toBeNull(), LOAD);
    expect(page.callsTo('plans/apply')).toHaveLength(1);
  }, SLOW);

  it('PA-22: 确认目标卡 confirms draft 0 of its round, stays on the page and says the confirmed level', async () => {
    const w = await Worlds.openPAW5();
    const page = openOnHost(w.world, '/plan', { close: () => w.world.close() });
    const goalCard = await region('目标卡');
    await page.user.click(goalCard.getByRole('button', { name: '确认目标卡' }));
    await waitFor(() => expect(page.callsTo('goals/confirm-draft')).toHaveLength(1), LOAD);
    const [confirm] = page.callsTo('goals/confirm-draft');
    /* 具名改坏: the page confirms another draft or round; the input fails. */
    expect(confirm!.input).toMatchObject({ round: w.round, index: 0 });
    expect(page.status(confirm)).toBe('committed');
    /* the line the page shows at once is replaced by the one read back: check it after the reread */
    await waitFor(() => expect(page.calls.slice(page.calls.indexOf(confirm!)).some((call) => call.route === 'main/read')).toBe(true), LOAD);
    await waitFor(() => expect(screen.getByText('已确认目标卡，自治档位：每一步都等你确认')).toBeInTheDocument(), LOAD);
    expect(page.callsTo('goals/control')).toEqual([]);
    expect(page.router.state.location.pathname).toBe('/plan');
  }, SLOW);

  it('PA-11: on goal 2’s page, the conflict card’s 等前一个目标 answers with the order’s earlier Goal and the card’s pins', async () => {
    const lib = Worlds;
    const w = await lib.openPlanConflictWorld();
    const conflict = (await lib.waitingCards(w.world)).find((entry) => entry.source.kind === 'goal_conflict')!;
    /* the old row opened goal 2's page (its `LATER`); the card there names the other Goal */
    const page = openOnHost(w.world, `/plan?goal=${w.world.goals.second.goalId}`, { close: () => w.world.close() });
    const card = await region2(/^目标 \d+ 与目标 \d+ 冲突$/);
    await page.user.click(card.getByRole('radio', { name: '等前一个目标' }));
    await page.user.click(card.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(page.callsTo('decisions/answer')).toHaveLength(1), LOAD);
    const [answer] = page.callsTo('decisions/answer');
    /* lead 6: earlier/later follow `goals/list.order` (goal 2 first), not the pins */
    expect(answer!.input['selection']).toEqual({ kind: 'conflict_wait', earlier: w.world.goals.second, later: w.world.goals.first });
    /* 具名改坏: the Plan pin is left out; the Host answers `revision_conflict` and the receipt fails. */
    expect(answer!.meta.expected).toEqual(conflict.source.pins);
    expect(answer!.reply).toMatchObject({ status: 'ready', value: { answer: { status: 'committed' } } });
  }, SLOW);
});
