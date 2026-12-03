/**
 * The Goals page (Goals spec §9) on the board-check scene (`tests/web/scenes/Goals.scene.mjs`): the real route table,
 * the Host gate and the api layer on a scene Host. Expected words are the board's (Goals.dc.html template and its
 * data-mode values) and the old E3G / CU16 / clkb / GAPB-7a / GAPA2 tests'; what a click sends is read from the
 * Host's recorded calls. 改主意 is not drawn (ruling 9), so G19 now pins that it is gone; G42 follows the prototype's
 * divider direction (→ narrows the panel, lead's first-batch ruling).
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Goals.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Call = { route: string; input: unknown; body: unknown };
type Reply = (route: string, input: unknown) => unknown;
const calls = (host: { calls: Call[] }, route: string) => host.calls.filter((call) => call.route === route);
const WRITE = /reorder|decisions\/answer|requests\/submit/;
const writes = (host: { calls: Call[] }) => host.calls.filter((call) => WRITE.test(call.route));
/** A graph write's request (`{ input, meta }`), the first one sent on the route. */
type Sent = { input: { source: unknown; selection: Record<string, unknown>; text: string } & Record<string, unknown>; meta: { expected: unknown } };
const sent = (host: { calls: Call[] }, route: string) => calls(host, route)[0]!.input as Sent;
const QUEUED = { status: 'queued', requestRoot: { projectId: 'e3g-scene', queryJobId: 'scene-ask' }, round: { projectId: 'e3g-scene', queryJobId: 'scene-ask' } };
/** The scene answers every read; the writes commit (a test may answer a route its own way first). */
const committing: Reply = (route) => (route === 'goals/reorder' || route === 'decisions/answer' ? { status: 'committed', value: {} }
  : route === 'requests/submit' ? QUEUED
  : route === 'requests/read' ? { status: 'ready', value: { rounds: [{ answer: '会先等目标 1 改完。' }] } } : undefined);
const OVERLAP = ['src/ui/views.ts', 'src/app/core-routes.ts'];
const goalRef = (goalId: string) => ({ aggregateType: 'Goal', projectId: 'e3g-scene', goalId });
const card = () => (scene.reply('goals/conflicts') as { value: { cards: Array<{ source: { pins: unknown[] } }> } }).value.cards[0]!;

async function open(path = '/goals?goal=scene-goal', reply?: Reply, wait = true) {
  const host = sceneHost({ now: scene.now, reply: (route, input) => reply?.(route, input) ?? committing(route, input) ?? scene.reply(route, input) });
  const view = renderRoute(path, host.runtime());
  if (wait) await screen.findByRole('list', { name: '目标，按顺序排列' }, { timeout: 4000 });
  if (wait) await screen.findAllByRole('listitem');
  return { host, ...view };
}
const rows = () => within(screen.getByRole('list', { name: '目标，按顺序排列' })).getAllByRole('listitem')
  .sort((a, b) => Number(a.getAttribute('aria-posinset')) - Number(b.getAttribute('aria-posinset')));
const rowNamed = (name: string) => rows().find((row) => row.querySelector('.row-name')?.textContent === name)!;
const conflict = () => screen.getByRole('region', { name: '冲突' });
const factsOf = (root: Element) => [...root.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent ?? '']);
const shell = () => document.querySelector('[data-page="goals"]')!;

