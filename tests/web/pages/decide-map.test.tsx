/**
 * Decide's right panel maps after the map package (fe2qx), on the Decide board scene (Goal 1 S6A goal one with the
 * stop cards on ag2b-work; `graph/detail` borrows TaskMap's page). Expected words and reads are the old tests'
 * (E3D-17 ⑤ “卡路径读详情”, N12 a failed detail keeps the tree) and boot's `linksGoal` for the rail's links.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { scene as MAIN } from '../scenes/Main.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';
import { cardButton, openDecide } from './decide-scene.js';

const panel = () => document.querySelector('aside.panel') as HTMLElement;
const PATH = '目标 1 / Independent work ag2b-work';

describe('需要你决定 right panel maps', () => {
  afterEach(() => { window.localStorage.clear(); });

  it('W1, W2: the detail under the map folds to its line and stays folded on the next visit; Main’s detail keeps its own (catches one fold for both pages)', async () => {
    const first = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await first.user.click(screen.getByRole('button', { name: PATH }));
    await first.user.click(await within(panel()).findByRole('button', { name: '收起详情' }));
    cleanup();
    const again = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await again.user.click(screen.getByRole('button', { name: PATH }));
    expect(await within(panel()).findByRole('button', { name: '展开详情' })).toBeInTheDocument();
    cleanup();
    const main = renderRoute('/main?goal=scene-goal', sceneHost(MAIN).runtime());
    await main.user.click(await screen.findByRole('button', { name: '改重叠文件二，执行中' }, { timeout: 5000 }));
    expect(await within(panel()).findByRole('button', { name: '收起详情' })).toBeInTheDocument();
  });

  it('E3D-17 ⑤: the task map reads graph/hover; a card\'s path reads its task\'s detail (summary, participants, risks) and names it', async () => {
    const { user, sent } = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await waitFor(() => expect(sent('graph/hover').length).toBeGreaterThan(0));
    await user.click(screen.getByRole('button', { name: PATH }));
    await waitFor(() => expect(sent('graph/detail').map((call) => (call.input as { section: string }).section)).toEqual(['summary', 'participants', 'risks']));
    expect((sent('graph/detail')[0]!.input as { node: { kind: string; ref: { taskId: string } } }).node).toMatchObject({ kind: 'task', ref: { taskId: 'ag2b-work' } });
    await waitFor(() => expect(panel().querySelector('.detail .d-title')?.textContent).toBe('Independent work ag2b-work'));
    expect(within(panel().querySelector('.detail') as HTMLElement).getByRole('button', { name: '固定' })).toBeInTheDocument();
  });

  it('N12: a failed graph/detail read leaves the task tree, the tab and the tree\'s own detail', async () => {
    const { user } = await openDecide('/decide', { 'graph/detail': () => ({ status: 'rejected', code: 'unavailable', reason: 'busy' }) });
    await screen.findByRole('group', { name: '要决定' });
    await user.click(screen.getByRole('button', { name: PATH }));
    await waitFor(() => expect(panel().querySelector('.detail .d-title')?.textContent).toBe('Independent work ag2b-work'));
    expect(screen.getByRole('tab', { name: '任务图', hidden: true }).getAttribute('aria-selected')).toBe('true');
    expect(panel().textContent).not.toContain('读取失败。');
  });

  /* lead 12-01 item 8: no owner is read, so neither the hover card nor the detail draws a 负责 row (catches a “—” stub) */
  it('withItem: a click on a task with a card in the queue opens that card; its hover card and detail say so, without 负责', async () => {
    const { user, router } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(screen.getByRole('button', { name: '稍后处理' }));
    const row = await waitFor(() => [...panel().querySelectorAll<HTMLElement>('button.nb')].find((b) => b.querySelector('.tr-name')?.textContent === 'Independent work ag2b-work')!);
    fireEvent.mouseEnter(row);
    const card = await screen.findByRole('tooltip');
    expect(within(card).getByText('点一下打开决定卡 · 双击固定 · 右键新标签打开')).toBeInTheDocument();
    expect(within(card).queryByText('负责')).toBeNull();
    await user.click(row);
    await waitFor(() => expect(router.state.location.search).toContain('card='));
    expect(await screen.findByText('「Independent work ag2b-work」：自动返工已达上限（1/3）', { selector: 'section.decision *' })).toBeInTheDocument();
    expect(within(panel().querySelector('.detail') as HTMLElement).getByRole('button', { name: '打开决定卡' })).toBeInTheDocument();
    expect(within(panel().querySelector('.detail') as HTMLElement).queryByText('负责的 Agent')).toBeNull();
  });

  it('A5: 正在处理 is the work read’s own count, as on Main; a file off the map is said apart', async () => {
    const offMap = (_: unknown, reply: unknown) => {
      const out = structuredClone(reply) as { value: { files: Array<{ path: string }>; counts: { files: number; modules: number } } };
      out.value.files.push({ ...out.value.files[0]!, path: 'scripts/build.mjs' });
      out.value.counts = { ...out.value.counts, files: 3, modules: 3 };
      return out;
    };
    const { user } = await openDecide('/decide', { 'architecture/work-scope': offMap });
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(screen.getByRole('tab', { name: '架构图', hidden: true }));
    expect(await within(panel()).findByText('正在处理 3 个文件，在 3 个模块，其中 1 个不在架构图里')).toBeInTheDocument();
  });

  it('F1: with the pane’s 图例 open, Esc in the card goes back to its row and leaves the legend open', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(screen.getByRole('tab', { name: '任务图', hidden: true }));
    await user.click(within(panel()).getByRole('button', { name: '图例' }));
    cardButton('问秘书').focus();
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^「Independent work ag2b-work」：自动返工已达上限/ }));
    expect(screen.getByRole('dialog', { name: '图例' })).toBeInTheDocument();
  });

  it('fe2pd ③: with no Goal filter the rail\'s 秘书 link opens the main conversation of the navigation\'s Goal', async () => {
    await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    const link = [...document.querySelectorAll<HTMLAnchorElement>('.rail a')].find((a) => a.getAttribute('href')?.includes('/main'))!;
    expect(new URL(link.href, 'http://x').searchParams.get('goal')).toBe('ag2b-goal');
  });
});
