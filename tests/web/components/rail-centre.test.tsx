/**
 * The left rail's three states and the centre's width and fold (layout 121-176, decision 121-176): on the Main board
 * scene (Goal 1 with 5 waiting cards and 1 notice; three line rows: 秘书（主对话）, 秘书 1, 场景线;
 * tests/web/components/S1-rail.test.tsx pins those rows). Expected values come from the layout's rules: the strip counts what the rail shows (warm for 需要你决定), its
 * icons do what the rows do or open the rail at their section, Ctrl+\ steps open → strip → hidden, the centre's divider
 * keeps the centre (360 up to all but the rail and 360) and a drag below 360 folds it into the strip.
 */
import { act, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { AppShell } from '../../../src/web/components/AppShell/index.js';
import { RailContainer } from '../../../src/web/components/Rail/index.js';
import { scene } from '../scenes/Main.scene.mjs';
import { renderInApp } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

/** Main's frame: the rail on the scene, a conversation whose rows grow on a click, a panel. */
function MainFrame({ openDecide, page }: { openDecide(): void; page: string }) {
  const [messages, setMessages] = useState(10);
  return (
    <AppShell page={page} panelLabel="辅助区" centreTally={{ messages, waiting: 3 }}
      rail={<RailContainer page="main" goalId="scene-goal" currentLineId={null} pickGoal={() => {}}
        openInbox={{ decide: openDecide, notice: () => {} }} />}
      centre={<button type="button" onClick={() => setMessages((was) => was + 2)}>来了两条</button>}
      panel={<span>任务图</span>} />
  );
}

async function renderMain(page = 'main', host = sceneHost(scene)) {
  const openDecide = vi.fn();
  const view = renderInApp(<MainFrame openDecide={openDecide} page={page} />, host.runtime(), '/main?goal=scene-goal');
  await screen.findByRole('navigation', { name: '项目、目标与工作线' });
  const root = () => view.container.querySelector('.kit') as HTMLElement;
  const nav = () => screen.getByRole('navigation', { name: '项目、目标与工作线' });
  return { ...view, host, openDecide, root, nav };
}
const centreDivider = () => screen.getByRole('separator', { name: '调整中栏宽度' });

beforeEach(() => {
  window.localStorage.clear();
});

describe('the left rail and the centre (layout 121-176)', () => {
  it('收起左栏 makes the strip: counts from the rail’s own read, only what waits for you and what is new (polish 121-178 第 5 包, user 12-03: Goal 1’s cards and 场景线 waiting, warm; the unread notice grey), the totals in the hints; 设置 at the foot (catches a strip that reads again, a grey decide count or a total as the count)', async () => {
    const { user, host, root, nav } = await renderMain();
    await within(nav()).findByRole('group', { name: '需要你处理' });
    const goals = nav().querySelectorAll('[data-sec="goals"] .row').length;
    const reads = host.calls.length;
    await user.click(screen.getByRole('button', { name: '收起左栏' }));
    expect(root()).toHaveClass('rail-strip');
    expect(nav()).toHaveClass('is-strip');
    expect(screen.getByRole('button', { name: '展开左栏' })).toHaveFocus();
    const strip = within(screen.getByRole('group', { name: '导航' }));
    expect(strip.getAllByRole('button').map((icon) => icon.getAttribute('aria-label')))
      .toEqual(['需要你决定 5', '请知悉 1', '目标，1 个有要你决定的事', '工作线，1 条等你决定']);
    expect(strip.getAllByRole('button').map((icon) => icon.querySelector('.strip-n')?.className))
      .toEqual(['strip-n is-warm', 'strip-n', 'strip-n is-warm', 'strip-n is-warm']);
    act(() => strip.getByRole('button', { name: /^工作线/ }).focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('工作线：3 条，1 条等你决定。点一下展开左栏');
    act(() => strip.getByRole('button', { name: /^目标/ }).focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('目标：' + String(goals) + ' 个，1 个有要你决定的事。点一下展开左栏');
    expect(within(nav()).getByRole('link', { name: '设置' })).toHaveAttribute('href', expect.stringContaining('/settings'));
    expect(host.calls).toHaveLength(reads);
  });

  it('a queue with a card source unread warms only the Goal that has cards: the other five say 暂时读不到 in grey, the strip still counts one Goal (review C2; catches a lower bound taken for a waiting card)', async () => {
    const partial = sceneHost({ reply: (route, input, body) => {
      const answer = scene.reply(route, input, body) as { value: object };
      return route !== 'decisions/queue' ? answer : { ...answer, value: { ...answer.value, capabilities: [{ source: 'candidate', availability: 'read_failed' }] } };
    } });
    const { user, nav } = await renderMain('main', partial);
    await within(nav()).findByRole('group', { name: '需要你处理' });
    expect([...nav().querySelectorAll('[data-sec="goals"] .row-meta')].map((meta) => [meta.textContent, meta.classList.contains('is-warm')]))
      .toEqual([['至少 5', true], ...Array(5).fill(['暂时读不到', false])]);
    await user.click(screen.getByRole('button', { name: '收起左栏' }));
    expect(screen.getByRole('button', { name: '目标，1 个有要你决定的事' }).querySelector('.strip-n')).toHaveTextContent('1');
  });

  it('a strip icon does what its row does: 需要你决定 opens the first card; 目标 opens the rail on the current Goal (catches an icon that only expands)', async () => {
    const { user, openDecide, root, nav } = await renderMain();
    await within(nav()).findByRole('group', { name: '需要你处理' });
    await user.click(screen.getByRole('button', { name: '收起左栏' }));
    await user.click(screen.getByRole('button', { name: '需要你决定 5' }));
    expect(openDecide).toHaveBeenCalledTimes(1);
    expect(root()).toHaveClass('rail-strip');
    await user.click(screen.getByRole('button', { name: /^目标/ }));
    expect(root()).not.toHaveClass('rail-strip');
    expect(document.activeElement).toHaveAttribute('aria-current', 'true');
    expect(document.activeElement).toHaveTextContent('场景目标');
  });

  it('Ctrl+\\ steps open → strip → hidden → open; a hidden rail keeps an edge that opens it, and the next page opens as left; from the rail the focus goes to the new state’s toggle (lead 12-02; catches a hidden rail with no way back, or the focus dropped)', async () => {
    const { user, root, unmount } = await renderMain();
    await user.keyboard('{Control>}\\{/Control}');
    expect(root()).toHaveClass('rail-strip');
    await user.keyboard('{Control>}\\{/Control}');
    expect(root()).toHaveClass('rail-hidden');
    expect(screen.queryByRole('button', { name: '收起左栏' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '展开左栏' }));
    expect(root()).not.toHaveClass('rail-hidden');
    expect(screen.getByRole('button', { name: '收起左栏' })).toHaveFocus();
    await user.keyboard('{Control>}\\{/Control}');
    expect(screen.getByRole('button', { name: '展开左栏' })).toHaveFocus();
    await user.keyboard('{Control>}\\{/Control}{Control>}\\{/Control}');
    act(() => screen.getByRole('separator', { name: '调整左栏宽度' }).focus());
    await user.keyboard('{Control>}\\{/Control}');
    expect(screen.getByRole('button', { name: '展开左栏' })).toHaveFocus();
    unmount();
    expect((await renderMain()).root()).toHaveClass('rail-strip');
  });

  it('in one column (≤ 960px) a hidden rail is the full rail at the page’s foot, never out of reach (lead 12-02; catches a rail only Ctrl+\\ brings back)', async () => {
    window.localStorage.setItem('workbench.railMode', 'hidden');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 900 });
    onTestFinished(() => { Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 }); });
    const { root, nav } = await renderMain();
    expect(await within(nav()).findByRole('link', { name: '设置' })).toBeInTheDocument();
    expect(root()).not.toHaveClass('rail-hidden');
  });

  it('the centre’s divider sets the centre and the panel takes the rest: → 728 → 744, End all but the rail and 360, Home back (catches the old panel width)', async () => {
    const { user, root } = await renderMain();
    const divider = centreDivider();
    expect(divider).toHaveAttribute('aria-valuenow', '728');
    expect(divider).toHaveAttribute('aria-valuemax', '848');
    act(() => divider.focus());
    await user.keyboard('{ArrowRight}');
    expect(divider).toHaveAttribute('aria-valuenow', '744');
    expect(root()).toHaveClass('has-centre-w');
    expect(root().style.getPropertyValue('--centre-w')).toBe('744px');
    await user.keyboard('{End}');
    expect(divider).toHaveAttribute('aria-valuenow', '848');
    await user.keyboard('{Home}');
    expect(divider).toHaveAttribute('aria-valuenow', '728');
    expect(root()).not.toHaveClass('has-centre-w');
  });

  it('a centre never dragged is the reading column and its margins (polish 121-178 第 5 包): a 30rem column makes it 480 + 88 = 568 at 1440, the panel takes the rest; Home goes back to that (catches the old 728)', async () => {
    window.localStorage.setItem('workbench.readWidth', '30');
    const { user, root } = await renderMain();
    const divider = centreDivider();
    expect(divider).toHaveAttribute('aria-valuenow', '568');
    expect(root().style.getPropertyValue('--read-w')).toBe('30rem');
    act(() => divider.focus());
    await user.keyboard('{ArrowRight}{Home}');
    expect(divider).toHaveAttribute('aria-valuenow', '568');
  });

  it('dragged below 360 the conversation folds into the strip, even from a hidden rail, with its new rows and cards; a click brings it back at its width (catches a fold that loses the width)', async () => {
    window.localStorage.setItem('workbench.railMode', 'hidden');
    const { user, root } = await renderMain();
    const divider = centreDivider();
    act(() => divider.focus());
    await user.keyboard('{End}');
    await user.pointer({ keys: '[MouseLeft>]', target: divider, coords: { clientX: 1080 } });
    await user.pointer({ target: divider, coords: { clientX: 300 } });
    await user.pointer({ keys: '[/MouseLeft]', target: divider, coords: { clientX: 300 } });
    expect(root()).toHaveClass('centre-off', 'rail-strip');
    expect(screen.getByRole('button', { name: '主对话已收起 3' }).querySelector('.strip-n')).toHaveClass('is-warm');
    await user.click(screen.getByRole('button', { name: '来了两条' }));
    await user.click(screen.getByRole('button', { name: '主对话已收起 5' }));
    expect(root()).not.toHaveClass('centre-off');
    expect(root()).toHaveClass('rail-hidden');
    expect(centreDivider()).toHaveAttribute('aria-valuenow', '1080');
  });

  it('← at 360 folds the centre too; with the rail open a row brings it back, and the fold stays for this page after a reload (catches a fold lost on reload or a row-less open rail)', async () => {
    const first = await renderMain();
    act(() => centreDivider().focus());
    for (let step = 0; step < 7; step += 1) await first.user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(first.root()).toHaveClass('centre-off');
    expect(first.root()).not.toHaveClass('rail-strip');
    first.unmount();
    const again = await renderMain();
    expect(again.root()).toHaveClass('centre-off');
    await again.user.click(await screen.findByRole('button', { name: /主对话已收起/ }));
    expect(again.root()).not.toHaveClass('centre-off');
    expect(screen.getByRole('button', { name: '来了两条' })).toHaveFocus();
  });

  it('需要你决定’s own centre folded away is its strip icon: one 需要你决定 with the queue’s count, a click brings the centre back (lead 12-02; catches a second icon of the same look)', async () => {
    window.localStorage.setItem('workbench.railMode', 'strip');
    const { user, root } = await renderMain('decide');
    act(() => centreDivider().focus());
    for (let step = 0; step < 10; step += 1) await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    const decide = await screen.findByRole('button', { name: '需要你决定 5' });
    expect(screen.getAllByRole('button', { name: /需要你决定/ })).toHaveLength(1);
    await user.click(decide);
    expect(root()).not.toHaveClass('centre-off');
  });
});