describe('Goals page: the order (E3G-1)', () => {
  it('G01/G02/G06 the back link keeps the current Goal; rows in order; ?goal= names the current row and the head', async () => {
    const { host } = await open('/goals?goal=scene-goal-2');
    expect(screen.getByRole('link', { name: '返回工作台' })).toHaveAttribute('href', '/main?goal=scene-goal-2');
    expect(rows().map((row) => row.querySelector('.row-ord')!.textContent)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(rows().slice(0, 3).map((row) => row.querySelector('.row-name')!.textContent)).toEqual(['场景目标一', '场景目标二', '场景目标三']);
    expect(rowNamed('场景目标二')).toHaveAttribute('aria-current', 'true');
    expect(rowNamed('场景目标一')).not.toHaveAttribute('aria-current');
    expect(document.querySelector('.head-sub')!.textContent).toBe('E3G scene · 6 个目标 · 场景目标二'); // polish.md R4: the project by its name (was its id)
    expect(writes(host)).toEqual([]);
  });

  it('G07 without ?goal= the first unfinished Goal is current', async () => {
    await open('/goals');
    expect(rowNamed('场景目标一')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: '返回工作台' })).toHaveAttribute('href', '/main?goal=scene-goal');
  });

  it('G03/G08 one row opens at a time and states progress, line, changes and autonomy', async () => {
    const { user } = await open();
    const name = (row: HTMLElement) => row.querySelector<HTMLButtonElement>('.gx-name')!;
    await user.click(name(rowNamed('场景目标一')));
    expect(name(rowNamed('场景目标一'))).toHaveAttribute('aria-expanded', 'true');
    expect(factsOf(rowNamed('场景目标一')).map(([k]) => k).slice(0, 4)).toEqual(['进度', '工作线', '改动', '自治']);
    await user.click(name(rowNamed('场景目标二')));
    expect(rowNamed('场景目标一').querySelector('.row-more')).toBeNull();
    expect(rowNamed('场景目标二').querySelector('.row-more')).not.toBeNull();
  });

  it('G04 目标一 下移 (= 目标二 上移) writes the full order with every Goal pin; the focus stays with the moved Goal', async () => {
    let moved = false;
    const { host, user } = await open('/goals?goal=scene-goal', (route) => {
      if (route === 'goals/reorder') moved = true;
      if (route !== 'goals/list' || !moved) return undefined;
      const answer = structuredClone(scene.reply('goals/list')) as { value: { goals: Array<{ order: number }> } };
      [answer.value.goals[0]!.order, answer.value.goals[1]!.order] = [answer.value.goals[1]!.order, answer.value.goals[0]!.order];
      return answer;
    });
    const list = (scene.reply('goals/list') as { value: { goals: Array<{ ref: unknown; revision: number }> } }).value.goals;
    const domOrder = () => [...screen.getByRole('list', { name: '目标，按顺序排列' }).children].map((row) => row.querySelector('.row-name')!.textContent);
    const before = domOrder();
    await user.click(within(rowNamed('场景目标一')).getByRole('button', { name: /下移/ }));
    await waitFor(() => expect(calls(host, 'goals/reorder')).toHaveLength(1));
    const call = sent(host, 'goals/reorder');
    const order = [list[1], list[0], ...list.slice(2)];
    expect(call.input).toEqual({ workspace: { projectId: 'e3g-scene', workspaceId: 'e3g-scene' }, goalOrder: order.map((g) => g!.ref) });
    expect(call.meta.expected).toEqual(order.map((g) => ({ ref: g!.ref, revision: g!.revision })));
    await waitFor(() => expect(rowNamed('场景目标一')).toHaveAttribute('aria-posinset', '2'));
    expect(rowNamed('场景目标一').contains(document.activeElement)).toBe(true);
    expect(domOrder()).toEqual(before);
  });

  it('G05 the first up and last down arrows are off and write nothing', async () => {
    const { host, user } = await open();
    const [up] = rows()[0]!.querySelectorAll<HTMLElement>('.order-acts button');
    const [, down] = rows()[5]!.querySelectorAll<HTMLElement>('.order-acts button');
    act(() => up!.focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('已经在第 1 位');
    for (const arrow of [up!, down!]) {
      expect(arrow).toHaveClass('is-off');
      expect(arrow).toHaveAttribute('aria-disabled', 'true');
      await user.click(arrow);
    }
    expect(calls(host, 'goals/reorder')).toHaveLength(0);
  });

  it('P16-1/P16-4/T7/T8 the rows say why: the rework cap, the running Goal waits and why, the work after a delivery', async () => {
    const { user } = await open();
    expect(rowNamed('场景目标一').querySelector('.gx-line')!.textContent).toContain('自动返工已达上限（3/3）');
    expect(rowNamed('场景目标二').querySelector('.gx-line')!.textContent).toMatch(/在等回复或新进展$/);
    expect(rowNamed('场景目标一').querySelector('.gx-line')!.textContent).not.toContain('在等回复或新进展');
    await user.click(rowNamed('场景目标二').querySelector('.gx-name')!);
    expect(factsOf(rowNamed('场景目标二')).filter(([k]) => k === '在等')).toHaveLength(1);
    expect(rowNamed('补充报告示例').querySelector('.gx-line')!.textContent).toContain('接着目标 4 之后加的工作');
    expect(rowNamed('交付检查报告').querySelector('.gx-line')!.textContent).toBe('已完成 · 之后的工作在目标 5、目标 6');
    expect(rowNamed('交付检查报告').querySelector('.sq')!.className).toContain('s-satisfied');
  });
});

