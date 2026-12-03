/**
 * The one line view (shared components §5; ruling 13: Main = Plan's copy) with its reads and writes, on the Member
 * board's scene line (a working executor line: one live Run, three messages, one copy). Expected words come from the
 * board template (Main:1029-1369), Main's data-mode overrides (Main:3858-3980), boot's line writes and their failure
 * tables (`error-text.ts`), and rulings 7 and 16.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import { LineViewContainer } from '../../../src/web/components/LineView/index.js';
import { adaptNav, type NavData } from '../../../src/web/view-model/nav.js';
import { scene as memberScene } from '../scenes/Member.scene.mjs';
import { sceneHost } from '../helpers/scene-host.js';

const P = 'ag2b-collab-project';
const SCOPE = { projectId: P, workspaceId: 'ag2b-collab-workspace' };
const LINE = { projectId: P, sessionId: 'session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1' };
const ARCHIVED = { projectId: P, sessionId: 'session-a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90' };
const RUN = { aggregateType: 'Run', projectId: P, goalId: 's7c-goal', runId: '3671ba29-7403-40da-ab76-b6ad47735275' };
const GOAL = { aggregateType: 'Goal', projectId: P, goalId: 's7c-goal' };

type Reply = (route: string, input: unknown) => unknown;
const value = (route: string, input: unknown = {}) => (memberScene.reply(route, input) as { value: { rows: unknown[] } }).value;
const controlOf = (kind: string) => (value('lines/read', { key: LINE }) as unknown as
  { row: { controls: Array<{ kind: string; pins: unknown }> } }).row.controls.find((control) => control.kind === kind);

/** The page's navigation read, as the page makes it from the same scene; `archivedBucket: false` puts the archived
 * row among the working ones. */
function navOf(archivedBucket = true): NavData {
  const lines = value('lines/list');
  const archived = value('lines/archived');
  return adaptNav({
    goals: value('goals/list'), tasks: value('tasks/query', { goalRef: GOAL }),
    lines: archivedBucket ? lines : { ...lines, rows: [...lines.rows, ...archived.rows] },
    ...(archivedBucket ? { archived } : {}),
  }, 's7c-goal', SCOPE);
}

function openLine(key = LINE, options: { reply?: Reply; archivedBucket?: boolean } = {}) {
  const host = sceneHost({ reply: (route, input, body) => options.reply?.(route, input) ?? memberScene.reply(route, input, body) });
  const runtime = host.runtime();
  onTestFinished(() => { runtime.hub.stop(); runtime.queryClient.clear(); });
  const onOpenPath = vi.fn();
  render(
    <ApiProvider runtime={runtime}>
      <MemoryRouter>
        <LineViewContainer scope={SCOPE} nav={navOf(options.archivedBucket)} lineKey={key} back={{ kind: 'button', onBack: vi.fn() }}
          density="标准" onOpenPath={onOpenPath} onTogglePanel={vi.fn()} />
      </MemoryRouter>
    </ApiProvider>,
  );
  return { host, onOpenPath, user: userEvent.setup() };
}

const writes = (host: ReturnType<typeof sceneHost>, route: string) => host.calls.filter((c) => c.route === route).map((c) => c.input);
const controls = () => screen.getByRole('group', { name: '控制这条工作线' });

