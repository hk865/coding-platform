/**
 * The rail (shared components §2) on the Main board scene: workspace E3W scene, Goal 1 RUNNING with 5 waiting cards
 * and 1 plan-adoption notice, lines 秘书 1 (待命) and 执行者 · 场景线 (待命, attention decide), one archived line 任务一.
 * Expected words are the boards' (Main:143-240, Chain:85-172, Member:136-146) and the tests that pin them
 * (E3M-1-rail, E3N-3-rail-lines N24, E3N-7-interactions I01, P2-T35-line-wake, E3U-main-goalbar T-A17/T-A18,
 * E3ST-settings-page S-1), with lead rulings 3, 11 and 13.
 */
import { screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { RailContainer, type RailContainerProps } from '../../../src/web/components/Rail/index.js';
import { keptLineOrder } from '../../../src/web/components/Rail/rail-view.js';
import { scene } from '../../ui/scenes/Main.scene.mjs';
import { renderInApp } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

/** Main's wiring: the Goal and the open line are page state, the inbox opens the page's own cards. */
function MainRail({ pickGoal, openDecide }: { pickGoal(goalId: string): void; openDecide(): void }) {
  const [line, setLine] = useState<string | null>(null);
  return (
    <nav className="rail">
      <RailContainer page="main" goalId="scene-goal" currentLineId={line} keepOrder pickGoal={pickGoal}
        pickLine={(picked) => setLine(picked.synth ? null : picked.id)} openInbox={{ decide: openDecide, notice: () => {} }} />
    </nav>
  );
}

type Queue = { value: { waitingAnswer: Array<{ subject: unknown }>; counts: { waitingAnswer: number } } };

/** One more waiting card, about Goal 2: the inbox says 6, Goal 1's row 5 and Goal 2's row 1. */
const sceneWithGoal2Card = {
  reply(route: string, input?: unknown, body?: unknown) {
    const reply = scene.reply(route, input, body);
    if (route !== 'decisions/queue') return reply;
    const queue = structuredClone(reply) as Queue;
    const card = structuredClone(queue.value.waitingAnswer[0]!);
    card.subject = { kind: 'goal', goalRef: { aggregateType: 'Goal', projectId: 'e3w-scene', goalId: 'scene-goal-2' } };
    queue.value.waitingAnswer.push(card);
    queue.value.counts.waitingAnswer += 1;
    return queue;
  },
};

function renderMain() {
  const host = sceneHost(sceneWithGoal2Card);
  const pickGoal = vi.fn();
  const openDecide = vi.fn();
  const view = renderInApp(<MainRail pickGoal={pickGoal} openDecide={openDecide} />, host.runtime(), '/main?goal=scene-goal');
  return { host, pickGoal, openDecide, ...view };
}

const lineButton = (name: RegExp) => screen.findByRole('button', { name });

describe('Rail', () => {
  it('shows the workspace name, the inbox and each Goal’s own count (ruling 11, T-A18; catches a fixed name or a workspace total on every Goal)', async () => {
    const { user, openDecide, pickGoal } = renderMain();
    expect(await screen.findByText('E3W scene')).toHaveClass('ellipsis');
    expect(screen.queryByText('coding-platform')).toBeNull();
    const inbox = within(await screen.findByRole('group', { name: '需要你处理' }));
    expect(inbox.getAllByRole('button').map((row) => row.textContent)).toEqual(['需要你决定6', '请知悉1']);
    await user.click(inbox.getByRole('button', { name: /需要你决定/ }));
    expect(openDecide).toHaveBeenCalledTimes(1);
    const first = screen.getByRole('button', { name: /场景目标5/ });
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: /场景目标二/ }).querySelector('.row-meta')).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /场景目标三/ }).querySelector('.row-meta')).toBeNull();
    await user.click(screen.getByRole('button', { name: /场景目标二/ }));
    expect(pickGoal).toHaveBeenCalledWith('scene-goal-2');
    expect(screen.getByRole('link', { name: '调整顺序' })).toHaveAttribute('href', '/goals?goal=scene-goal');
  });

  it('a completed Goal’s row goes to its delivery page; on Done it switches in place (ruling 18; catches a completed Goal opened in Main)', async () => {
    const { user, pickGoal, router } = renderMain();
    const done = await screen.findByRole('link', { name: /交付检查报告/ });
    expect(done).toHaveAttribute('href', '/done?goal=scene-delivered');
    expect(done).toHaveAttribute('title', '查看这个目标的交付');
    await user.click(done);
    expect(pickGoal).not.toHaveBeenCalled();
    expect(router.state.location).toMatchObject({ pathname: '/done', search: '?goal=scene-delivered' });
    const host = sceneHost(scene);
    const pick = vi.fn();
    const view = renderInApp(<nav className="rail"><RailContainer page="done" goalId="scene-goal" currentLineId={null} pickGoal={pick} /></nav>,
      host.runtime(), '/done?goal=scene-goal');
    await view.user.click(await within(view.container).findByRole('button', { name: /交付检查报告/ }));
    expect(pick).toHaveBeenCalledWith('scene-delivered');
  });

  it('draws each line with its two-segment word and opens its four-row card on hover (I01, P2-T35; catches a lost 叫醒 row)', async () => {
    const { user } = renderMain();
    const executor = await lineButton(/执行者 · 场景线/);
    expect(executor).toHaveTextContent('执行者 · 场景线待命 · 等你决定');
    await user.hover(executor);
    const card = screen.getByRole('tooltip');
    expect([...card.querySelectorAll('dt')].map((key) => key.textContent)).toEqual(['负责', '原因', '最近一步', '叫醒']);
    expect(within(card).getByText('Independent work s7c-m1、Independent work s7c-m2')).toBeInTheDocument();
    expect(within(card).getByText('没有记录')).toBeInTheDocument();
    expect(within(card).getByText('等你决定')).toHaveClass('tx-decide');
    expect(card).toHaveTextContent('点一下在中间打开它的对话');
    await user.unhover(executor);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens a line in the page and marks it current; 秘书（主对话） is current until then (catches a stale current row)', async () => {
    const { user } = renderMain();
    const main = await lineButton(/秘书（主对话）/);
    expect(main).toHaveAttribute('aria-current', 'true');
    await user.click(await lineButton(/执行者 · 场景线/));
    expect(await lineButton(/执行者 · 场景线/)).toHaveAttribute('aria-current', 'true');
    expect(main).not.toHaveAttribute('aria-current');
  });

  it('reads lines/archived once when 已归档 opens and never rereads lines/list (N24)', async () => {
    const { user, host } = renderMain();
    const toggle = await screen.findByRole('button', { name: '已归档 1' });
    const listReads = host.calls.filter((call) => call.route === 'lines/list').length;
    await user.click(toggle);
    expect(await within(screen.getByLabelText('已归档的工作线')).findByRole('button', { name: '任务一' })).toHaveClass('rail-arch-ln');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    await user.click(toggle);
    expect(host.calls.filter((call) => call.route === 'lines/archived')).toHaveLength(1);
    expect(host.calls.filter((call) => call.route === 'lines/list')).toHaveLength(listReads);
  });

  it('设置 keeps the page’s query and names the page it came from (S-1, ruling 3)', async () => {
    renderMain();
    expect(await screen.findByRole('link', { name: '设置' })).toHaveAttribute('href', '/settings?goal=scene-goal&from=main');
  });

  it.each([
    ['done', 'a line goes to its member page (ruling 13)', '/member?goal=scene-goal&lineProject=e3w-scene&lineSession=scene-executor'],
    ['chain', 'its Goal rows go to that Goal’s main conversation', '/main?goal=scene-goal'],
  ] as const)('on %s %s; the main conversation is a link to Main', async (page, _what, href) => {
    const host = sceneHost(scene);
    const props: RailContainerProps = { page, goalId: 'scene-goal', currentLineId: null };
    renderInApp(<nav className="rail"><RailContainer {...props} /></nav>, host.runtime(), '/' + page + '?goal=scene-goal');
    const target = page === 'done' ? await screen.findByRole('link', { name: /执行者 · 场景线/ })
      : await screen.findByRole('link', { name: /^1场景目标5/ });
    expect(target).toHaveAttribute('href', href);
    expect(screen.getByRole('link', { name: /秘书（主对话）/ })).toHaveAttribute('href', '/main?goal=scene-goal');
  });

  it('on member the Goal rows are static and a line’s word sits under its name (R02, E3M-16-8c S4)', async () => {
    const host = sceneHost(scene);
    renderInApp(<nav className="rail"><RailContainer page="member" goalId="scene-goal" currentLineId={null} pickLine={() => {}} /></nav>,
      host.runtime(), '/member?goal=scene-goal');
    const executor = await lineButton(/执行者 · 场景线/);
    expect(executor.querySelector('.row-sub')).toHaveTextContent('待命 · 等你决定');
    const goal = screen.getByText('场景目标二').closest('.row')!;
    expect(goal.tagName).toBe('DIV');
    expect(goal).toHaveClass('is-static');
  });
});

describe('keptLineOrder (Main L05, T-A17)', () => {
  it('keeps the first order, adds new lines after it and offers a re-sort without applying it', () => {
    expect(keptLineOrder(['main', 'b', 'a', 'c'], ['main', 'a', 'b'])).toEqual({ ids: ['main', 'a', 'b', 'c'], stale: true });
    expect(keptLineOrder(['main', 'a', 'b'], ['main', 'a', 'b', 'gone'])).toEqual({ ids: ['main', 'a', 'b'], stale: false });
  });
});