describe('Goals page: the conflict (E3G-2, clkb)', () => {
  it('G10/G11 the card names both Goals and the two overlapping files; 详情 lists it and the null time as —', async () => {
    const { user } = await open();
    const box = within(conflict()).getByRole('region', { name: '目标 2 与目标 1 冲突' });
    expect(within(box).getAllByTitle('在架构图里选中它').map((b) => b.textContent)).toEqual(OVERLAP);
    await user.click(within(box).getByRole('button', { name: '详情' }));
    const facts = factsOf(box.querySelector('.dc-facts')!);
    expect(facts.map(([k]) => k)).toEqual(['重叠的文件', '检测时间', '其他目标']);
    expect([...box.querySelectorAll('.dc-facts .d-file')].map((f) => f.getAttribute('title'))).toEqual(OVERLAP);
    expect(facts[1]![1]).toBe('—');
    expect(screen.queryByRole('button', { name: '改主意' })).toBeNull();
  });

  it('G12/G18 the options start unpicked; 确定 is off and writes nothing; picking one writes nothing', async () => {
    const { host, user } = await open();
    const options = within(conflict()).getAllByRole('radio');
    expect(options.map((o) => [o.textContent, o.getAttribute('aria-checked')])).toEqual([['等前一个目标', 'false'], ['调整顺序', 'false'], ['接受风险并行', 'false']]);
    const go = within(conflict()).getByRole('button', { name: '确定' });
    expect(go).toHaveClass('is-off');
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(within(conflict()).getByText('先选一种处理办法')).toBeInTheDocument();
    await user.click(go);
    await user.click(options[0]!);
    expect(options[0]).toHaveAttribute('aria-checked', 'true');
    expect(within(conflict()).getByText('先只做方案，等另一个目标完成再开始执行。')).toBeInTheDocument();
    expect(writes(host)).toEqual([]);
  });

  it.each([
    [0, { kind: 'conflict_wait', earlier: goalRef('scene-goal'), later: goalRef('scene-goal-2') }],
    [2, { kind: 'conflict_parallel', earlier: goalRef('scene-goal'), later: goalRef('scene-goal-2') }],
  ])('G13/G15 option %i answers the card with its own source and pins', async (index, selection) => {
    const { host, user } = await open();
    await user.click(within(conflict()).getAllByRole('radio')[index]!);
    await user.click(within(conflict()).getByRole('button', { name: '确定' }));
    await waitFor(() => expect(calls(host, 'decisions/answer')).toHaveLength(1));
    const body = sent(host, 'decisions/answer');
    expect(body.input.selection).toMatchObject(selection);
    expect(body.input.source).toEqual(card().source);
    expect(body.input.text).toBe('');
    expect(body.meta.expected).toEqual(card().source.pins);
    await waitFor(() => expect(within(conflict()).getAllByRole('radio').every((o) => o.getAttribute('aria-checked') === 'false')).toBe(true));
  });

  it('G14 调整顺序 sends the later Goal ahead of the earlier one in the full order', async () => {
    const { host, user } = await open();
    await user.click(within(conflict()).getByRole('radio', { name: '调整顺序' }));
    await user.click(within(conflict()).getByRole('button', { name: '确定' }));
    await waitFor(() => expect(calls(host, 'decisions/answer')).toHaveLength(1));
    const selection = sent(host, 'decisions/answer').input.selection as { kind: string; goalOrder: Array<{ goalId: string }> };
    expect(selection.kind).toBe('conflict_order');
    expect(selection.goalOrder.map((g) => g.goalId)).toEqual(['scene-goal-2', 'scene-goal', 'scene-goal-3', 'scene-delivered', 'scene-follow-up-1', 'scene-follow-up-2']);
  });

  it('GW2 a refused answer says so in the head, the section and the card foot until the next read', async () => {
    const { user } = await open('/goals?goal=scene-goal', (route) => (route === 'decisions/answer' ? { status: 'rejected', code: 'unavailable', reason: 'x' } : undefined));
    await user.click(within(conflict()).getByRole('radio', { name: '接受风险并行' }));
    await user.click(within(conflict()).getByRole('button', { name: '确定' }));
    /* GB:1816, 1824, 1991: the section label, the card foot and the head all carry the write's words */
    expect(await within(conflict()).findAllByText('暂时写不了，可以重试。')).toHaveLength(2);
    expect(document.querySelector('.head-sub')!.textContent).toBe('E3G scene · 6 个目标 · 场景目标一 · 暂时写不了，可以重试。');
    expect(within(conflict()).getByRole('radio', { name: '接受风险并行' })).toHaveAttribute('aria-checked', 'true');
  });

  it('P07-7/P19-8 an answered card is one line; both rows keep 与 <other> 并行，已接受风险, also after 上移 rereads the conflicts', async () => {
    const conflicts = structuredClone(scene.reply('goals/conflicts')) as { value: { cards: unknown[] } };
    conflicts.value.cards = [];
    const { host, user } = await open('/goals?goal=scene-goal', (route) => (route === 'goals/conflicts' ? conflicts : undefined));
    const done = '已接受并行风险：与目标 3 并行，已接受风险；与目标 1 并行，已接受风险';
    expect(conflict().querySelector('.plan-line')!.textContent).toBe(done);
    expect(within(conflict()).queryByRole('button', { name: '确定' })).toBeNull();
    expect(rowNamed('场景目标一').querySelector('.gx-line')!.textContent).toContain('与目标 3 并行，已接受风险');
    expect(rowNamed('场景目标三').querySelector('.gx-line')!.textContent).toContain('与目标 1 并行，已接受风险');
    await user.click(within(rowNamed('场景目标二')).getByRole('button', { name: /上移/ }));
    await waitFor(() => expect(calls(host, 'goals/conflicts')).toHaveLength(2));
    expect(conflict().querySelector('.plan-line')!.textContent).toBe(done);
  });

  it('G17/G35 without a conflict: no card, no architecture read, the conflicts read once', async () => {
    const none = { status: 'ready', value: { cards: [], labels: [], footprintCompleteness: 'complete', sourceCursor: null } };
    const { host } = await open('/goals?goal=scene-goal', (route) => (route === 'goals/conflicts' ? none : undefined));
    expect(within(conflict()).queryByRole('radio')).toBeNull();
    expect(calls(host, 'goals/conflicts')).toHaveLength(1);
    expect(calls(host, 'architecture/read')).toHaveLength(0);
  });
});