describe('LineView: what the open line reads and draws', () => {
  it('SPEC-6 then SPEC-4: before its read lands the head is the rail row with no control and no send; then the read\'s controls, its Run open with its steps', async () => {
    const { host, onOpenPath, user } = openLine();
    expect(document.querySelector('.head-title')).toHaveAttribute('title', 'Independent work s7c-m1');
    expect(within(controls()).queryAllByRole('button')).toEqual([]);
    expect(screen.getByText('尝试').nextSibling).toHaveTextContent('—');
    expect(screen.getByRole('button', { name: '开只读副本来问' })).toHaveAttribute('aria-disabled', 'true');

    expect(await within(controls()).findByRole('button', { name: '暂停' })).toBeInTheDocument();
    expect(within(controls()).getByRole('button', { name: '取消' })).toBeInTheDocument();
    expect(document.querySelector('.lv-task')).toHaveAttribute('title', 'Independent work s7c-m1'); // review rl-3: no trailing “ · ”
    const run = screen.getByRole('button', { name: /^正在执行：/, expanded: true });
    expect(run).toHaveTextContent('正在执行：用时 5 分，已读取 1 个文件、编辑 1 个文件、运行命令 2 次');
    expect(await screen.findByText(/^正在跑，已 12 分钟/)).toHaveClass('step-meta');
    await user.click(screen.getByRole('button', { name: 'src/module.ts' }));
    expect(onOpenPath).toHaveBeenCalledWith('src/module.ts');
    expect(screen.getByRole('link', { name: '整页查看' }).getAttribute('href'))
      .toBe('/chain?goal=s7c-goal&lineProject=' + P + '&lineSession=' + LINE.sessionId);
    /* Ruling 7: each message body is read once and never again — a write's reread of the project leaves them. */
    const bodies = host.calls.filter((c) => c.route === 'messages/body').length;
    expect(bodies).toBeGreaterThan(0);
    await user.click(within(controls()).getByRole('button', { name: '暂停' }));
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'lines/page').length).toBe(6));
    expect(host.calls.filter((c) => c.route === 'messages/body')).toHaveLength(bodies);
  });

  it('a day row names its own date\'s weekday in any year (catches the board\'s 2026 calendar: 2027-10-23 is 周六, not 周五)', async () => {
    const in2027: Reply = (route, input) => {
      const reply = memberScene.reply(route, input);
      return reply === undefined ? undefined : JSON.parse(JSON.stringify(reply).replaceAll('"2026-', '"2027-'));
    };
    openLine(LINE, { reply: in2027 });
    expect(await screen.findByText('10-23 周六')).toHaveClass('lv-day');
  });

  it('a platform message whose body reads as gone (not_found) is still a row: 对话回合, as before its words were drawn', async () => {
    openLine(LINE, { reply: (route, input) => {
      if (route === 'messages/body') return { status: 'not_found', reason: 'gone' };
      if (route !== 'messages/view') return undefined;
      const view = structuredClone(memberScene.reply(route, input)) as { value: { message: { sender: unknown } } };
      view.value.message.sender = { kind: 'host', actor: { kind: 'system', id: 'platform' } };
      return view;
    } });
    expect(await screen.findAllByText('对话回合')).toHaveLength(3);
  });

  it.each([
    [true, /^已归档：任务“.+”在 .+ 已满足，超过一天。只能问一问（只读）：副本从它保存的工作记录回答，不会重新打开它。$/],
    [false, /^只读：这条线已结束$/],
  ])('ruling 16: an ended line in the archived bucket (%s) says %s; it can only be asked (A37)', async (archivedBucket, banner) => {
    openLine(ARCHIVED, { archivedBucket });
    expect(await screen.findByText(banner)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '直接干预' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('从它保存的工作记录复制一份来回答，不会重新打开它')).toHaveClass('to');
  });
});

describe('LineView: the controls', () => {
  it('暂停 submits the read\'s own pause control with its pins (boot controlLine)', async () => {
    const { host, user } = openLine();
    await user.click(await within(controls()).findByRole('button', { name: '暂停' }));
    await waitFor(() => expect(writes(host, 'controls/submit')).toHaveLength(1));
    expect(writes(host, 'controls/submit')[0]).toEqual({ input: { runRef: RUN, kind: 'pause', reason: null },
      meta: { requestId: expect.any(String), expected: controlOf('pause')?.pins } });
  });

  it('SPEC-9: a refused control says why in the composer\'s foot, the next write clears it (controlWriteTextOf)', async () => {
    let refuse = true;
    const { user } = openLine(LINE, { reply: (route) => (route === 'controls/submit' && refuse
      ? { status: 'rejected', code: 'busy', reason: 'Run already ended' } : undefined) });
    await user.click(await within(controls()).findByRole('button', { name: '暂停' }));
    expect(await screen.findByText('这次执行已经结束，不能再暂停或取消。')).toHaveClass('to');
    refuse = false;
    await user.click(within(controls()).getByRole('button', { name: '暂停' }));
    await waitFor(() => expect(screen.queryByText('这次执行已经结束，不能再暂停或取消。')).toBeNull());
  });

  it('取消 asks first: the card takes the composer\'s place and the focus; Esc keeps the Run and gives the focus back; 取消执行 cancels', async () => {
    const { host, user } = openLine();
    const cancel = await within(controls()).findByRole('button', { name: '取消' });
    await user.click(cancel);
    const card = screen.getByRole('alertdialog', { name: '确认取消这次执行' });
    expect(within(card).getByText('取消这次执行？')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: '不取消' })).toHaveFocus();
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(cancel).toHaveFocus();
    expect(writes(host, 'controls/submit')).toEqual([]);

    /* A8: the running command's 停止 is the same card. */
    await user.click(screen.getByRole('button', { name: '停止' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '取消执行' }));
    await waitFor(() => expect(writes(host, 'controls/submit')).toHaveLength(1));
    expect(writes(host, 'controls/submit')[0]).toMatchObject({ input: { runRef: RUN, kind: 'cancel', reason: null } });
  });
});

