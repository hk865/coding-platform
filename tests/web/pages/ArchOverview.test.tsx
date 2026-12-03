/**
 * The full architecture page (`/workbench/architecture`) on the board scene `tests/web/scenes/ArchOverview.scene.mjs`
 * (project coding-platform, Goal arch-goal): the behaviour ArchOverview spec §9 pins, through what a person sees and
 * clicks. Expected words are the old tests' and the board's (E3A-1…12, B2-*, B9-*), rulings 4 (level and node in the
 * address), 6 (kinds), 10 (page states), 11 (the real Goal name) and lead Q2/Q3 (the search reads on its own after a
 * pause; `?sem=` opens the layer and is never written back). Each test names what a break would look like.
 * The scene keeps its write state per file (stop/continue, deepen, commit), so the writing tests come last.
 */
import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';
import { scene } from '../scenes/ArchOverview.scene.mjs';

type Reply = (route: string, input: unknown) => unknown;
const G = '/architecture?goal=arch-goal';
const WG = 'src/core/work-graph';

function open(path = G, override?: Reply) {
  /* the scene picks its caption rows by the last goals/read it saw; a page without ?goal= sends none */
  scene.reply('goals/read', { goalId: new URLSearchParams(path.split('?')[1] ?? '').get('goal') });
  const host = sceneHost(override ? { now: scene.now, reply: (route, input, body) => override(route, input) ?? scene.reply(route, input, body) } : scene);
  const view = renderRoute(path, host.runtime());
  const count = (route: string) => host.calls.filter((c) => c.route === route).length;
  const sent = (route: string) => host.calls.filter((c) => c.route === route).map((c) => c.input as Record<string, unknown>);
  return { host, ...view, count, sent };
}
const headOf = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('.ov-head, .ov-top')]
  .find((b) => b.querySelector('.ov-name, .ov-top-name')?.textContent === name);
const head = async (name: string) => { await waitFor(() => expect(headOf(name)).toBeTruthy()); return headOf(name)!; };
const detail = () => screen.findByRole('region', { name: '节点详情' });
const caption = () => document.querySelector('.ov-cap-l') as HTMLElement;
const crumbs = () => [...document.querySelectorAll('.ov-crumbs .c')].map((c) => c.textContent);
const settle = () => new Promise((r) => setTimeout(r, 400));
const FIND = { status: 'ready', value: { counts: { total: 9 }, next: null, items: [
  { kind: 'module', label: 'WorkGraph', module: { ref: { projectId: 'coding-platform', moduleId: WG }, ancestor: [] } },
  { kind: 'file', label: 'task-machine.ts', path: WG + '/state/task-machine.ts', module: { ref: { projectId: 'coding-platform', moduleId: WG }, ancestor: [] } },
] } };

