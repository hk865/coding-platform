/**
 * The Goals page's writes on a real Host (fe2e2; fe2cut §3 row 24): the page in jsdom, every request sent to an
 * in-process Host (`tests/web/helpers/real-page.ts`). The order rows use E3G's W0 (two Goals, no Plan); the conflict rows
 * W1 (`tests/web/helpers/goals-world.ts`). What is sent is checked against the old E3G-1 G04 and E3G-2 G13–G15 rows
 * (`git show 9af8b97c:tests/ui/E3G-1-order.test.ts`, `E3G-2-conflict.test.ts`); the Host's answer must commit, and the
 * page reread through the Host's change stream shows the new order or the answered card.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { S6ARequestWorld } from '../../helpers/S6A-request-fixture.js';
import { openGoalsWorld } from '../helpers/goals-world.js';
import { openOnHost, type HostPage } from '../helpers/real-page.js';

const SLOW = { timeout: 20_000 };
const rows = () => within(screen.getByRole('list', { name: '目标，按顺序排列' })).getAllByRole('listitem');
const nameOf = (row: Element) => row.querySelector('.row-name')?.textContent ?? '';
const conflict = () => screen.getByRole('region', { name: '冲突' });
const pinSet = (pins: unknown) => (pins as unknown[]).map((pin) => JSON.stringify(pin)).sort();

async function withGoals(withPlans: boolean,
  row: (opened: { world: S6ARequestWorld; page: HostPage; user: HostPage['user'] }) => Promise<void>): Promise<void> {
  const world = await openGoalsWorld({ withPlans });
  const page = openOnHost(world, `/goals?goal=${world.goals.first.goalId}`);
  try {
    await screen.findByRole('list', { name: '目标，按顺序排列' }, SLOW);
    await screen.findAllByRole('listitem', {}, SLOW);
    if (withPlans) await within(await screen.findByRole('region', { name: '冲突' }, SLOW)).findByRole('button', { name: '确定' }, SLOW);
    await row({ world, page, user: page.user });
  } finally {
    page.close();
    await world.close();
  }
}

describe('Goals on a real Host: the order and the conflict card', () => {
  it('G04 下移 on the first Goal writes the full order with every Goal pin; the Host commits and the reread rows swap', async () => {
    await withGoals(false, async ({ world, page, user }) => {
      const first = rows().find((entry) => entry.getAttribute('aria-posinset') === '1')!;
      const name = nameOf(first);
      const listed = (page.callsTo('goals/list').at(-1)!.reply as { value: { goals: Array<{ ref: { goalId: string }; revision: number }> } })
        .value.goals;
      await user.click(within(first).getByRole('button', { name: /下移/ }));
      await waitFor(() => expect(page.callsTo('goals/reorder').map(page.status)).toEqual(['committed']), SLOW);
      const [call] = page.callsTo('goals/reorder');
      const order = [listed[1]!, listed[0]!, ...listed.slice(2)];
      /* 具名改坏: 只发换位的两个目标或少钉一个目标的版本；Host 拒，本行红。 */
      expect((call!.input as { goalOrder: unknown }).goalOrder).toEqual(order.map((goal) => goal.ref));
      expect(call!.meta.expected).toEqual(order.map((goal) => ({ ref: goal.ref, revision: goal.revision })));
      expect(order[1]!.ref.goalId).toBe(world.goals.first.goalId);
      await waitFor(() => expect(rows().find((entry) => nameOf(entry) === name)).toHaveAttribute('aria-posinset', '2'), SLOW);
    });
  }, 180_000);

  it.each([
    { option: '等前一个目标', kind: 'conflict_wait' },
    { option: '调整顺序', kind: 'conflict_order' },
    { option: '接受风险并行', kind: 'conflict_parallel' },
  ])('G13–G15 $option answers the card with its own source and pins; the Host commits it', async ({ option, kind }) => {
    await withGoals(true, async ({ world, page, user }) => {
      const card = (page.callsTo('goals/conflicts').at(-1)!.reply as { value: { cards: Array<{ source: { pins: unknown[] } }> } })
        .value.cards[0]!;
      await user.click(within(conflict()).getByRole('radio', { name: option }));
      await user.click(within(conflict()).getByRole('button', { name: '确定' }));
      await waitFor(() => expect(page.callsTo('decisions/answer')).toHaveLength(1), SLOW);
      await waitFor(() => expect(page.callsTo('decisions/answer')[0]!.reply).not.toBeNull(), SLOW);
      const [call] = page.callsTo('decisions/answer');
      const input = call!.input as { selection: Record<string, unknown>; source: unknown };
      const { first, second } = world.goals;
      /* 具名改坏: 丢掉卡上的 Plan/GoalPhase 项或把三种都发成 conflict_wait；Host 回 invalid 或 kind 断言红。 */
      expect(input.selection).toEqual(kind === 'conflict_order' ? { kind, goalOrder: [second, first] } : { kind, earlier: first, later: second });
      expect(input.source).toEqual(card.source);
      expect(pinSet(call!.meta.expected)).toEqual(pinSet(card.source.pins));
      const reply = call!.reply as { status?: string; value?: { answer?: { status?: string }; state?: string } };
      expect(reply.status).toBe('ready');
      expect(reply.value?.answer?.status ?? reply.value?.state).toBe('committed');
      if (kind === 'conflict_parallel') {
        /* G15: the reread card records the accepted risk. */
        await waitFor(() => expect(conflict().textContent).toContain('已接受并行风险'), SLOW);
      }
    });
  }, 180_000);
});