describe('Goals page: asking the secretary (E3G-3, GAPB-7a)', () => {
  it('G20 问秘书 opens the box with the conflict as its reference and writes nothing', async () => {
    const { host, user } = await open();
    await user.click(within(conflict()).getByRole('button', { name: '问秘书' }));
    expect(document.querySelector('.composer-to')!.textContent).toBe('发给：秘书（主对话）· 记在当前目标的对话里');
    expect(document.querySelector('.composer-ref')!.textContent).toBe('引用：目标 2 与目标 1 冲突：都要改 src/ui/views.ts、src/app/core-routes.ts');
    expect(screen.getByLabelText('发给秘书')).toHaveAttribute('placeholder', '问秘书，比如：这个冲突会耽误什么？');
    expect(writes(host)).toEqual([]);
  });

  it('G21/G22/G23 发送 is off on an empty draft; it submits the typed words for the current Goal, then closes with the bubble and the answer', async () => {
    const { host, user } = await open('/goals?goal=scene-goal-2');
    await user.click(within(conflict()).getByRole('button', { name: '问秘书' }));
    const send = screen.getByRole('button', { name: '发送' });
    expect(send).toHaveClass('is-off');
    await user.click(send);
    expect(calls(host, 'requests/submit')).toHaveLength(0);
    await user.type(screen.getByLabelText('发给秘书'), '把冲突记下来');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/read')).toHaveLength(1));
    const input = calls(host, 'requests/submit')[0]!.input as Record<string, unknown>;
    expect(input).toMatchObject({ text: '把冲突记下来', goalId: 'scene-goal-2', references: [], continues: null, recipient: null });
    expect(input.commandId).toEqual(expect.any(String));
    expect(calls(host, 'requests/read')[0]!.input).toEqual({ requestRoot: QUEUED.requestRoot });
    const log = screen.getByRole('log', { name: '这一页的记录' });
    expect(await within(log).findByText('把冲突记下来')).toHaveClass('bubble');
    expect(within(log).getByText('会先等目标 1 改完。').closest('.msg-agent')!.textContent).toContain('秘书（主对话）');
    expect(document.querySelector('.composer')).toBeNull();
  });

  it('GW3 a refused send keeps the box open and says why under it', async () => {
    const { user } = await open('/goals?goal=scene-goal', (route) => (route === 'requests/submit' ? { status: 'rejected', code: 'unavailable', reason: 'x' } : undefined));
    await user.click(within(conflict()).getByRole('button', { name: '问秘书' }));
    await user.type(screen.getByLabelText('发给秘书'), '为什么');
    await user.click(screen.getByRole('button', { name: '发送' }));
    expect(await screen.findByRole('alert')).toHaveClass('tx-failed');
    expect(screen.getByLabelText('发给秘书')).toHaveValue('为什么');
  });

  it('G24 在对话里问 on the selected file sends it as one structured reference for the current Goal', async () => {
    const { host, user } = await open();
    await user.click(within(conflict()).getAllByTitle('在架构图里选中它')[0]!);
    await user.click(within(document.querySelector<HTMLElement>('.detail')!).getByRole('button', { name: '在对话里问' }));
    expect(screen.getByLabelText('发给秘书')).toHaveAttribute('placeholder', '问秘书，比如：它和这次冲突有关吗？');
    await user.type(screen.getByLabelText('发给秘书'), '这个文件为什么冲突');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/submit')).toHaveLength(1));
    expect(calls(host, 'requests/submit')[0]!.input).toMatchObject({ text: '这个文件为什么冲突', goalId: 'scene-goal',
      references: [{ path: 'src/ui/views.ts', startLine: null, endLine: null, snapshot: null }] });
  });

  it('G4-1/G4-2/G4-3 文件 reads one files/list with the real tree; a file page quotes line 1 into the draft and sends it', async () => {
    const { host, user } = await open();
    expect(document.querySelector('.fpage')).toBeNull();
    expect(calls(host, 'files/read')).toHaveLength(0);
    await user.click(screen.getByRole('tab', { name: /^文件/ }));
    await waitFor(() => expect(calls(host, 'files/list')).toHaveLength(1));
    expect(screen.queryByText('server.ts')).toBeNull();
    const aside = within(document.querySelector<HTMLElement>('aside.panel')!);
    await user.click(await aside.findByRole('button', { name: 'src' }));
    await user.click(await aside.findByRole('button', { name: 'ui' }));
    await user.click(await aside.findByRole('button', { name: 'views.ts' }));
    await waitFor(() => expect(calls(host, 'files/read')).toHaveLength(1));
    expect((calls(host, 'files/read')[0]!.input as { path: string }).path).toBe('src/ui/views.ts');
    await user.click(await screen.findByRole('button', { name: /选中第 1 行/ }));
    await user.click(screen.getByRole('button', { name: /引用到草稿/ }));
    expect(document.querySelector('.cq-path')!.textContent).toBe('src/ui/views.ts');
    expect(document.querySelector('.cq-lines')!.textContent).toBe('第 1 行');
    await user.type(screen.getByLabelText('发给秘书'), '看这一行');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(calls(host, 'requests/submit')).toHaveLength(1));
    expect((calls(host, 'requests/submit')[0]!.input as { references: unknown }).references)
      .toEqual([{ path: 'src/ui/views.ts', startLine: 1, endLine: 1, snapshot: null }]);
  });
});

