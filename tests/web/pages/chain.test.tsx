/**
 * The Chain page (Chain spec §9) on the board-check scenes (`tests/web/scenes/Chain.scene.mjs`, `Chain-archived`): the
 * real route table, Host gate and api layer on a scene Host. Expected words are the board's (Chain.dc.html and its
 * data-mode values on the same scene) and the old E3C tests'; what a click sends is read from the Host's recorded calls.
 * Lines: m1 (one Run, two check rounds), m2 (two attempts, continuation brief, failed so 重新入队), n1 (paused, 继续).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene as archivedScene } from '../scenes/Chain-archived.scene.mjs';
import { scene } from '../scenes/Chain.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';

const PROJECT = 'ag2b-collab-project';
const M1 = 'session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1';
const M2 = 'session-26a072d14b4fa4429dd50ba8335057f5163ab40c1e948c7cdac8be8eaeb73e43';
const N1 = 'session-a2068016ffdc14990d56fb5a97cabdf63fdd0fdcc89d69ba915253cc810ceab4';
const AR = 'session-468824180fddb595906b5599b4b7b23481e2c6892d702f9b33d55d30b066a2c0';
const at = (session: string) => `/chain?goal=s7c-goal&lineProject=${PROJECT}&lineSession=${session}`;

type Host = ReturnType<typeof sceneHost>;
const calls = (host: Host, route: string) => host.calls.filter((call) => call.route === route);
/** A graph write's recorded request: its input and meta (the pins it expects). */
const sent = (call: { input: unknown }) => call.input as { input: unknown; meta: { expected: Array<{ ref: { aggregateType?: string } }> } };
const patched = (base: Scene, patch: (route: string, input: unknown, answer: unknown) => unknown): Scene => ({
  ...(base.now === undefined ? {} : { now: base.now }), reply: (route, input, body) => patch(route, input, base.reply(route, input, body)),
});

async function open(path: string, from: Scene = scene, ready: string | RegExp = /第 1 次尝试 · /) {
  const host = sceneHost(from);
  const view = renderRoute(path, host.runtime());
  await screen.findByText(ready, {}, { timeout: 4000 });
  return { host, ...view };
}
const rail = () => screen.getByRole('navigation', { name: '项目、目标与工作线' });
const head = () => document.querySelector('header.head') as HTMLElement;
const bar = () => screen.getByRole('group', { name: '任务状态' });

describe('Chain page: rail, line and links', () => {
  it('E3C-02/03/08 opens the Goal’s first executor line; the Goal row and its count come from this Goal’s queue read', async () => {
    const { host, router } = await open('/chain?goal=s7c-goal');
    expect(within(head()).getByText('Independent work s7c-m2')).toBeInTheDocument();
    const goal = within(rail()).getByText('S7C member world').closest('.row')!;
    expect(goal.textContent).toContain('3');
    expect(goal).toHaveAttribute('href', '/main?goal=s7c-goal');
    expect(within(head()).getByText('目标 3 · S7C member world')).toBeInTheDocument();
    const own = calls(host, 'decisions/queue').filter((call) => (call.input as { goalRef?: { goalId: string } }).goalRef?.goalId === 's7c-goal');
    expect(own.map((call) => (call.input as { page: unknown }).page)).toEqual([{ limit: 1 }]);
    expect(router.state.location.search).toBe('?goal=s7c-goal');
  });

  it('A13 the head’s quiet words give way first, each with its whole text on hover', async () => {
    await open(at(M1));
    expect([...head().querySelectorAll('.head-sub')].map((sub) => sub.getAttribute('title')))
      .toEqual(['Independent work s7c-m1 等 1 项', '目标 3 · S7C member world · 所在的目标和阶段']);
  });

  it('E3C-04 / Q2 / ruling 4 a rail line replaces the chain and goes into the address; 回到 brings the own line back', async () => {
    const { host, user, router } = await open(at(M1));
    expect(screen.queryByRole('button', { name: /^回到/ })).toBeNull();
    await user.click(within(rail()).getByText('Independent work s7c-m2').closest('button')!);
    expect(await screen.findByText('第 2 次尝试 · 接续')).toBeInTheDocument();
    expect(calls(host, 'lines/page').some((call) => {
      const input = call.input as { key: unknown; section: string };
      return input.section === 'executions' && JSON.stringify(input.key) === JSON.stringify({ projectId: PROJECT, sessionId: M2 });
    })).toBe(true);
    expect(router.state.location.search).toBe(`?goal=s7c-goal&lineProject=${PROJECT}&lineSession=${M2}`);
    await user.click(screen.getByRole('button', { name: '回到 Independent work s7c-m1 等 1 项' }));
    await waitFor(() => expect(within(head()).getByText('Independent work s7c-m1')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /^回到/ })).toBeNull();
  });

  it('E3C-05/06 hovering a line opens its card (负责, 最近一步 a time) and reads nothing; secretary lines link to Main', async () => {
    const { host, user } = await open(at(M1));
    const before = host.calls.length;
    await user.hover(within(rail()).getByText('Independent work s7c-m2').closest('button')!);
    const card = document.querySelector('.hcard.lv-card') as HTMLElement;
    expect(within(card).getByText('负责')).toBeInTheDocument();
    expect(within(card).getByText('最近一步').nextElementSibling?.textContent).toMatch(/\d\d:\d\d/);
    expect(within(card).getByText('点一下把中间换成这条工作线的执行链')).toBeInTheDocument();
    expect(host.calls.length).toBe(before);
    expect(within(rail()).getByText('秘书 1').closest('a')).toHaveAttribute('href', '/main?goal=s7c-goal');
  });

  it('E3C-07 整页查看 links the executor line to Member with goal and the line', async () => {
    await open(at(M1));
    expect(screen.getByRole('link', { name: /整页查看/ })).toHaveAttribute('href', `/member?goal=s7c-goal&lineProject=${PROJECT}&lineSession=${M1}`);
  });
});

