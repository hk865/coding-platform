/**
 * The Member page (Member spec §9) on the board-check scene (`tests/ui/scenes/Member.scene.mjs`): the real route table,
 * the Host gate and the api layer on a scene Host. Expected words are the old board's and the old E3M/GAPB tests';
 * what a click sends is read from the Host's recorded calls. The line view's own behaviour (controls, composer, Run
 * blocks) is tested with that shared component; here is what this page adds or wires. Not carried (rulings 5, 9):
 * 填入示例 and 据此直接干预 (E3M-3 R26/R29), the detail's 还没接通 rows (R33's words).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';

const P = 'ag2b-collab-project';
const SELECTED = 'session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1';
const SECRETARY = 'session-8eefe8bdeab476198467f9047bef0ccb6d56ac5f091ed9467ad25c5ef700f63b';
const ARCHIVED = 'session-a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const at = (session: string) => `/member?goal=s7c-goal&lineProject=${P}&lineSession=${session}`;
type Call = { route: string; input: unknown; body: unknown };
type Write = { input: Record<string, unknown>; meta: { expected: unknown[] } };
const calls = (host: { calls: Call[] }, route: string) => host.calls.filter((call) => call.route === route);

/** A fresh copy of the scene module (its writes change its rows), with the scene's env modes set while it loads. */
let copies = 0;
async function freshScene(env: Record<string, string> = {}): Promise<Scene> {
  Object.assign(process.env, env);
  copies += 1;
  const url = '../../ui/scenes/Member.scene.mjs?copy=' + String(copies);
  const { scene } = await import(/* @vite-ignore */ url) as { scene: Scene };
  for (const key of Object.keys(env)) delete process.env[key];
  return scene;
}

async function open(path = at(SELECTED), env: Record<string, string> = {}, ready: () => Promise<unknown> = () => screen.findByText('第 1 次尝试', {}, { timeout: 8000 })) {
  const scene = await freshScene(env);
  const host = sceneHost(scene);
  const view = renderRoute(path, host.runtime());
  await ready();
  return { host, ...view };
}
const REACTIVATE_WHY = () => screen.findByText('可以重新启用：它回到活跃的工作线里，原来的工作记录接着用。', {}, { timeout: 8000 });
/** What the page asked the Host since `from`, leaving out a live Run's own step polling. */
const readsSince = (host: { calls: Call[] }, from: number) => host.calls.slice(from).map((call) => call.route)
  .filter((route) => route !== 'executions/steps' && route !== 'executions/running-commands');
const rail = () => within(screen.getByRole('navigation', { name: '项目、目标与工作线' }));
const panel = () => within(screen.getByRole('complementary', { name: '工作记录与改动' }));

describe('Member page: rail and lines', () => {
  it('R01-R03/P13-2/P13-8 inbox links carry the Goal, Goal rows are static, a line row names role and module, its card says who created it', async () => {
    const { host, user } = await open();
    expect(rail().getByRole('link', { name: /请知悉/ })).toHaveAttribute('href', '/main?goal=s7c-goal');
    expect(rail().getByText('S7C member world').closest('.row')!.tagName).toBe('DIV');
    expect(rail().getByRole('link', { name: /秘书（主对话）/ })).toHaveAttribute('href', '/main?goal=s7c-goal');
    const own = rail().getByRole('button', { name: /执行者 · Independent work s7c-m1 · s6a-core/ });
    expect(own).toHaveAttribute('aria-current', 'page');
    await user.hover(own);
    expect(await screen.findByText('建它的')).toBeInTheDocument();
    expect(screen.getByRole('tooltip')).toHaveTextContent('秘书 1');
    expect(calls(host, 'role-lines/read')).toHaveLength(1);
  });

  it('R04/ruling 4: another rail line opens in the centre, in the address, with one read of that line', async () => {
    const { host, user, router } = await open();
    await user.click(rail().getByRole('button', { name: /^秘书 1/ }));
    await waitFor(() => expect(router.state.location.search).toContain('lineSession=' + SECRETARY));
    expect(await screen.findByRole('button', { name: '换手' })).toBeInTheDocument();
    expect(calls(host, 'lines/read').filter((call) => (call.input as { key: { sessionId: string } }).key.sessionId === SECRETARY)).toHaveLength(1);
  });

  it('R07/P08-1 an archived line in the address opens read-only: 直接干预 off, no 暂停/取消, 重新启用 and why', async () => {
    const { host } = await open(at(ARCHIVED), {}, REACTIVATE_WHY);
    expect(screen.getByRole('radio', { name: /直接干预/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: '暂停' })).toBeNull();
    expect(screen.queryByRole('button', { name: '取消' })).toBeNull();
    expect(screen.getByRole('button', { name: '重新启用' })).toBeInTheDocument();
    expect(calls(host, 'lines/read').filter((call) => (call.input as { key: { sessionId: string } }).key.sessionId === ARCHIVED)).toHaveLength(1);
  });
});

