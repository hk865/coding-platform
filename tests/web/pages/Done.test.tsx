/**
 * The Done page (Done spec §9) on the board-check scene (`tests/web/scenes/Done.scene.mjs`, the E3DN main world): the
 * real route table, Host gate and api layer on a scene Host. Expected words are the board's (Done.dc.html and its data
 * mode) and the old E3DN / GAPB-7c / GAPA2 tests'; what a click sends is read from the Host's recorded calls. Each test
 * keeps its own acceptance, so the scene's module-level one is never written. The Goal bar's controls and confirm card
 * are the shared component's (tested there); D20 and the 还没接通 pins (D02 ③, D09/D12's unconnected parts) went with
 * the old page (rulings 5, 9).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene } from '../scenes/Done.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type SceneHost } from '../helpers/scene-host.js';

const GOAL = '/done?goal=ag2b-goal';
type Reply = (route: string, input: Record<string, unknown>) => unknown;
type Around = (route: string, go: () => Promise<Response>) => Promise<Response>;
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const settle = () => new Promise((resolve) => setTimeout(resolve, 250));

/** A scene with its own acceptance: 知道了 commits once, then the delivery read carries it (scene.reply's own rule). */
function ownScene(reply?: Reply) {
  let accepted: unknown = null;
  return {
    now: scene.now,
    reply(route: string, input?: unknown, body?: unknown): unknown {
      const own = reply?.(route, (input ?? {}) as Record<string, unknown>);
      if (own !== undefined) return own;
      if (route === 'goals/accept-delivery') {
        if (accepted !== null) return { status: 'rejected', code: 'invalid', reason: 'the delivery was already accepted' };
        accepted = { acceptedAt: '2026-10-23T09:00:30.000Z', acceptedBy: 'person' };
        return { status: 'committed', value: { acceptance: accepted } };
      }
      const answer = scene.reply(route, input, body) as { status?: string; value?: { acceptance?: unknown } } | undefined;
      if (route !== 'goals/delivery' || answer?.status !== 'ready') return answer;
      const copy = clone(answer);
      copy.value!.acceptance = accepted;
      return copy;
    },
  };
}