describe('Goals page: the maps (E3G-4)', () => {
  it('G30/G31/G36 架构图 is the default tab, lights the overlap as 需要你决定; the range and the file ref are local', async () => {
    const { host, user } = await open();
    expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true');
    const file = (await screen.findByText('views.ts', { selector: 'aside .tr-name' })).closest('.tr')!;
    expect(file.querySelector('.sq')!.className).toContain('s-decide');
    const before = host.calls.length;
    const overlap = screen.getByRole('button', { name: '重叠的文件' });
    expect(overlap).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 个文件两个目标都要改')).toHaveAttribute('title', '2 个文件两个目标都要改');
    await user.click(screen.getByRole('button', { name: '两个目标的文件' }));
    expect(overlap).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('tab', { name: '任务图' }));
    await user.click(within(conflict()).getByRole('button', { name: 'src/ui/views.ts' }));
    expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true');
    expect(document.querySelector('.detail')!.textContent).toContain('views.ts');
    expect(host.calls.length).toBe(before);
  });

  it('W3 the conflict’s architecture holds the files the two plans change and the overlapping ones, also those the catalog does not list', async () => {
    const moved: Reply = (route, input) => (route === 'tasks/query' || route === 'goals/conflicts'
      ? JSON.parse(JSON.stringify(scene.reply(route, input)).replaceAll('src/ui/views.ts', 'src/ui/panel.ts').replaceAll('src/ui/hooks.ts', 'src/ui/list.ts')) : undefined);
    const { user } = await open('/goals?goal=scene-goal', moved);
    const file = (await screen.findByText('panel.ts', { selector: 'aside .tr-name' })).closest('.tr')!;
    expect(file.querySelector('.sq')!.className).toContain('s-decide');
    await user.click(screen.getByRole('button', { name: '两个目标的文件' }));
    expect(await screen.findByText('list.ts', { selector: 'aside .tr-name' })).toBeInTheDocument();
  });

  /* also lead 12-01 item 8: 负责 is a stub here, so neither the card nor the detail draws it (catches a “—” row) */
  it('G32/G33/G34 任务图 draws both Goals; hovering a task is a local card; its detail lists the overlap under 冲突, without 负责', async () => {
    const { host, user } = await open();
    await user.click(screen.getByRole('tab', { name: '任务图' }));
    const pane = document.querySelector('aside .pbody')!;
    expect(pane.textContent).toContain('场景目标一');
    expect(pane.textContent).toContain('场景目标二');
    expect(screen.getByRole('link', { name: /在大窗格里打开/ })).toHaveAttribute('href', '/tasks?goal=scene-goal');
    const before = host.calls.length;
    const task = within(pane as HTMLElement).getAllByText('改重叠文件一')[0]!.closest('button')!;
    fireEvent.mouseEnter(task);
    const card = await screen.findByRole('tooltip');
    expect(card.textContent).toContain('views.ts');
    expect(card.textContent).not.toContain('负责');
    fireEvent.mouseLeave(task);
    await user.click(task);
    const detail = await waitFor(() => document.querySelector('.detail')!);
    const conflictRel = [...detail.querySelectorAll('.d-rel .k')].find((k) => k.textContent === '冲突')!.nextElementSibling!;
    expect(conflictRel.textContent).toContain('src/ui/views.ts');
    expect(conflictRel.textContent).toContain('也要改：改重叠文件一');
    /* A6, A7: the path starts at the project's name, the Goal short as 目标 n (catches the project id or the whole name) */
    expect([...detail.querySelectorAll('.d-crumbs .c')].map((c) => c.textContent)).toEqual(['E3G scene', '目标 1', '重叠一', '改重叠文件一']);
    expect(detail.textContent).not.toContain('负责的 Agent');
    expect(calls(host, 'graph/detail')).toHaveLength(0);
    expect(calls(host, 'graph/hover')).toHaveLength(0);
    expect(host.calls.length).toBe(before);
  });
});

