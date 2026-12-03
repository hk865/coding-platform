/**
 * 主对话's right panel maps after the map package (fe2qx): the hover card, 固定, 新标签打开, 进入这一层, a relation's
 * line, the node detail and its `graph/detail` read, 在对话里问, and the chosen flow on the architecture map, on the
 * Main board scene (Goal 场景目标: stages 重叠一 … 受阻; 改重叠文件一 satisfied in 重叠一, module UI; 改重叠文件二
 * running in 重叠二, module core-routes). Expected words are the old tests' (E3U-main-aux-task T-B10, T-B11, SPEC-3,
 * READS-11, SPEC-14; E3D-17 ⑤) and the old board's (`cardHint`, `taskDetail`, `detVals`, `semMarkRows`).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Main.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Reply = (route: string, input: unknown) => unknown;

function open(path = '/main?goal=scene-goal', reply: Reply = () => undefined) {
  const host = sceneHost({ reply: (route, input, body) => reply(route, input) ?? scene.reply(route, input, body) });
  const view = renderRoute(path, host.runtime());
  const calls = (route: string) => host.calls.filter((call) => call.route === route);
  return { host, calls, ...view };
}
const panel = () => document.querySelector('aside.panel') as HTMLElement;
const square = (name: string) => screen.findByRole('button', { name });
const detail = () => panel().querySelector('section.detail') as HTMLElement | null;
const dd = (box: HTMLElement, key: string) => [...box.querySelectorAll('dt')].find((dt) => dt.textContent === key)?.nextElementSibling?.textContent;
const WORK2 = '改重叠文件二，执行中';
const sections = (calls: ReturnType<typeof open>['calls']) => calls('graph/detail').map((call) => (call.input as { section: string }).section);

describe('主对话 right panel maps', () => {
  /* lead 12-01 (the switch): no owner is read, so neither the card nor the detail draws 负责 (catches a “—” stub) */
  it('T-B10/SPEC-3: hovering a task reads nothing; its card names its stage and module, without 负责 (catches a card that reads, or loses graph/hover)', async () => {
    const { host, calls } = open();
    const task = await screen.findByRole('button', { name: WORK2 }, { timeout: 5000 });
    await waitFor(() => expect(calls('graph/hover')).toHaveLength(1));
    await new Promise((done) => setTimeout(done, 50));
    const before = host.calls.length;
    fireEvent.mouseEnter(task);
    const card = await screen.findByRole('tooltip');
    expect(await within(card).findByText('重叠二 · core-routes')).toBeInTheDocument();
    expect(dd(card, '负责')).toBeUndefined();
    expect(within(card).getByText('点一下看详情 · 双击固定 · 右键新标签打开')).toBeInTheDocument();
    expect(host.calls.length).toBe(before);
    fireEvent.mouseLeave(task);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('T-B11/E3D-17 ⑤: a clicked task reads graph/detail summary, participants and risks and shows its detail; 关闭详情 closes it', async () => {
    const { user, calls } = open();
    await user.click(await square(WORK2));
    await waitFor(() => expect(sections(calls)).toEqual(['summary', 'participants', 'risks']));
    expect((calls('graph/detail')[0]!.input as { node: { ref: { taskId: string } } }).node.ref.taskId).toBe('scene-work-2');
    await waitFor(() => expect(detail()?.querySelector('.d-title')?.textContent).toBe('改重叠文件二'));
    expect(dd(detail()!, '负责的 Agent')).toBeUndefined();
    expect(dd(detail()!, '语义')).toBe('—');
    await user.click(within(detail()!).getByRole('button', { name: '关闭详情' }));
    expect(detail()).toBeNull();
  });

  it('READS-11: a click on the goal row reads no graph/detail; its detail lists the stages', async () => {
    const { user, calls } = open();
    await square(WORK2);
    await user.click(panel().querySelector('.tr.root .tr-lb') as HTMLElement);
    await waitFor(() => expect(detail()?.querySelector('.d-title')?.textContent).toBe('场景目标'));
    expect(within(detail()!).getByRole('button', { name: '重叠二' })).toBeInTheDocument();
    expect(calls('graph/detail')).toHaveLength(0);
  });

  it('固定, 进入这一层 and 新标签打开: a pin is marked and listed, a stage becomes the map\'s level with crumbs back, a node opens in its own tab', async () => {
    const { user } = open();
    fireEvent.doubleClick(await square(WORK2));
    await waitFor(() => expect(detail()?.querySelector('.d-pinned')?.textContent).toBe('已固定'));
    expect(within(detail()!).getByRole('button', { name: '取消固定' })).toBeInTheDocument();
    await user.click([...panel().querySelectorAll<HTMLElement>('.tr-lb')].find((b) => b.querySelector('.tr-name')?.textContent === '重叠一')!);
    await waitFor(() => expect(detail()?.querySelector('.d-title')?.textContent).toBe('重叠一'));
    expect(within(detail()!.querySelector('.d-pins') as HTMLElement).getByText('改重叠文件二')).toBeInTheDocument();
    await user.click(within(detail()!).getByRole('button', { name: '进入这一层' }));
    const crumbs = await within(panel()).findByRole('navigation', { name: '层级' });
    expect(within(crumbs).getAllByRole('button').map((b) => b.textContent)).toEqual(['场景目标', '重叠一']);
    await user.click(within(crumbs).getByRole('button', { name: '场景目标' }));
    expect(within(panel()).queryByRole('navigation', { name: '层级' })).toBeNull();
    fireEvent.contextMenu(await square(WORK2));
    expect(await within(panel()).findByRole('tab', { name: /改重叠文件二/ })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(detail()?.className).toBe('detail is-page'));
    expect(within(detail()!).queryByRole('button', { name: '固定' })).toBeNull();
    expect(within(detail()!).getByRole('button', { name: '在对话里问' })).toBeInTheDocument();
  });

  it('A7: the Goal’s node page (新标签打开) has its 目标原文, as the detail under the map does', async () => {
    open();
    await square(WORK2);
    fireEvent.contextMenu(panel().querySelector('.tr.root .tr-lb') as HTMLElement);
    await waitFor(() => expect(detail()?.className).toBe('detail is-page'));
    expect(dd(detail()!, '目标原文')).toBe('场景目标');
  });

  it('SPEC-14: a related task in the detail draws its dependency line on hover and opens on a click (catches a relation without its line)', async () => {
    const withDep: Reply = (route) => {
      if (route !== 'tasks/query') return undefined;
      const reply = structuredClone(scene.reply('tasks/query', { goalRef: { goalId: 'scene-goal' } }, undefined)) as { value: { plan: { executionDag: unknown } } };
      reply.value.plan.executionDag = { dependsOn: [{ taskId: 'scene-work-2', dependsOnId: 'scene-work-1' }] };
      return reply;
    };
    const { user, calls } = open('/main?goal=scene-goal', withDep);
    await user.click(await square(WORK2));
    const dep = await within(panel()).findByRole('button', { name: '改重叠文件一' });
    expect(dep.closest('section.detail')).not.toBeNull();
    fireEvent.mouseEnter(dep);
    await waitFor(() => expect(panel().querySelector('svg.deps path.dl')).not.toBeNull());
    await user.click(dep);
    await waitFor(() => expect(detail()?.querySelector('.d-title')?.textContent).toBe('改重叠文件一'));
    await waitFor(() => expect(calls('graph/detail').some((call) => (call.input as { node: { ref: { taskId: string } } }).node.ref.taskId === 'scene-work-1')).toBe(true));
  });

  it('decision 33: 在对话里问 puts the node in the composer as a reference', async () => {
    const { user } = open();
    await user.click(await square(WORK2));
    await user.click(await within(panel()).findByRole('button', { name: '在对话里问' }));
    expect(await screen.findByText(/^引用：改重叠文件二，执行中/)).toBeInTheDocument();
  });

  it('A4: a conflict card counts its own files; the two the architecture lacks are plain rows 不在架构图里 (polish 121-178 package 3)', async () => {
    type Queue = { value: { waitingAnswer: Array<{ cardKey: string; objects: Array<{ path: string; label: string }> }> } };
    const twoOff: Reply = (route, input) => {
      if (route !== 'decisions/queue') return undefined;
      const reply = structuredClone(scene.reply(route, input, undefined)) as Queue;
      for (const card of reply.value.waitingAnswer.filter((c) => c.cardKey === 'scene-goal-files')) {
        card.objects = [card.objects[1]!, ...['tests/a.test.ts', 'tests/b.test.ts'].map((path) => ({ ...card.objects[0]!, path, label: path }))];
      }
      return reply;
    };
    const { user } = open('/main?goal=scene-goal-2', twoOff);
    await user.click(await screen.findByTitle('打开第一条要决定的事', {}, { timeout: 5000 }));
    await user.click(await screen.findByTitle(/ · 在架构图里看重叠的文件$/));
    /* broken: no count (or the one the map holds), and the two test files go unmentioned */
    expect(await within(panel()).findByText('两个目标都要改 3 个文件，图上找到 1 个')).toBeInTheDocument();
    expect(within(panel()).getByText(/^两个目标都要改/)).toHaveAttribute('title', '两个目标都要改 3 个文件，图上找到 1 个');
    expect([...panel().querySelectorAll('.qrow.is-plain')].map((row) => row.textContent)).toEqual(['tests/a.test.ts不在架构图里', 'tests/b.test.ts不在架构图里']);
  });

  it('A5: 正在处理 is the work read’s own count (the architecture page’s); a file off the map is said apart (catches the count of the files the map holds)', async () => {
    type Work = { value: { files: Array<{ path: string }>; counts: { files: number; modules: number } } };
    const offMap: Reply = (route, input) => {
      if (route !== 'architecture/work-scope') return undefined;
      const reply = structuredClone(scene.reply(route, input, undefined)) as Work;
      reply.value.files.push({ ...reply.value.files[0]!, path: 'scripts/build.mjs' });
      reply.value.counts = { ...reply.value.counts, files: 2, modules: 2 };
      return reply;
    };
    const { user } = open('/main?goal=scene-goal', offMap);
    await user.click(await screen.findByRole('tab', { name: '架构图' }, { timeout: 5000 }));
    expect(await within(panel()).findByText('正在处理 2 个文件，在 2 个模块，其中 1 个不在架构图里')).toBeInTheDocument();
    expect(within(panel()).getByText(/^正在处理/)).toHaveAttribute('title', '正在处理 2 个文件，在 2 个模块，其中 1 个不在架构图里');
  });

  it('F1: with the pane’s 图例 open, Esc in the composer keeps the focus there', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: '图例' }, { timeout: 5000 }));
    const box = screen.getByRole('textbox', { name: '发给秘书' });
    await user.type(box, '先写一句{Escape}');
    expect(box).toHaveFocus();
  });

  it('D8: with no Goal and no adopted architecture each map tab says how its map comes, with no 图例 or 在大窗格里打开', async () => {
    const nothing: Reply = (route, input) => {
      if (route === 'architecture/read') return { status: 'rejected', code: 'not_found', reason: 'none' };
      if (route !== 'goals/list') return undefined;
      const reply = structuredClone(scene.reply(route, input, undefined)) as { value: { goals: unknown[] } };
      reply.value.goals = [];
      return reply;
    };
    const { user } = open('/main', nothing);
    expect((await screen.findByText('采用后自动执行，方案里的任务画在这里。', {}, { timeout: 5000 })).closest('aside.panel')).not.toBeNull();
    expect(within(panel()).queryByRole('button', { name: '图例' })).toBeNull();
    expect(within(panel()).queryByRole('link', { name: /在大窗格里打开/ })).toBeNull();
    await user.click(within(panel()).getByRole('tab', { name: '架构图' }));
    expect(await within(panel()).findByText(/^秘书起草第一个方案时会一起给出初始架构/)).toBeInTheDocument();
    expect(within(panel()).queryByRole('button', { name: '图例' })).toBeNull();
  });

  it('D10: a flow opened from a link draws on 全部, every step with its line (catches it left on 当前工作, its ends folded away)', async () => {
    /* the flow's ends are the modules src/app and src/core/work-graph: the catalog's Host and Core under those ids */
    const ids: Reply = (route, input) => (route === 'architecture/read'
      ? JSON.parse(JSON.stringify(scene.reply(route, input, undefined)).replaceAll('"scene-host"', '"src/app"').replaceAll('"scene-core"', '"src/core/work-graph"')) : undefined);
    open('/main?goal=scene-goal#flow=f-flow-1', ids);
    expect(await screen.findAllByText(/^第 1 步/, {}, { timeout: 5000 })).not.toEqual([]);
    expect(within(within(panel()).getByRole('group', { name: '显示范围' })).getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryAllByText(/没画线$/)).toEqual([]);
  });

  it('B9-M3: #flow dims the rows off the flow and says which steps it could not draw (catches the flow drawn without its rest dimmed)', async () => {
    const { user } = open('/main?goal=scene-goal#flow=f-flow-1');
    /* the flow opens on 全部 (D10); back on 当前工作 its ends off the work fold away */
    await user.click(await screen.findByRole('button', { name: '当前工作' }, { timeout: 5000 }));
    await screen.findByText('第 1 步 · 第 3 步');
    expect(panel().querySelector('.tree.focus')).not.toBeNull();
    expect(panel().querySelectorAll('.tr.dim').length).toBeGreaterThan(0);
    expect(panel().querySelector('.tr.dim .tr-name')?.textContent).not.toBe('');
    expect(screen.getAllByText(/^第 \d+ 步(有一头收在小格子里（.+），没画线|不在了)$/).length).toBeGreaterThan(0);
  });
});