describe('Chain page: attempts, checks, steps and trace', () => {
  it('E3C-14/15 rounds read by subject Run then by roundRef; heads 未通过 1/2 and 通过 2/2; a round opens bad rows first', async () => {
    const { host, user } = await open(at(M1));
    const rounds = calls(host, 'verification/round').map((call) => Object.keys(call.input as object)[0]);
    expect(rounds[0]).toBe('subjectRunRef');
    expect(rounds.filter((key) => key === 'roundRef').length).toBe(2);
    const first = screen.getByRole('button', { name: /正式检查 · 第 1 轮/ });
    expect(first.querySelector('.w')?.textContent).toBe('未通过');
    expect(first.querySelector('.tail')?.textContent).toContain('1/2');
    const second = screen.getByRole('button', { name: /正式检查 · 第 2 轮/ });
    expect(second.querySelector('.w')?.textContent).toBe('通过');
    expect(second.querySelector('.tail')?.textContent).toContain('2/2');
    await user.click(first);
    expect(await screen.findByRole('button', { name: '其余 1 项通过' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '其余 1 项通过' }));
    expect(screen.getByRole('button', { name: '收起通过的 1 项' })).toBeInTheDocument();
  });

  it('B11 a check row is one line, the command cut with its whole on hover; opened, the command in Code and the reason', async () => {
    const why = patched(scene, (route, _input, answer) => (route !== 'verification/round' ? answer : JSON.parse(JSON.stringify(answer)
      .replaceAll('"command":"test -f chain-unit.pass","reason":null', '"command":"test -f chain-unit.pass","reason":"chain-unit.pass 不存在"'))));
    const { user } = await open(at(M1), why);
    const round = screen.getByRole('button', { name: /正式检查 · 第 1 轮/ });
    await user.click(round);
    const row = await within(round.closest('.grp') as HTMLElement).findByRole('button', { name: /^test -f chain-unit\.pass/ });
    expect([row.textContent?.includes('不存在'), row.querySelector('.step-verb')?.getAttribute('title')]).toEqual([false, 'test -f chain-unit.pass']);
    await user.click(row);
    const detail = row.parentElement!.querySelector('.step-detail')!;
    expect([detail.querySelector('code')?.textContent, detail.textContent?.includes('chain-unit.pass 不存在')]).toEqual(['test -f chain-unit.pass', true]);
  });

  it('P06-3/4 the second attempt draws 第 2 次尝试 · 接续 and its brief; the bar counts 自动返工', async () => {
    await open(at(M2));
    expect(screen.getByText('第 2 次尝试 · 接续')).toBeInTheDocument();
    expect(screen.getByText('接续说明：只用已保存的事实组装')).toBeInTheDocument();
    expect(screen.getByText('接续方式').nextElementSibling?.textContent).toBe('返工');
    expect(within(bar()).getByText('自动返工 0/3')).toBeInTheDocument();
    expect(screen.getAllByText(/^连过的主机：/)[0]?.textContent).toBe('连过的主机：pkg.example:80、inner.example:8080（被拦，127.0.0.1）');
  });

  it('8a ① a process group shows the Run’s steps; a step’s raw record selects its row in 轨迹 with the record on the right', async () => {
    const { user } = await open(at(M1));
    await user.click(screen.getByRole('button', { name: /用时 6 分/ }));
    await user.click(await screen.findByRole('button', { name: /读取\s*·\s*tsconfig\.json/ }));
    await user.click(screen.getByRole('button', { name: '在轨迹里看原始记录' }));
    expect(screen.getByRole('tab', { name: '轨迹' })).toHaveAttribute('aria-selected', 'true');
    const pressed = document.querySelector('button.lg-row[aria-pressed="true"]')!;
    expect(pressed.textContent).toContain('tsconfig.json');
    const panel = screen.getByRole('complementary', { name: '原始记录' });
    expect(within(panel).getByText('编号')).toBeInTheDocument();
  });

  it('E3C-16/17 / 8a ④ 轨迹 lists records by attempt; 工具调用 keeps the tool rows; there is no 检查 filter (ruling 9)', async () => {
    const { host, user } = await open(at(M1));
    const before = host.calls.length;
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    const rows = () => [...document.querySelectorAll('button.lg-row')];
    expect(rows().length).toBe(5);
    expect(rows()[1]?.textContent).toContain('agent_event');
    expect(screen.queryByRole('button', { name: '检查' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '工具调用' }));
    expect(rows().length).toBe(3);
    expect(screen.getByRole('button', { name: '工具调用' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('tab', { name: '对话' }));
    expect(host.calls.length).toBe(before);
  });

  it('E3C-20 完全展开 closes the menu and draws the steps without the group head', async () => {
    const { user } = await open(at(M1));
    await user.click(screen.getByRole('button', { name: /标准/ }));
    await user.click(screen.getByRole('menuitemradio', { name: /完全展开/ }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('button', { name: /用时 6 分/ })).toBeNull();
    expect(await screen.findByRole('button', { name: /编辑\s*·\s*src\/module\.ts/ })).toBeInTheDocument();
  });
});

describe('Chain page: the task bar', () => {
  it('E3C-10/12 a paused Run: 执行中, 自动返工 —; 取消 opens the card (Esc keeps), 取消这次执行 and 继续 each send once', async () => {
    const { host, user } = await open(at(N1));
    expect(within(bar()).getByText('执行中')).toBeInTheDocument();
    expect(within(bar()).getByText('自动返工 —')).toBeInTheDocument();
    const cancel = within(bar()).getByRole('button', { name: '取消' });
    await user.click(cancel);
    expect(screen.getByRole('button', { name: '不取消' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('button', { name: '不取消' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '取消这次执行' })).toBeNull();
    expect(cancel).toHaveFocus();
    expect(calls(host, 'controls/submit')).toHaveLength(0);
    await user.click(cancel);
    await user.click(screen.getByRole('button', { name: '取消这次执行' }));
    await waitFor(() => expect(calls(host, 'controls/submit')).toHaveLength(1));
    expect(sent(calls(host, 'controls/submit')[0]!).input).toMatchObject({ kind: 'cancel', reason: null });
    await user.click(within(bar()).getByRole('button', { name: '继续' }));
    await waitFor(() => expect(calls(host, 'controls/submit')).toHaveLength(2));
    expect(sent(calls(host, 'controls/submit')[1]!).input).toMatchObject({ kind: 'resume' });
  });

  it('E3C-11/13 / ⑦ a failed Task: 重新入队 sends once with the Goal and Run pins; 我来处理 holds once', async () => {
    const { host, user } = await open(at(M2));
    await user.click(within(bar()).getByRole('button', { name: '重新入队' }));
    await waitFor(() => expect(calls(host, 'tasks/requeue')).toHaveLength(1));
    const requeue = sent(calls(host, 'tasks/requeue')[0]!);
    expect(requeue.input).toMatchObject({ reason: '人工重新入队', taskRef: { taskId: 's7c-m2' } });
    expect(requeue.meta.expected.map((pin) => pin.ref.aggregateType)).toEqual(['Goal', 'Run']);
    await user.click(within(bar()).getByRole('button', { name: '我来处理' }));
    await waitFor(() => expect(calls(host, 'unknown-call-reviews/hold')).toHaveLength(1));
    expect(sent(calls(host, 'unknown-call-reviews/hold')[0]!).input).toMatchObject({ text: null });
  });

  it('8a ⑧ a refused write is one line beside the bar; the next click clears it', async () => {
    const refused = patched(scene, (route, _input, answer) => (route === 'controls/submit'
      ? { status: 'rejected', code: 'conflict', reason: 'run_already_ended' } : answer));
    const { user } = await open(at(N1), refused);
    await user.click(within(bar()).getByRole('button', { name: '继续' }));
    const alert = await within(bar()).findByRole('alert');
    expect(alert.textContent).not.toBe('');
    await user.click(within(bar()).getByRole('button', { name: '取消' }));
    expect(within(bar()).queryByRole('alert')).toBeNull();
  });
});

describe('Chain page: states and reads', () => {
  it('E3C-09 the three empty sentences', async () => {
    const noGoals = patched(scene, (route, _input, answer) => {
      const value = (answer as { value: Record<string, unknown> }).value;
      return route === 'goals/list' ? { ...(answer as object), value: { ...value, goals: [] } }
        : route === 'lines/list' ? { ...(answer as object), value: { ...value, rows: [] } } : answer;
    });
    await open('/chain', noGoals, '还没有目标');
    const noLines = patched(scene, (route, _input, answer) => (route === 'lines/list'
      ? { ...(answer as object), value: { ...(answer as { value: object }).value, rows: [] } } : answer));
    await open('/chain?goal=s7c-goal', noLines, '这个目标还没有工作线');
    const noRuns = patched(scene, (route, input, answer) => (route === 'lines/page' && (input as { section: string }).section === 'executions'
      ? { ...(answer as object), value: { ...(answer as { value: object }).value, items: [], nextCursor: null } } : answer));
    await open(at(M1), noRuns, '这条线还没有执行记录');
  });

  it('E3C-23 ① a Goal with no plan is not an error: no 重试, no bar, the rail drawn', async () => {
    const noPlan = patched(scene, (route, _input, answer) => (route === 'tasks/query'
      ? { status: 'rejected', code: 'not_found', reason: 'no plan' } : answer));
    await open(at(M1), noPlan);
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
    expect(screen.queryByRole('group', { name: '任务状态' })).toBeNull();
    expect(within(rail()).getByText('S7C member world')).toBeInTheDocument();
  });

  it('E3C-23 ② a failed first read says so with 重试, and 重试 recovers', async () => {
    let fail = true;
    const flaky = patched(scene, (route, _input, answer) => (route === 'lines/list' && fail
      ? { status: 'rejected', code: 'not_found', reason: 'scene: down' } : answer));
    const { user } = await open(at(M1), flaky, '重试');
    fail = false;
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText(/第 1 次尝试 · /)).toBeInTheDocument();
  });

  it('E3C-22 / 8a ⑥ one change re-reads each read once; ended Runs’ hosts and history are not re-read; unused routes never', async () => {
    const { host } = await open(at(M2));
    await waitFor(() => expect(host.stream.connections.length).toBeGreaterThan(0));
    const count = (route: string) => calls(host, route).length;
    const before = Object.fromEntries(['lines/read', 'lines/page', 'network/read', 'executions/history'].map((route) => [route, count(route)]));
    host.stream.emit({ name: 'change', id: 'c1', data: { projectId: PROJECT, kinds: ['sessions', 'other'] } });
    await waitFor(() => expect(count('lines/read')).toBe(before['lines/read']! + 1));
    await new Promise((done) => setTimeout(done, 300));
    expect(count('lines/read')).toBe(before['lines/read']! + 1);
    expect(count('network/read')).toBe(before['network/read']);
    expect(count('executions/history')).toBe(before['executions/history']);
    const never = /^(sessions\/history|messages\/|queries\/|decisions\/card|architecture\/|graph\/detail|controls\/read|lines\/archived)/;
    expect(host.calls.filter((call) => never.test(call.route))).toEqual([]);
  });

  it('E3C-25 / 8a ⑤ 已归档 reads the first archived page once and lists it; an archived line draws its banner', async () => {
    const { host, user } = await open(at(AR), archivedScene, /^已归档：这条线的任务已做完/);
    await user.click(within(rail()).getByRole('button', { name: /已归档/ }));
    await waitFor(() => expect(calls(host, 'lines/archived')).toHaveLength(1));
    expect(calls(host, 'lines/archived')[0]!.input).toMatchObject({ page: { limit: 100 } });
    expect(within(rail()).getAllByText('执行者').length).toBeGreaterThan(1);
    await user.click(within(rail()).getByRole('button', { name: /已归档/ }));
    expect(calls(host, 'lines/archived')).toHaveLength(1);
  });
});