describe('Goals page: the shell (E3G-5)', () => {
  it('G40/G41/G42 theme, panel and divider are local; → narrows the panel (480 → 464)', async () => {
    const { host, user } = await open();
    const before = host.calls.length;
    expect(shell()).toHaveClass('kit', 'gx', 'is-split');
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    expect(shell()).toHaveClass('t-light');
    expect(screen.getByRole('button', { name: '切换到深色' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    expect(shell()).toHaveClass('no-panel');
    await user.click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    const divider = screen.getByRole('separator', { name: '调整右栏宽度' });
    expect(divider).toHaveAttribute('aria-valuenow', '480');
    fireEvent.keyDown(divider, { key: 'ArrowRight' });
    expect(divider).toHaveAttribute('aria-valuenow', '464');
    expect(host.calls.length).toBe(before);
  });

  it('G43/G44 the first screen reads the list and the conflicts once on one stream; a new Session rereads the lines once', async () => {
    const { host } = await open();
    await waitFor(() => expect(calls(host, 'workflow/driver-read').length).toBeGreaterThan(0));
    const count = (path: string) => host.requests.filter((p) => p.endsWith(path)).length;
    expect(calls(host, 'goals/list')).toHaveLength(1);
    expect(calls(host, 'goals/conflicts')).toHaveLength(1);
    expect(count('/core/changes')).toBe(1);
    const lines = calls(host, 'lines/list').length;
    act(() => host.stream.emit({ name: 'change', id: 'c0000000002', data: { projectId: 'e3g-scene', kinds: ['sessions'] } }));
    await waitFor(() => expect(calls(host, 'lines/list')).toHaveLength(lines + 1));
    expect(count('/core/changes')).toBe(1);
  });

  it('G45/ruling 10 a failed list read shows the read failure with 重试 and keeps the URL Goal on the links', async () => {
    await open('/goals?goal=scene-goal-2', (route) => (route === 'goals/list' ? { status: 'rejected', code: 'forbidden', reason: 'x' } : undefined), false);
    expect(await screen.findByRole('button', { name: '重试' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '返回工作台' })).toHaveAttribute('href', '/main?goal=scene-goal-2');
  });
});