describe('LineView: 问一问（只读） and 直接干预', () => {
  it('问一问 opens a read-only copy (queries/ask) and clears the draft once it is queued', async () => {
    const { host, user } = openLine(LINE, { reply: (route) => (route === 'queries/ask' ? { status: 'queued', value: {} } : undefined) });
    await within(controls()).findByRole('button', { name: '暂停' });
    await user.type(screen.getByRole('textbox', { name: '问一问 Independent work s7c-m1（只读副本回答）' }), '现在做到哪了');
    await user.click(screen.getByRole('button', { name: '开只读副本来问' }));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue(''));
    expect(writes(host, 'queries/ask')).toEqual([{ sessionRef: LINE, question: '现在做到哪了', commandId: expect.any(String) }]);
  });

  it('Ctrl+Enter in the line’s box sends it as its button does (polish 121-178 第 5 包)', async () => {
    const { host, user } = openLine(LINE, { reply: (route) => (route === 'queries/ask' ? { status: 'queued', value: {} } : undefined) });
    await within(controls()).findByRole('button', { name: '暂停' });
    await user.type(screen.getByRole('textbox', { name: '问一问 Independent work s7c-m1（只读副本回答）' }), '还剩几步');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(writes(host, 'queries/ask')).toEqual([{ sessionRef: LINE, question: '还剩几步', commandId: expect.any(String) }]));
  });

  it('直接干预 sends a person_intervention toward the line\'s Goal; a failed send keeps the words and says why', async () => {
    const { host, user } = openLine(LINE, { reply: (route) => (route === 'messages/send'
      ? { status: 'rejected', code: 'unavailable', reason: 'host busy' } : undefined) });
    await within(controls()).findByRole('button', { name: '暂停' });
    await user.click(screen.getByRole('radio', { name: '直接干预' }));
    expect(screen.getByRole('radio', { name: '直接干预' })).toHaveAttribute('aria-checked', 'true');
    await user.type(screen.getByRole('textbox', { name: '直接干预 Independent work s7c-m1' }), '先跑测试');
    await user.click(screen.getByRole('button', { name: '发出直接干预' }));
    expect(await screen.findByText('暂时写不了，可以重试。')).toHaveClass('to');
    expect(screen.getByRole('textbox')).toHaveValue('先跑测试');
    expect(writes(host, 'messages/send')).toEqual([{ meta: { requestId: expect.any(String), expected: [] },
      input: { recipient: LINE, text: '先跑测试', needsReply: true, entry: 'person_intervention', goalRef: GOAL } }]);
  });

  it('the controls\' and the two ways\' hover cards say what each really does (lvTipCard)', async () => {
    const { user } = openLine();
    await user.hover(await within(controls()).findByRole('button', { name: '暂停' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('暂停到下一个安全点停下何时当前这一步结束后生效；在那之前它还在做');
    await user.unhover(within(controls()).getByRole('button', { name: '暂停' }));
    await user.hover(screen.getByRole('radio', { name: '问一问（只读）' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('正在用这种方式');
  });
});
