/**
 * 交付 on a real Host (fe2cut §3 items 22 and 24): the page in jsdom on the E3DN Done worlds (`E3DN-done-world.ts`,
 * moved from tests/ui). The delivery card's 知道了 is the page's write; 稍后处理 is local and must survive switching
 * Goals; D08c needs the superseded-task world the scenes do not have. Expected values are the deleted tests' own:
 * E3DN-10-delivery-card D15①/D15⑩, E3DN-3-files D08c.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openOnHost } from '../helpers/real-page.js';
import * as Done from '../helpers/E3DN-done-world.js';

const LOAD = { timeout: 20_000 };
const SLOW = 300_000;
const notice = async () => within(await screen.findByRole('region', { name: '请知悉' }, LOAD));
const delivery = () => within(screen.getByRole('region', { name: '交付' }));
type DeliveryRead = { value: { goal: { revision: number; objective: string }; phaseRevision: number } };

describe('交付 on a real Host', () => {
  it('D15①/D15⑩: 知道了 writes one acceptance with the read pins and greys; 稍后处理 hides the card until the Goal is opened again', async () => {
    const done = await Done.openDoneDeliveryWorld();
    await done.world.createSecretary('e3dn-d10-secretary');
    const page = openOnHost(done.world, `/done?goal=${done.goal.goalId}`, { close: () => done.close() });
    const card = await notice();
    expect(card.getByText(/^交付：目标 1/)).toBeInTheDocument();
    const read = page.callsTo('goals/delivery')[0]!.reply as DeliveryRead;
    await page.user.click(card.getByRole('button', { name: '知道了' }));
    await waitFor(() => expect(page.callsTo('goals/accept-delivery')).toHaveLength(1), LOAD);
    const [accept] = page.callsTo('goals/accept-delivery');
    /* 具名改坏: `meta.expected` carries the Goal pin only; the Host refuses and the GoalPhase pin fails. */
    expect(accept!.meta.expected).toEqual([
      { ref: done.goal, revision: read.value.goal.revision },
      { ref: { aggregateType: 'GoalPhase', projectId: done.goal.projectId, goalId: done.goal.goalId }, revision: read.value.phaseRevision },
    ]);
    expect(page.status(accept)).toBe('committed');
    /* the acceptance is read back: 知道了 is off, the two messages stay live, the facts say it is not a review */
    await waitFor(async () => expect((await notice()).getByRole('button', { name: '知道了' })).toHaveAttribute('aria-disabled', 'true'), LOAD);
    expect((await notice()).getByRole('button', { name: '我要审查' })).not.toHaveAttribute('aria-disabled', 'true');
    await page.user.click((await notice()).getByRole('button', { name: '详情' }));
    expect(await (await notice()).findAllByText(/这不等于审查过/, {}, LOAD)).not.toHaveLength(0);

    await page.user.click((await notice()).getByRole('button', { name: '稍后处理' }));
    expect(screen.queryByRole('region', { name: '请知悉' })).toBeNull();
    /* the rail is drawn again while the other Goal is read: find its rows anew each time */
    const goalRow = (name: RegExp) => within(screen.getByRole('navigation', { name: '项目、目标与工作线' })).findByRole('button', { name }, LOAD);
    await page.user.click(await goalRow(/S6A goal two/));
    await waitFor(() => expect(page.router.state.location.search).toBe('?goal=s6a-goal-2'));
    /* 具名改坏: switching Goals keeps the closed flag; the card does not come back. */
    await page.user.click(await goalRow(new RegExp(read.value.goal.objective)));
    expect(await screen.findByRole('region', { name: '请知悉' }, LOAD)).toBeInTheDocument();
  }, SLOW);

  it('D08c (item 22): a superseded task stays under the file it changed, its square cancelled, its name grey and inert', async () => {
    const done = await Done.openDoneDeliveryWorld({ humanRework: true, supersedeB: true });
    const page = openOnHost(done.world, `/done?goal=${done.goal.goalId}`, { close: () => done.close() });
    /* the card is drawn again once the delivery is read: wait for the file count, then take the head anew */
    await waitFor(() => expect(screen.getByRole('button', { name: /^改动的文件/ })).toHaveTextContent(/\d+ 个文件/), LOAD);
    const head = screen.getByRole('button', { name: /^改动的文件/ });
    await page.user.click(head);
    /* open the module group that holds src/a.ts (the group a file falls in is the world catalog's) */
    const body = () => within(head.parentElement!.querySelector<HTMLElement>('.dv-body')!);
    for (const group of body().queryAllByRole('button', { expanded: false })) {
      if (body().queryByRole('button', { name: /src\/a\.ts/ }) !== null) break;
      await page.user.click(group);
    }
    const file = body().getByRole('button', { name: /src\/a\.ts/ });
    if (file.getAttribute('aria-expanded') !== 'true') await page.user.click(file);
    const taskB = within(file.nextElementSibling as HTMLElement).getByRole('button', { name: 'PL stage 1 done-b' });
    /* 具名改坏: the file row's `?? 'cancelled'` becomes `?? 'pending'`; done-b is drawn s-notyet. */
    expect(taskB.querySelector('.sq')).toHaveClass('s-cancelled');
    /* 5c: the superseded task is not on the task map: grey, the reason on hover, no detail read */
    expect(taskB).toHaveClass('is-off');
    expect(taskB).toHaveAttribute('title', '任务图里没有它：已取消或已被替代');
    const before = page.calls.length;
    await page.user.click(taskB);
    await new Promise((settle) => setTimeout(settle, 300));
    expect(page.calls.slice(before).filter((call) => call.route === 'graph/detail')).toEqual([]);
  }, SLOW);
});