describe('Member page: the line', () => {
  it('P08-3/④ the continuation brief heads the record and is read once; ③ the task card names the claimed plan', async () => {
    const { host, user } = await open();
    expect(await screen.findByText('接续说明：只用已保存的事实组装')).toBeInTheDocument();
    expect(screen.getByText('中断后接着做')).toBeInTheDocument();
    expect(screen.getByText('另开一段工作记录，接续自这条线上一段工作记录，带入了它的记录')).toBeInTheDocument();
    await user.hover(screen.getByRole('link', { name: 'Independent work s7c-m1' }));
    expect(await screen.findByText('领取时用的计划')).toBeInTheDocument();
    expect(calls(host, 'executions/brief')).toHaveLength(1);
  });

  /* lead 12-01 item 6: the old head's 职责 and 负责范围 (Member:287-294, `DUTY`) after 状态 (catches them lost in the line view) */
  it('the line’s facts keep the old head’s 职责 and 负责范围 right after 状态', async () => {
    await open();
    const facts = [...document.querySelectorAll('.lv-facts > .lv-f')];
    expect(facts.slice(0, 3).map((f) => f.querySelector('.lv-k')?.textContent)).toEqual(['状态', '职责', '负责范围']);
    expect(facts[1]!.querySelector('.lv-v')?.textContent).toBe('写代码、跑检查');
    expect(facts[2]!.querySelector('.lv-v > .mono')).not.toBeNull();
  });

  it('S7 a waiting line’s 状态 card names whom it waits for and the deadline; sessions/facts is read once', async () => {
    const { host, user } = await open(at(SELECTED), { M8C: 'wait' });
    await user.hover(await screen.findByRole('button', { name: '等回复' }));
    expect(await screen.findByText('在等什么')).toBeInTheDocument();
    expect(screen.getByText(/^秘书 1 的回复，期限 /)).toBeInTheDocument();
    expect(calls(host, 'sessions/facts')).toHaveLength(1);
  });

  it('R22/R24 问一问 sends one queries/ask with a UUID; 直接干预 one messages/send that needs a reply', async () => {
    const { host, user } = await open();
    await user.type(screen.getByRole('textbox', { name: /问一问/ }), '为什么停了');
    await user.click(screen.getByRole('button', { name: '开只读副本来问' }));
    await waitFor(() => expect(calls(host, 'queries/ask')).toHaveLength(1));
    expect(calls(host, 'queries/ask')[0]!.input).toMatchObject({ sessionRef: { projectId: P, sessionId: SELECTED }, question: '为什么停了',
      commandId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) });
    await user.click(screen.getByRole('radio', { name: /直接干预/ }));
    await user.type(screen.getByRole('textbox', { name: /直接干预/ }), '先跑测试');
    await user.click(screen.getByRole('button', { name: '发出直接干预' }));
    await waitFor(() => expect(calls(host, 'messages/send')).toHaveLength(1));
    expect((calls(host, 'messages/send')[0]!.input as Write).input).toMatchObject({ text: '先跑测试', needsReply: true, entry: 'person_intervention' });
  });

  it('R35a-c 轨迹 reads only while open; an id shows its raw record and reads nothing', async () => {
    const { host, user } = await open();
    expect(calls(host, 'sessions/history')).toHaveLength(0);
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    await waitFor(() => expect(document.querySelector('.lg button.mono')).not.toBeNull());
    const before = host.calls.length;
    await user.click(document.querySelector<HTMLButtonElement>('.lg button.mono')!);
    expect(document.querySelector('.step-detail.raw')).not.toBeNull();
    expect(readsSince(host, before)).toEqual([]);
    expect(calls(host, 'sessions/history')).toHaveLength(1);
  });
});