describe('reads and page states (E3A-1, E3A-2, E3A-6, rulings 10, 11)', () => {
  it('draws the adopted modules with the Goal named from goals/read and both links keeping ?goal (E3A-01, E3A-06, B2-16)', async () => {
    const { count, user } = open();
    await head('Host');
    /* broken: the bar keeps the board's hard-coded name, or the caption miscounts modules and support folders */
    expect(document.querySelector('.ov-goal')).toHaveTextContent('目标 1 · 状态机可靠性改造');
    expect(caption()).toHaveTextContent('coding-platform · 2,709 个文件 · 10 个模块 · 8 个支撑目录');
    for (const name of ['UI', 'Composition', 'Workflow', 'AgentRuntime', 'WorkGraph']) expect(headOf(name)).toBeTruthy();
    expect(screen.getByRole('link', { name: /回到对话/ })).toHaveAttribute('href', '/main?goal=arch-goal');
    for (const r of ['goals/read', 'architecture/read', 'architecture/observation-state', 'architecture/query', 'files/list', 'lines/list',
      'tasks/query', 'architecture/change-scope', 'role-lines/operations', 'knowledge/status', 'architecture/work-scope']) expect(count(r)).toBe(1);
    for (const r of ['architecture/find', 'architecture/semantic-links', 'notes/list']) expect(count(r)).toBe(0);
    await user.click(headOf('Host')!);
    expect(within(await detail()).getByRole('link', { name: '在工作台里看' })).toHaveAttribute('href', '/main?goal=arch-goal');
  });

  it('writes the Goal name it reads, not a fixed one (ruling 11)', async () => {
    open(G, (route) => (route === 'goals/read' ? { status: 'ready', value: { goal: { objective: '别的目标' }, ordinal: 4 } } : undefined));
    await head('Host');
    expect(document.querySelector('.ov-goal')).toHaveTextContent('目标 4 · 别的目标');
  });

  it('without ?goal draws the project level, reads no Goal, tasks or changes and says nothing of changes (E3A-05n, B2-11; W4: not 还没接通)', async () => {
    const { count } = open('/architecture');
    const top = await head('coding-platform');
    expect(top).toHaveTextContent(/2,709 个文件$/);
    expect(document.querySelector('.ov-canvas')!.textContent).not.toContain('还没接通');
    expect(document.querySelector('.ov-goal')).toHaveTextContent('');
    expect(screen.getByRole('link', { name: /回到对话/ })).toHaveAttribute('href', '/main');
    for (const r of ['goals/read', 'tasks/query', 'architecture/change-scope']) expect(count(r)).toBe(0);
    expect(document.querySelector('.ov-canvas .s-claimable')).toBeNull();
  });

  it('a change scope that cannot be read fails the first read with 重试, never 改动 0 (B2-14)', async () => {
    let down = true;
    const { count, user } = open(G, (route) => (route === 'architecture/change-scope' && down ? { status: 'rejected', code: 'unavailable', reason: 'down' } : undefined));
    const retry = await screen.findByRole('button', { name: '重试' });
    expect(document.body.textContent).not.toContain('改动 0');
    expect(headOf('Host')).toBeUndefined();
    down = false;
    await user.click(retry);
    await head('Host');
    expect(count('architecture/change-scope')).toBe(2);
  });

  it('no adopted architecture says so in the caption and the intro, without the grouping switch (E3A-05e)', async () => {
    open(G, (route) => (route === 'architecture/read' ? { status: 'not_found', reason: 'none' } : undefined));
    await waitFor(() => expect(document.querySelector('.ov-cap-main')).toHaveTextContent('还没有采用的架构图'));
    expect(document.querySelector('.ov-intro-t')).toHaveTextContent('还没有采用的架构图');
    expect(screen.queryByRole('group', { name: '分组方式' })).toBeNull();
    expect(document.querySelector('.ov-node')).toBeNull();
  });

  it('no observation adds the page’s words and still draws the declared modules (E3A-07e)', async () => {
    open(G, (route) => (route === 'architecture/observation-state' ? { status: 'not_found', reason: 'none' } : undefined));
    await head('Host');
    expect(document.querySelector('.ov-cap-main')?.textContent).toMatch(/ · 还没有观测结果$/);
    expect(document.querySelector('.ov-side .ov-intro')).toHaveTextContent('还没有观测结果');
  });

  it('a change notice rereads the change scope, not the catalog or the observed graph (B2-12, ruling 6)', async () => {
    const { host, count } = open();
    await head('Host');
    host.stream.emit({ name: 'change', id: 'c1', data: { projectId: 'coding-platform', kinds: ['executions'] } });
    await waitFor(() => expect(count('architecture/change-scope')).toBe(2));
    await settle();
    expect(count('architecture/query')).toBe(1);
    expect(count('architecture/read')).toBe(1);
  });
});