async function open(path = GOAL, options: { reply?: Reply; around?: Around; ready?: boolean } = {}) {
  const host: SceneHost = sceneHost(ownScene(options.reply));
  if (options.around !== undefined) {
    const inner = host.fetch;
    const around = options.around;
    (host as { fetch: typeof fetch }).fetch = (input, init) =>
      around(new URL(String(input), 'http://x').pathname.replace(/^\/api\/real\/(core|settings)\//, ''), () => inner(input, init));
  }
  const view = renderRoute(path, host.runtime());
  if (options.ready !== false) await screen.findByText('1/2 通过 · 验收检查 2 轮', undefined, { timeout: 4000 });
  const sent = (route: string) => host.calls.filter((call) => call.route === route);
  return { host, sent, ...view };
}
const delivery = () => within(screen.getByRole('region', { name: '交付' }));
const noticeCard = () => within(screen.getByRole('region', { name: '请知悉' }));
const goalBar = () => within(screen.getByRole('group', { name: '目标状态' }));
const sysLines = () => [...document.querySelectorAll('.thread .sys-line')].map((el) => el.textContent ?? '');
const sendButton = () => screen.getByRole('button', { name: '发送' });
async function section(user: { click(el: Element): Promise<void> }, name: string) {
  await user.click(delivery().getByRole('button', { name: new RegExp('^' + name) }));
}

describe('Done page: shell', () => {
  /* catches: links without the Goal, a 自治档 menu or 轨迹 drawn, controls on a finished Goal, 完整架构图 losing the Goal */
  it('D01/D21/T4/N51 the inbox and 需要你决定 link to Main with the Goal; the head is read-only; a finished Goal has no pause, resume or requeue', async () => {
    const { user } = await open();
    const rail = screen.getByRole('navigation', { name: '项目、目标与工作线' });
    expect(within(rail).getByRole('link', { name: /需要你决定/ })).toHaveAttribute('href', '/main?goal=ag2b-goal');
    expect(within(rail).getByRole('link', { name: /请知悉/ })).toHaveAttribute('href', '/main?goal=ag2b-goal');
    expect(within(rail).getAllByRole('button', { name: /S6A goal/ })[0]).toHaveTextContent('S6A goal one');
    const head = document.querySelector('header.head') as HTMLElement;
    expect(within(head).getByText('秘书（主对话）')).toBeInTheDocument();
    expect(within(head).getByText('方案确认后自动')).toBeInTheDocument();
    expect(within(head).queryByRole('button', { name: /方案确认后自动/ })).toBeNull();
    expect(within(head).queryByRole('tab', { name: '轨迹' })).toBeNull();
    expect(goalBar().getByText('4/6 已满足')).toBeInTheDocument();
    expect(goalBar().queryByText(/等你验收/)).toBeNull();
    for (const name of ['暂停', '继续', '重新入队', '取消']) expect(goalBar().queryByRole('button', { name })).toBeNull();
    expect(goalBar().getByRole('link', { name: '查看交付' })).toHaveAttribute('href', '#delivery');
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    expect(await screen.findByRole('link', { name: /完整架构图/ })).toHaveAttribute('href', '/architecture?goal=ag2b-goal');
  });

  /* catches: the card on an unfinished Goal, the address not taking the chosen Goal, a rail switch that leaves the page */
  it('D13b/D02/D16② a Goal that is not finished: the sections and the box, no card; with no Goal in the address the first open one is chosen', async () => {
    const { user, router } = await open('/done', { ready: false });
    await waitFor(() => expect(router.state.location.search).toBe('?goal=s6a-goal-2'));
    expect(await screen.findByRole('textbox', { name: '发给秘书' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '请知悉' })).toBeNull();
    expect(goalBar().getByRole('button', { name: /暂停/ })).toBeInTheDocument();
    expect(goalBar().queryByRole('button', { name: /继续/ })).toBeNull();
    await section(user, '没有做的');
    expect(delivery().getByText('目标还没完成')).toBeInTheDocument();
    const rail = screen.getByRole('navigation', { name: '项目、目标与工作线' });
    await user.click(within(rail).getByRole('button', { name: /S6A goal one/ }));
    expect(router.state.location.search).toBe('?goal=ag2b-goal');
    expect(await screen.findByRole('region', { name: '请知悉' })).toBeInTheDocument();
  });
});

describe('Done page: the five sections', () => {
  /* catches: a summary or word not from the round, the executor id for 人, a second materials/open, a rewritten report body */
  it('D03/D04/D05/D06 requirements: the summary, the words, the round, the person, the command; a report is read once, read as its summary (R1) with the whole body folded', async () => {
    const { user, sent } = await open();
    await section(user, '验收要求与证据');
    expect(delivery().getByRole('button', { name: /pl-obligation-stage-1 static check/ })).toHaveTextContent('— · 没有检查');
    const goalReq = delivery().getByRole('button', { name: /pl-obligation-goal static check/ });
    /* polish.md (Done 验收证据): two checks say how many, each writes its own command and result below (was: the first command only) */
    expect(goalReq).toHaveTextContent('2 条检查 · 通过');
    await user.click(goalReq);
    const more = within(goalReq.nextElementSibling as HTMLElement);
    expect(more.getByText('pl-obligation-goal acceptance')).toBeInTheDocument();
    expect(more.getAllByText(/^第 2 轮/)).toHaveLength(3); // each check's own result, then the identical round line once
    expect(more.getByText('你')).toBeInTheDocument(); // the person is 你 (was 人)
    expect(sent('materials/open')).toHaveLength(0);
    const report = more.getByRole('button', { name: 'bfc52bc48f1c' });
    await user.click(report);
    await waitFor(() => expect(sent('materials/open')).toHaveLength(1));
    const body = scene.reply('materials/open', sent('materials/open')[0]!.input) as { value: { body: string } };
    expect(await more.findByText('通过，退出码 0，0 秒')).toBeInTheDocument();
    expect(within(more.getByText('通过，退出码 0，0 秒').closest('.so') as HTMLElement).getByText('node -e "process.exit(0)"', { selector: 'code' })).toBeInTheDocument();
    expect(more.getByText('报告原文').closest('details:not([open])')?.querySelector('pre')?.textContent)
      .toBe(JSON.stringify(JSON.parse(body.value.body), null, 2));
    await user.click(report);
    await settle();
    expect(sent('materials/open')).toHaveLength(1);
  });

  /** The goal requirement's details with its report opened, the report's body `text`; `witness` makes the checks with a
   * report the platform witness (no command, B06). */
  async function openReport(text: string, witness = false) {
    const { user } = await open(GOAL, { reply: (route, input) => {
      if (route === 'materials/open') return { status: 'ready', value: { ...(scene.reply(route, input) as { value: object }).value, body: text } };
      if (route !== 'verification/round' || !witness) return undefined;
      const round = clone(scene.reply(route, input)) as { value: { delivery: { requirements: { checks: { command: string | null; reportRef: unknown }[] }[] } } };
      for (const check of round.value.delivery.requirements.flatMap((row) => row.checks)) if (check.reportRef !== null) check.command = null;
      return round;
    } });
    await section(user, '验收要求与证据');
    const goalReq = delivery().getByRole('button', { name: /pl-obligation-goal static check/ });
    await user.click(goalReq);
    const more = within(goalReq.nextElementSibling as HTMLElement);
    const report = more.getByRole('button', { name: 'bfc52bc48f1c' });
    await user.click(report);
    return { more, report };
  }

  it('D06/W5 a witness report (its check runs no command) reads as its reportText in Markdown, the body folded; B16 the report’s name hovers its whole digest', async () => {
    const body = JSON.stringify({ roundRef: {}, subjectRunRef: {}, reportText: '读了 **3 个**文件' });
    const { more, report } = await openReport(body, true);
    expect(report).toHaveAttribute('title', 'sha256:bfc52bc48f1ca2942a14032e95d1b33126a6e0f6274ebcfa0e17d437ebbe5466');
    expect((await more.findByText('3 个')).tagName).toBe('STRONG');
    expect(more.getByText('报告原文').closest('details:not([open])')?.querySelector('pre')?.textContent).toBe(JSON.stringify(JSON.parse(body), null, 2));
  });

  it('D11 a report that is not JSON shows its words as they are', async () => {
    const { more } = await openReport('检查通过\n没有发现问题');
    expect(await more.findByText('检查通过 没有发现问题')).toHaveClass('prose');
  });

  /* catches: a file twice or outside its module, lost workspace numbers, a Task listed per Run, dead 在架构图里看 / task buttons */
  it('D07/D08/D08b files: each once under its module with the workspace numbers; a file names the Tasks that changed it, once each; they open the maps', async () => {
    const { user } = await open();
    await section(user, '改动的文件');
    expect(delivery().getByText('5 个文件')).toBeInTheDocument();
    for (const name of ['未归属模块', 's6a-core', 's6a-ui']) expect(delivery().getAllByRole('button', { name: new RegExp(name) })).toHaveLength(1);
    await user.click(delivery().getByRole('button', { name: /s6a-core/ }));
    const a = delivery().getByRole('button', { name: /src\/a\.ts/ });
    expect(a).toHaveTextContent('+3 −1');
    expect(delivery().getByRole('button', { name: /src\/b\.ts/ })).toHaveTextContent('没有改动');
    await user.click(a);
    const tasks = within(a.nextElementSibling as HTMLElement);
    expect(tasks.getAllByRole('button', { name: /PL stage 1 done-/ }).map((b) => b.textContent)).toEqual(['PL stage 1 done-a', 'PL stage 1 done-b']);
    await user.click(tasks.getByRole('button', { name: '在架构图里看' }));
    expect(screen.getByRole('tab', { name: '架构图' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: '任务图' }));
    await user.click(tasks.getByRole('button', { name: 'PL stage 1 done-b' }));
    expect(await screen.findByRole('region', { name: '节点详情' })).toHaveTextContent('PL stage 1 done-b');
  });

  /* catches: a lost shelved/future row, rework rows merged or doubled, usage not summed per role, 与任务书不同 drawn again */
  it('D09/D10/D11/D12/D15⑥ not done, rework and usage: the shelved and future work, one row per rework and succession, tokens summed per role', async () => {
    const { user } = await open();
    await section(user, '没有做的');
    expect(delivery().getByRole('button', { name: 'PL pl-stage-2 placeholder（已延后）' })).toBeInTheDocument();
    expect(delivery().getByRole('button', { name: 'PL goal-level placeholder pl-goal-placeholder' })).toBeInTheDocument();
    expect(delivery().getByText('方案确认后自动的目标，平台不替你提交；没有推送')).toBeInTheDocument();
    expect(delivery().queryByText('与任务书不同')).toBeNull();
    await section(user, '返工与接续');
    expect(delivery().getByText('返工 2 个任务，共 2 次 · 接续 1 次')).toBeInTheDocument();
    const rows = delivery().getAllByRole('button', { name: /^PL stage 1 done-/ }).filter((b) => b.classList.contains('dv-row'));
    expect(rows.map((b) => b.textContent)).toEqual(['PL stage 1 done-a第 2 次尝试通过', 'PL stage 1 done-a接续 1 次', 'PL stage 1 done-b第 2 次尝试通过']);
    expect(delivery().getByText('另有 1 次自动返工')).toBeInTheDocument();
    await user.click(rows[0]!);
    expect(delivery().getByText(/第 1 次 · 人工 · 平台中断/)).toBeInTheDocument();
    await section(user, '用量');
    const table = delivery().getByRole('table', { name: '各角色用量' });
    expect(within(table).getAllByRole('row').map((r) => r.textContent)).toEqual(['角色token', 'builder5,625（不完整）', '合计5,625']);
    expect(delivery().getByRole('button', { name: /^用量/ })).toHaveTextContent('5,625 token'); // polish.md: big numbers grouped (was 5625)
  });
});

describe('Done page: the delivery card', () => {
  /* catches: guessed revisions, a missing GoalPhase pin, the wrong workspace, 知道了 still live after the acceptance */
  it('D15① 知道了 writes one acceptance with the read pins; the card then says it is confirmed, not reviewed', async () => {
    const { user, sent } = await open();
    expect(noticeCard().getByText('交付：目标 1')).toBeInTheDocument();
    await user.click(noticeCard().getByRole('button', { name: '知道了' }));
    await waitFor(() => expect(sent('goals/accept-delivery')).toHaveLength(1));
    const read = (scene.reply('goals/delivery', { goalRef: { goalId: 'ag2b-goal' } }) as { value: { goal: { ref: unknown; revision: number; workspaceRef: { workspaceId: string } }; phaseRevision: number } }).value;
    const call = sent('goals/accept-delivery')[0]!;
    expect((call.body as { scope: { workspaceId: string } }).scope.workspaceId).toBe(read.goal.workspaceRef.workspaceId);
    expect((call.input as { meta: { expected: unknown } }).meta.expected).toEqual([
      { ref: read.goal.ref, revision: read.goal.revision },
      { ref: { aggregateType: 'GoalPhase', projectId: 'ag2b-collab-project', goalId: 'ag2b-goal' }, revision: read.phaseRevision },
    ]);
    await waitFor(() => expect(noticeCard().getByRole('button', { name: '知道了' })).toHaveAttribute('aria-disabled', 'true'));
    await user.click(noticeCard().getByRole('button', { name: '详情' }));
    const facts = within(document.querySelector('.decision .dc-facts') as HTMLElement);
    expect(facts.getByText('确认')).toBeInTheDocument();
    expect(facts.getByText(/你点了“知道了”，这不等于审查过$/)).toBeInTheDocument();
    expect(noticeCard().getByRole('button', { name: '我要审查' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  /* catches: a question without the Goal's name, a reused commandId, no link to the secretary's line */
  it('D15② 我要审查 asks the secretary once with the Goal named; the line links to the secretary', async () => {
    const { user, sent } = await open();
    await user.click(noticeCard().getByRole('button', { name: '我要审查' }));
    await waitFor(() => expect(sent('queries/ask')).toHaveLength(1));
    const input = sent('queries/ask')[0]!.input as { question: string; commandId: string };
    expect(input.question).toBe('请审查目标 1「S6A goal one」的交付：实现、改动和规格是否一致，行为有没有偏离。');
    expect(input.commandId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const link = await screen.findByRole('link', { name: '已请秘书审查，回答在秘书的工作线里' });
    expect(link.getAttribute('href')).toMatch(/^\/member\?goal=ag2b-goal&lineProject=ag2b-collab-project&lineSession=/);
    expect(link).toHaveAttribute('title', '打开秘书的工作线');
  });

  /* catches: another entry kind, a reply not asked for, the file quote dropped or sent with the intervention */
  it('D15③/G5c-3 有问题 sends the person’s intervention once, keeps the file quote in the draft and says so; 不说了 clears it', async () => {
    const { user, sent } = await open();
    await user.click(noticeCard().getByRole('button', { name: '有问题' }));
    expect(screen.getByText('有问题：目标 1 的交付')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '不说了' }));
    expect(screen.queryByText('有问题：目标 1 的交付')).toBeNull();
    await quoteTwoLines(user);
    await user.click(noticeCard().getByRole('button', { name: '有问题' }));
    await user.type(screen.getByRole('textbox', { name: '说说哪里有问题' }), '改动漏了 README');
    await user.click(sendButton());
    await waitFor(() => expect(sent('messages/send')).toHaveLength(1));
    expect((sent('messages/send')[0]!.input as { input: unknown }).input).toMatchObject({ entry: 'person_intervention', needsReply: true, text: '改动漏了 README',
      goalRef: { goalId: 'ag2b-goal' } });
    expect(await screen.findByText('有问题：改动漏了 README')).toBeInTheDocument();
    expect(sysLines()).toContain('已发给秘书。目标已经完成，会先请你确认一个接续的新目标。');
    expect(screen.getByRole('button', { name: '移除这条引用' }).closest('.composer-quote')).toHaveTextContent('src/a.ts第 1–2 行');
    expect(screen.getByText('引用没有随这次发出（这一种发送不带引用），还在草稿里。')).toBeInTheDocument();
  });

  /* catches: the messages live without a secretary, 知道了 greyed with them, a raw route reason in the failure line */
  it('D15④/D15⑧ without a secretary the two messages are grey and 知道了 still writes; its failure is a Chinese line without the route', async () => {
    const { user, sent } = await open(GOAL, { reply: (route, input) => {
      if (route === 'goals/accept-delivery') return { status: 'rejected', code: 'unavailable', reason: 'goals/accept-delivery is down' };
      if (route !== 'goals/delivery') return undefined;
      const answer = clone(scene.reply(route, input) as { value: { secretary: unknown } });
      answer.value.secretary = null;
      return answer;
    } });
    for (const name of ['我要审查', '有问题']) {
      expect(noticeCard().getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
      expect(noticeCard().getByRole('button', { name })).toHaveAttribute('title', '这个工作区还没有秘书，发不出去');
    }
    expect(noticeCard().getByText(/现在发不出去：这个工作区还没有秘书。/)).toBeInTheDocument();
    await user.click(noticeCard().getByRole('button', { name: '有问题' }));
    expect(screen.queryByText('有问题：目标 1 的交付')).toBeNull();
    await user.click(noticeCard().getByRole('button', { name: '知道了' }));
    await waitFor(() => expect(sysLines()).toContain('「知道了」没有成功：暂时写不了，可以重试。'));
    expect(sent('goals/accept-delivery')).toHaveLength(1);
    expect(sent('queries/ask')).toHaveLength(0);
  });

  /* catches: a second write while the first is on its way */
  it('D15⑦ a second click while 知道了 / 我要审查 / 有问题 is on its way writes nothing more', async () => {
    let release = () => undefined as void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const { user, sent } = await open(GOAL, { around: async (route, go) => {
      if (['goals/accept-delivery', 'queries/ask', 'messages/send'].includes(route)) await held;
      return go();
    } });
    for (const name of ['知道了', '我要审查']) {
      await user.click(noticeCard().getByRole('button', { name }));
      await user.click(noticeCard().getByRole('button', { name }));
    }
    await user.click(noticeCard().getByRole('button', { name: '有问题' }));
    await user.type(screen.getByRole('textbox', { name: '说说哪里有问题' }), '再看一下');
    await user.click(sendButton());
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await user.click(sendButton());
    release();
    await waitFor(() => expect(sent('messages/send')).toHaveLength(1));
    await settle();
    expect([sent('goals/accept-delivery').length, sent('queries/ask').length, sent('messages/send').length]).toEqual([1, 1, 1]);
  });

  /* catches: live actions on an unread delivery, 提交与推送 guessing, 稍后处理 lost across a Goal switch */
  it('D15⑨/D15⑩ a failed delivery read greys the card and keeps 提交与推送 honest; 稍后处理 survives switching Goals and back', async () => {
    const { user, router } = await open(GOAL, { reply: (route) => (route === 'goals/delivery' ? { status: 'rejected', code: 'unavailable', reason: 'x' } : undefined) });
    expect(noticeCard().getByRole('button', { name: '知道了' })).toHaveAttribute('aria-disabled', 'true');
    expect(noticeCard().getByText(/现在点不了：交付暂时读不到。/)).toBeInTheDocument();
    await section(user, '没有做的');
    expect(delivery().getByText('交付暂时读不到')).toBeInTheDocument();
    await user.click(noticeCard().getByRole('button', { name: '稍后处理' }));
    expect(screen.queryByRole('region', { name: '请知悉' })).toBeNull();
    const rail = screen.getByRole('navigation', { name: '项目、目标与工作线' });
    await user.click(within(rail).getByRole('button', { name: /S6A goal two/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?goal=s6a-goal-2'));
    await user.click(within(rail).getByRole('button', { name: /S6A goal one/ }));
    expect(await screen.findByRole('region', { name: '请知悉' })).toBeInTheDocument();
  });
});

/** 文件 → src → a.ts, lines 1–2 quoted into the draft (G5c-2). */
async function quoteTwoLines(user: { click(el: Element): Promise<void>; keyboard(keys: string): Promise<void> }) {
  await user.click(screen.getByRole('tab', { name: /^文件/ }));
  await user.click(await screen.findByRole('button', { name: /^src/ }));
  await user.click(await screen.findByRole('button', { name: /^a\.ts/ }));
  await user.click(await screen.findByRole('button', { name: /^选中第 1 行/ }));
  await user.keyboard('{Shift>}');
  await user.click(screen.getByRole('button', { name: /^选中第 2 行/ }));
  await user.keyboard('{/Shift}');
  await user.click(screen.getByRole('button', { name: '引用到草稿' }));
}

describe('Done page: asking, the right panel and reading again', () => {
  /* catches: the quote not sent as lines, a sent empty draft, one commandId reused, the answer read more than once */
  it('D14/D14b/D19/G5c-1/G5c-2 问秘书 sends the text and the quoted lines on the Goal, a new command each time; an empty draft sends nothing', async () => {
    const { user, sent } = await open();
    await quoteTwoLines(user);
    expect(sent('files/list')).toHaveLength(1);
    await user.click(noticeCard().getByRole('button', { name: '问秘书' }));
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await user.click(sendButton());
    expect(sent('requests/submit')).toHaveLength(0);
    for (const text of ['这两行为什么改', '再问一次']) {
      if (text === '再问一次') await user.click(noticeCard().getByRole('button', { name: '问秘书' }));
      await user.type(screen.getByRole('textbox', { name: '发给秘书' }), text);
      await user.click(sendButton());
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
    const [first, second] = sent('requests/submit').map((call) => call.input as { goalId: string; text: string; commandId: string; references: unknown[] });
    expect(first).toMatchObject({ goalId: 'ag2b-goal', text: '这两行为什么改', references: [{ path: 'src/a.ts', startLine: 1, endLine: 2 }] });
    expect(second!.references).toEqual([]);
    expect(first!.commandId).not.toBe(second!.commandId);
    expect(sent('requests/read')).toHaveLength(2);
  });

  /* catches: 在任务图里看 opening the wrong Task, 当前工作 / 全部 reading again */
  it('D15①(aux)/D15④(aux) a requirement’s 在任务图里看 opens its gate Task; 当前工作 / 全部 is a local switch', async () => {
    const { user, sent } = await open();
    await section(user, '验收要求与证据');
    await user.click(delivery().getByRole('button', { name: /pl-obligation-goal static check/ }));
    await user.click(delivery().getByRole('button', { name: '在任务图里看“pl-obligation-goal acceptance”' }));
    expect(await screen.findByRole('region', { name: '节点详情' })).toHaveTextContent('PL goal acceptance');
    await user.click(screen.getByRole('tab', { name: '架构图' }));
    await screen.findByRole('button', { name: '全部' });
    await settle();
    const before = sent('architecture/read').length + sent('architecture/change-scope').length;
    await user.click(screen.getByRole('button', { name: '全部' }));
    await user.click(screen.getByRole('button', { name: '当前工作' }));
    await settle();
    expect(sent('architecture/read').length + sent('architecture/change-scope').length).toBe(before);
  });

  /* catches: the hover card's 右键新标签打开 doing nothing on Done (lead 12-01 item 5; Plan and Main open a node page);
     and a “—” 负责 stub on the card or the detail (no owner is read; the switch, as on Main, Decide and Goals) */
  it('右键新标签打开 opens a task in its own tab: its detail as a page, without 固定; no 负责 on the card or the detail', async () => {
    const { user } = await open();
    await section(user, '验收要求与证据');
    await user.click(delivery().getByRole('button', { name: /pl-obligation-goal static check/ }));
    await user.click(delivery().getByRole('button', { name: '在任务图里看“pl-obligation-goal acceptance”' }));
    const row = await screen.findByText('PL goal acceptance', { selector: '.tr-name' });
    fireEvent.mouseEnter(row.closest('button')!);
    expect(within(await screen.findByRole('tooltip')).queryByText('负责')).toBeNull();
    fireEvent.contextMenu(row.closest('button')!);
    expect(await screen.findByRole('tab', { name: /PL goal acceptance/ })).toHaveAttribute('aria-selected', 'true');
    const page = await screen.findByRole('region', { name: '节点详情' });
    expect(page).toHaveClass('is-page');
    expect(within(page).queryByRole('button', { name: '固定' })).toBeNull();
    expect(within(page).queryByText('负责的 Agent')).toBeNull();
    /* A7: the path names the Goal 目标 n, as the hover card's 归属 does (catches its whole name) */
    expect(within(page.querySelector('.d-crumbs') as HTMLElement).getByRole('button', { name: '目标 1' })).toBeInTheDocument();
  });

  /* catches: a notice reading the delivery twice (or not at all) */
  it('D18 one change notice reads the delivery once more', async () => {
    const { host, sent } = await open();
    await settle();
    const before = sent('goals/delivery').length;
    host.stream.emit({ name: 'change', id: 'c0000000300', data: { projectId: 'ag2b-collab-project', kinds: ['goals'] } });
    await waitFor(() => expect(sent('goals/delivery').length).toBe(before + 1));
    await settle();
    expect(sent('goals/delivery')).toHaveLength(before + 1);
  });
});

describe('Done page: states', () => {
  /* catches: loading forever without a Goal, a retry or sample words on an empty state, no-round read as an error */
  it('D16①/D16③/D17 no Goal, no adopted plan, no round: one sentence each, no 重试, no sample words', async () => {
    const empty = { status: 'ready', value: { goals: [], sourceCursor: null } };
    const none = await open('/done', { ready: false, reply: (route) => (route === 'goals/list' ? empty : undefined) });
    expect(await screen.findByText('还没有目标')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/状态机可靠性改造|工作台界面改版/);
    none.unmount();
    const noPlan = await open(GOAL, { ready: false, reply: (route) => (route === 'tasks/query' ? { status: 'not_found', reason: 'no plan' } : undefined) });
    expect(await screen.findByText('这个目标还没有采用的计划。')).toBeInTheDocument();
    expect(delivery().getByRole('button', { name: /^验收要求与证据/ })).toHaveTextContent(/^验收要求与证据$/);
    noPlan.unmount();
    await open(GOAL, { ready: false, reply: (route) => (route === 'verification/round' ? { status: 'not_found', reason: 'no round' } : undefined) });
    expect(await screen.findByText('还没有验收轮次')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
  });

  /* catches: a first read failure without 重试, a report failure failing the page or worded as a write failure */
  it('D17b/D17c a lost first round read shows 重试 and reads again; a lost report says it could not be read, not written', async () => {
    let lost = 1;
    const { user } = await open(GOAL, { ready: false, around: async (route, go) => {
      if (route === 'materials/open' || (route === 'verification/round' && lost-- > 0)) throw new TypeError('network lost');
      return go();
    } });
    await user.click(await screen.findByRole('button', { name: '重试' }));
    expect(await screen.findByText('1/2 通过 · 验收检查 2 轮')).toBeInTheDocument();
    await section(user, '验收要求与证据');
    await user.click(delivery().getByRole('button', { name: /pl-obligation-goal static check/ }));
    await user.click(delivery().getByRole('button', { name: 'bfc52bc48f1c' }));
    expect(await delivery().findByText('读取失败。')).toBeInTheDocument();
    expect(delivery().queryByText(/写入失败|没有成功/)).toBeNull();
  });
});