describe('Member page: right panel', () => {
  it('R30/R32 records are grouped by Task; the group head links to its Goal on Main; R31a/b 改动 reads only when opened', async () => {
    const { host, user } = await open();
    expect(panel().getByRole('link', { name: /Independent work s7c-m1/ })).toHaveAttribute('href', '/main?goal=s7c-goal');
    expect(panel().getByRole('button', { name: /接续说明/ })).toBeInTheDocument();
    expect(calls(host, 'files/list')).toHaveLength(0);
    await user.click(panel().getByRole('tab', { name: '改动' }));
    expect(await panel().findByText(/未提交，只在本任务的工作区。/)).toBeInTheDocument();
    expect(calls(host, 'files/list')).toHaveLength(1);
  });

  it('R33/R34/⑤ a Run row’s detail reads its hosts once, has no 语义 or 还没接通, and closing it reads nothing', async () => {
    const { host, user } = await open();
    await user.click(panel().getByRole('button', { name: /^工作记录 · / }));
    const detail = within(await screen.findByRole('region', { name: '工作记录详情' }));
    expect(await detail.findByText(/pkg\.example:80/)).toBeInTheDocument();
    expect(detail.queryByText('语义')).toBeNull();
    expect(detail.queryByText('还没接通')).toBeNull();
    expect(calls(host, 'network/read')).toHaveLength(1);
    expect(calls(host, 'graph/hover')).toHaveLength(0);
    const before = host.calls.length;
    await user.click(detail.getByRole('button', { name: '关闭详情' }));
    expect(screen.queryByRole('region', { name: '工作记录详情' })).toBeNull();
    expect(readsSince(host, before)).toEqual([]);
  });

  it('R19/R27 在中间查看 shows that record under 回到这条工作线 and reads nothing; R28 a copy shows its side thread', async () => {
    const { host, user } = await open();
    await user.click(panel().getByRole('button', { name: /^工作记录 · / }));
    const before = host.calls.length;
    await user.click(await screen.findByRole('button', { name: '在中间查看' }));
    const back = screen.getAllByRole('button', { name: '回到这条工作线' });
    expect(back.length).toBe(2);
    await user.click(back[0]!);
    expect(screen.queryAllByRole('button', { name: '回到这条工作线' })).toHaveLength(0);
    expect(readsSince(host, before)).toEqual([]);
    await user.click(panel().getByRole('button', { name: /咨询 · 已回答/ }));
    const thread = within(await screen.findByRole('region', { name: '派生记录：临时分支 · 你问' }));
    expect(thread.getByText('E3M copy answer')).toBeInTheDocument();
    expect(thread.queryByRole('button', { name: '据此直接干预' })).toBeNull();
  });

  it('R36 a failed start-up report reads only that section wrong, with 重试', async () => {
    const scene = await freshScene();
    const host = sceneHost({ ...scene, reply: (route, input, body) => (route === 'host/reconcile-report'
      ? { status: 'rejected', code: 'unavailable', reason: 'x' } : scene.reply(route, input, body)) });
    renderRoute(at(SELECTED), host.runtime());
    await screen.findByText('第 1 次尝试', {}, { timeout: 8000 });
    expect(await panel().findByRole('button', { name: '重试' })).toBeInTheDocument();
    expect(panel().getByRole('button', { name: /^工作记录 · / })).toBeInTheDocument();
  });
});