describe('levels, selection and details (E3A-1, E3A-2, E3A-3, E3A-5, ruling 4)', () => {
  it('selects and enters a level into the address; closing and going up send nothing (E3A-02, E3A-15)', async () => {
    const { router, user, count, sent } = open();
    await user.click(await head('WorkGraph'));
    const d = await detail();
    expect(within(d).getByText('正在再深一层。')).toBeInTheDocument();
    await waitFor(() => expect(count('notes/list')).toBe(1));
    expect(sent('notes/list')[0]).toMatchObject({ anchor: { kind: 'module', moduleId: WG } });
    expect(new URLSearchParams(router.state.location.search).get('node')).toBe(WG);
    await user.click(within(d).getByRole('button', { name: '进入这一层' }));
    expect(crumbs()).toEqual(['coding-platform', 'WorkGraph']);
    expect(new URLSearchParams(router.state.location.search).get('level')).toBe(WG);
    const before = count('notes/list') + count('architecture/read');
    await user.click(within(await detail()).getByRole('button', { name: '关闭详情' }));
    expect(screen.queryByRole('region', { name: '节点详情' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'coding-platform' }));
    expect(crumbs()).toEqual(['coding-platform']);
    await settle();
    /* broken: closing or going up rereads, or the address keeps the old level */
    expect(count('notes/list') + count('architecture/read')).toBe(before);
    expect(router.state.location.search).toBe('?goal=arch-goal');
  });

  it('an address with level and node opens that level and its selection (ruling 4)', async () => {
    open(G + '&level=' + WG + '&node=' + WG);
    await head('tasks');
    expect(crumbs()).toEqual(['coding-platform', 'WorkGraph']);
    expect((await detail()).querySelector('.d-title')).toHaveTextContent('WorkGraph');
  });

  it('a file of a group level is a leaf: its detail reads its note by anchor and says quietly that its references are not listed (E3A-10, E3A-11; A10)', async () => {
    const { user, sent } = open(G + '&level=' + WG);
    await user.click(await head('tasks'));
    await user.click(within(await detail()).getByRole('button', { name: '进入这一层' }));
    const file = await screen.findByRole('button', { name: 'completion-policy.ts' });
    await user.click(file);
    const d = await detail();
    await waitFor(() => expect(sent('notes/list').at(-1)).toMatchObject({ anchor: { kind: 'file', path: WG + '/tasks/completion-policy.ts' }, limit: 1 }));
    const rel = d.querySelector('.d-rel')!;
    expect(rel).toHaveTextContent('引用这里不列文件之间的引用');
    expect(rel).not.toHaveTextContent('还没接通');
    /* polish 121-178 package 3: the list's last row says, quietly, that every file is above (no 还没接通) */
    expect(document.querySelector('.tr.fold')).toHaveTextContent(/^这一组的文件都列在上面$/);
  });

  it('a reference count opens the edge detail with its count and a quiet 来源文件 line (B2-03a, B2-03b; W4: not 还没接通)', async () => {
    const { user } = open();
    await head('Host');
    await user.click(screen.getByRole('button', { name: 'UI → Host（类型引用），59 处引用' }));
    const d = await detail();
    expect(d.querySelector('.d-title')).toHaveTextContent('UI → Host（类型引用）');
    expect(d.querySelector('.d-state')).toHaveTextContent('59 处引用');
    expect(d.querySelector('.d-rel')).toHaveTextContent('来源文件这里不列引用出自哪些文件');
  });

  it('hovering a module shows its card from what is read, without a request (E3A-14)', async () => {
    const { host } = open();
    const node = await head('Host');
    const before = host.calls.length;
    fireEvent.mouseEnter(node);
    const card = await screen.findByRole('tooltip');
    expect(card).toHaveTextContent('Host');
    expect(card).toHaveTextContent('负责未分配');
    fireEvent.mouseLeave(node);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(host.calls.length).toBe(before);
  });

  it('WorkGraph switches to the folder view and back (E3A-07)', async () => {
    const { user } = open(G + '&level=' + WG);
    await head('tasks');
    await user.click(screen.getByRole('button', { name: '按文件夹观测' }));
    expect(screen.getByRole('button', { name: '按文件夹观测' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.ov-cap-main')).toHaveTextContent(/^WorkGraph 按文件夹观测 · \d+ 个目录/);
    await user.click(screen.getByRole('button', { name: '语义分组（声明）' }));
    expect(headOf('tasks')).toBeTruthy();
  });

  it('the legend and the theme switch locally and write nothing (E3A-16)', async () => {
    const { user, host } = open();
    await head('Host');
    const before = host.calls.length;
    await user.click(screen.getByRole('button', { name: '图例' }));
    expect(screen.getByRole('dialog', { name: '图例' })).toHaveTextContent('本目标未改动');
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    expect(document.querySelector('[data-page="architecture"]')).toHaveClass('t-light');
    expect(host.calls.length).toBe(before);
  });
});

describe('search and work scope (E3A-03, E3A-04, E3A-05, lead Q2)', () => {
  it('reads the search once typing pauses, lists the first page, Enter opens the first hit, Esc and clear empty it (E3A-03, E3A-04)', async () => {
    const { user, count, sent } = open(G, (route) => (route === 'architecture/find' ? FIND : undefined));
    await head('Host');
    const box = screen.getByRole('searchbox');
    await user.type(box, 'work');
    await waitFor(() => expect(screen.getByLabelText('查找结果')).toHaveTextContent('task-machine.ts'));
    /* broken: every keystroke reads (Q2), or the note loses the total */
    expect(count('architecture/find')).toBe(1);
    expect(sent('architecture/find')[0]).toEqual({ needle: 'work', page: { afterCursor: null, limit: 6 } });
    expect(document.querySelector('.ov-search .note')).toHaveTextContent('9 个，在 1 个模块');
    expect(screen.getByText('另有 3 个，图里保持高亮')).toBeInTheDocument();
    await user.type(box, '{Enter}');
    expect(crumbs()).toEqual(['coding-platform', 'WorkGraph']);
    expect(await detail()).toHaveTextContent('WorkGraph');
    await user.type(box, '{Escape}');
    expect(box).toHaveValue('');
    await user.type(box, 'wor');
    await user.click(screen.getByRole('button', { name: '清除查找' }));
    expect(box).toHaveValue('');
    await settle();
    expect(count('architecture/find')).toBe(1);
  });

  it('只看当前工作 reads the work scope once and turning it off withdraws it (E3A-05)', async () => {
    const { user, count } = open();
    await head('Host');
    await user.click(screen.getByRole('button', { name: '只看当前工作' }));
    await waitFor(() => expect(caption()).toHaveTextContent(/只看当前工作：正在处理 \d+ 个文件，在 \d+ 个模块，其余变淡/));
    expect(count('architecture/work-scope')).toBe(1);
    await user.click(screen.getByRole('button', { name: '只看当前工作' }));
    expect(caption()).not.toHaveTextContent('只看当前工作');
    await settle();
    expect(count('architecture/work-scope')).toBe(1);
  });

  it('the project level names no layer of one platform, says 正在处理 n 个 without the switch, and its legend lists what it draws (polish 121-178 package 3, M3)', async () => {
    const { user } = open();
    await head('Host');
    /* broken: the modules sit in boxes named 外层 / 核心模块 / 共享 after this platform's paths, or 正在处理 waits for 只看当前工作 */
    expect([...document.querySelectorAll('.ov-box-t')].map((b) => b.textContent).filter((t) => t !== '' && t !== '支撑')).toEqual([]);
    await waitFor(() => expect(document.querySelector('.ov-intro-n')).toHaveTextContent(/ · 正在处理 \d+ 个$/));
    expect(caption().textContent).not.toMatch(/分组：|连线：/);
    await user.click(screen.getByRole('button', { name: '图例' }));
    const legend = screen.getByRole('dialog', { name: '图例' });
    for (const word of ['Contracts', 'Kernel', 'Composition', '共享层']) expect(legend).not.toHaveTextContent(word);
    await user.click(within(legend).getByRole('button', { name: '怎么读' }));
    expect(legend).toHaveTextContent('分组是架构目录声明的模块和包含关系；连线是代码里观察到的引用。');
    /* not modal: the map takes a click while it stays open */
    await user.click(headOf('Host')!);
    expect((await detail()).querySelector('.d-title')).toHaveTextContent('Host');
    expect(screen.getByRole('dialog', { name: '图例' })).toBeInTheDocument();
    await user.click(within(legend).getByRole('button', { name: '关闭图例' }));
    expect(screen.queryByRole('dialog', { name: '图例' })).toBeNull();
    /* E6: the focus goes back to the switch that opened it */
    expect(screen.getByRole('button', { name: '图例' })).toHaveFocus();
  });
});

describe('semantic layer (E3A-12, B9)', () => {
  it('the switch is the only read: on reads both routes once, off reads nothing more, the address is untouched (B9-01, B9-02)', async () => {
    const { user, count, router } = open();
    await head('Host');
    expect(count('architecture/semantic-links') + count('architecture/semantic-flows')).toBe(0);
    await user.click(screen.getByRole('button', { name: '语义联系' }));
    const panel = await screen.findByLabelText('语义联系', { selector: '.ov-sem-panel' });
    await waitFor(() => expect(panel).toHaveTextContent('流程'));
    expect(count('architecture/semantic-links')).toBe(1);
    expect(count('architecture/semantic-flows')).toBe(1);
    /* the reading rule is the legend's 怎么读 now (polish 121-178 package 3), listed while the layer is on */
    await user.click(screen.getByRole('button', { name: '图例' }));
    const legend = screen.getByRole('dialog', { name: '图例' });
    await user.click(within(legend).getByRole('button', { name: '怎么读' }));
    expect(legend).toHaveTextContent('语义联系是 Agent 写下的理解，不当作代码依赖');
    await user.click(screen.getByRole('button', { name: '语义联系' }));
    expect(screen.queryByLabelText('语义联系', { selector: '.ov-sem-panel' })).toBeNull();
    await settle();
    expect(count('architecture/semantic-links')).toBe(1);
    expect(router.state.location.search).toBe('?goal=arch-goal');
  });

  it('?sem= opens the layer on that link; 重新核对 sends that one item and reads the layer again (B9-M1, B9-07)', async () => {
    const { user, sent, count } = open(G + '&sem=sem-2');
    const d = await screen.findByRole('region', { name: '联系详情' });
    expect(d.querySelector('.d-title')).toHaveTextContent('注入 · Host → WorkGraph');
    await user.click(within(d).getByRole('button', { name: '重新核对' }));
    await waitFor(() => expect(sent('architecture/semantic-links/check')).toEqual([{ items: [{ noteId: 'sem-2', version: 1 }] }]));
    await waitFor(() => expect(count('architecture/semantic-links')).toBe(2));
  });

  it('a new ?sem= while the page stays open opens the layer on that link (route/F2; catches ?sem= read only on arrival)', async () => {
    const { router } = open(G + '&sem=sem-2');
    await screen.findByRole('region', { name: '联系详情' });
    await act(() => router.navigate(G + '&sem=sem-1'));
    await waitFor(() => expect(screen.getByRole('region', { name: '联系详情' }).querySelector('.d-title')).toHaveTextContent('调用 · Host → WorkGraph'));
  });
});

describe('writes (E3A-8…E3A-11, P6I)', () => {
  it('continues the stopped initialization from the caption and stops it again (E3A-08)', async () => {
    const { user, sent } = open('/architecture');
    const row = () => [...document.querySelectorAll('.ov-wk')].find((p) => p.textContent?.includes('探索'))!;
    await waitFor(() => expect(row()).toHaveTextContent('继续探索'));
    await user.click(within(row() as HTMLElement).getByRole('button', { name: '继续探索' }));
    await waitFor(() => expect(row()).toHaveTextContent('停止探索'));
    expect(sent('workspaces/exploration/continue')[0]).toMatchObject({ input: { workspace: { projectId: 'coding-platform', workspaceId: 'coding-platform' } }, meta: { expected: [] } });
    await user.click(within(row() as HTMLElement).getByRole('button', { name: '停止探索' }));
    await waitFor(() => expect(row()).toHaveTextContent('继续探索'));
  });

  it('a refused continue keeps its sentence on the row that sent it and releases the button (E3A-11)', async () => {
    const { user } = open('/architecture', (route) => (route === 'workspaces/exploration/continue'
      ? { status: 'rejected', code: 'invalid', reason: 'this exploration is not stopped' } : undefined));
    const button = await screen.findByRole('button', { name: '继续探索' });
    await user.click(button);
    await waitFor(() => expect(button.closest('.ov-wk')).toHaveTextContent('探索没有停下，不用继续。'));
    expect(screen.getByRole('button', { name: '继续探索' })).toBeEnabled();
  });

  it('deepens the selected module and then says it is deepening (E3A-09)', async () => {
    const { user, sent } = open();
    await user.click(await head('Host'));
    await user.click(within(await detail()).getByRole('button', { name: '再深一层' }));
    await waitFor(async () => expect(within(await detail()).getByText('正在再深一层。')).toBeInTheDocument());
    expect(within(await detail()).queryByRole('button', { name: '再深一层' })).toBeNull();
    expect(sent('workspaces/exploration/deepen')[0]).toMatchObject({ input: { module: { projectId: 'coding-platform' } } });
  });

  it('a refused commit keeps its sentence in the box; a typed message is sent as typed (E3A-10c, E3A-11)', async () => {
    const { user, sent } = open(G, (route) => (route === 'knowledge/commit' ? { status: 'rejected', code: 'unavailable', reason: 'git said no' } : undefined));
    await user.click(await screen.findByRole('button', { name: '提交架构图和注记' }));
    const box = screen.getByRole('alertdialog', { name: '提交架构图和注记' });
    const text = within(box).getByLabelText('提交说明');
    await user.clear(text);
    await user.type(text, '我写的说明');
    await user.click(within(box).getByRole('button', { name: '提交' }));
    await waitFor(() => expect(box).toHaveTextContent('提交没成功：git said no'));
    expect(sent('knowledge/commit')).toEqual([{ message: '我写的说明' }]);
  });

  it('commits from the caption bar with the prefill sent as null; the box and the bar go (E3A-10, E3A-10b)', async () => {
    const { user, sent } = open();
    const bar = await screen.findByRole('button', { name: '提交架构图和注记' });
    expect(bar.closest('.ov-wk')).toHaveTextContent('架构图和注记有 3 处改动还没提交');
    await user.click(bar);
    await user.click(bar);
    const box = screen.getByRole('alertdialog', { name: '提交架构图和注记' });
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    expect(box).toHaveTextContent('只提交 .workbench/ 里的 2 个文件，提交到当前分支 main，不碰代码。');
    expect(within(box).getByLabelText('提交说明')).toHaveValue('更新架构图和注记（2 个文件）');
    await user.click(within(box).getByRole('button', { name: '提交' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(sent('knowledge/commit')).toEqual([{ message: null }]);
    await waitFor(() => expect(screen.queryByRole('button', { name: '提交架构图和注记' })).toBeNull());
  });
});