describe('Member page: its own writes', () => {
  it('S6 认定结果: the button stays off until a reason is written, then one executions/resolve-unknown with it', async () => {
    const { host, user } = await open(at(SELECTED), { MEMBER_ARCHIVE: 'unknown' });
    await user.click(await screen.findByRole('button', { name: '认定结果' }));
    const card = within(screen.getByRole('alertdialog', { name: '核对未知结果' }));
    await user.click(card.getByRole('button', { name: '认定执行已中断' }));
    expect(calls(host, 'executions/resolve-unknown')).toHaveLength(0);
    await user.type(card.getByLabelText('你的判断（必填）'), '进程已不在');
    await user.click(card.getByRole('button', { name: '认定执行已中断' }));
    await waitFor(() => expect(calls(host, 'executions/resolve-unknown')).toHaveLength(1));
    const sent = calls(host, 'executions/resolve-unknown')[0]!.input as Write;
    expect(sent.input).toMatchObject({ reason: '进程已不在', runRef: { runId: '3671ba29-7403-40da-ab76-b6ad47735275' } });
    expect(sent.meta.expected).toHaveLength(1);
  });

  it('GAPB-1 重新启用 reads the session once and writes once with its revision; a double click sends one; 已重新启用', async () => {
    const { host, user } = await open(at(ARCHIVED), {}, REACTIVATE_WHY);
    const button = screen.getByRole('button', { name: '重新启用' });
    await user.dblClick(button);
    expect(await screen.findByText('已重新启用')).toBeInTheDocument();
    expect(calls(host, 'sessions/read')).toHaveLength(1);
    expect(calls(host, 'sessions/reactivate')).toHaveLength(1);
    expect((calls(host, 'sessions/reactivate')[0]!.input as Write).meta.expected).toEqual([{ ref: expect.objectContaining({ sessionId: ARCHIVED }), revision: 4 }]);
  });

  it('GAPB-1 B1-3 a full seat says so in the composer’s foot and the line stays archived', async () => {
    const { user } = await open(at(ARCHIVED), { MEMBER_ARCHIVE: 'capacity' }, REACTIVATE_WHY);
    await user.click(screen.getByRole('button', { name: '重新启用' }));
    expect(await screen.findByText('执行者工作线已到上限。先归档一条，或到设置里调高上限。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重新启用' })).toBeInTheDocument();
  });

  it('GAPB-2 归档 reads the session and its wait once, lists 放下 per responsibility, Esc closes and writes nothing', async () => {
    const { host, user } = await open();
    await user.click(screen.getByRole('button', { name: '归档' }));
    const card = within(await screen.findByRole('alertdialog', { name: '归档这条工作线？' }));
    expect(card.getAllByRole('radio', { name: '放下' }).length).toBe(3);
    expect(card.queryByText('交给…')).toBeNull();
    expect(calls(host, 'sessions/read')).toHaveLength(1);
    expect(calls(host, 'sessions/facts').length).toBeGreaterThanOrEqual(2);
    fireEvent.keyDown(card.getByRole('button', { name: '不归档' }), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog', { name: '归档这条工作线？' })).toBeNull();
    expect(calls(host, 'sessions/archive-line')).toHaveLength(0);
  });

  it('GAPB-2 a partial archive keeps its recovery card (Esc does not close it); 不归档了 releases the request', async () => {
    const { host, user } = await open(at(SELECTED), { MEMBER_ARCHIVE: 'partial' });
    await user.click(screen.getByRole('button', { name: '归档' }));
    await user.click(within(await screen.findByRole('alertdialog', { name: '归档这条工作线？' })).getByRole('button', { name: '归档' }));
    const card = within(await screen.findByRole('alertdialog', { name: '处置已完成，归档没成功。' }));
    expect((calls(host, 'sessions/archive-line')[0]!.input as Write).input).toMatchObject({ reason: '在工作线页面归档',
      tasks: expect.arrayContaining([expect.objectContaining({ disposition: { kind: 'drop' } })]) });
    fireEvent.keyDown(card.getByRole('button', { name: '不归档了' }), { key: 'Escape' });
    expect(screen.getByRole('alertdialog', { name: '处置已完成，归档没成功。' })).toBeInTheDocument();
    await user.click(card.getByRole('button', { name: '不归档了' }));
    expect(await screen.findByText('已取消归档')).toBeInTheDocument();
    expect(calls(host, 'sessions/archive-release')).toHaveLength(1);
  });

  it('GAPB-3 换手 on a secretary line writes once and names its successor; an executor line has no 换手', async () => {
    const { host, user } = await open(at(SECRETARY), {}, () => screen.findByRole('button', { name: '换手' }, { timeout: 8000 }));
    await user.click(screen.getByRole('button', { name: '换手' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '换手' }));
    expect(await screen.findByText(/^已换手给 秘书 \d/)).toBeInTheDocument();
    expect(calls(host, 'secretaries/handoff')).toHaveLength(1);
    await user.click(rail().getByRole('button', { name: /执行者 · Independent work s7c-m1/ }));
    await screen.findByText('第 1 次尝试');
    expect(screen.queryByRole('button', { name: '换手' })).toBeNull();
  });
});
