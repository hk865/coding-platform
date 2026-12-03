/**
 * The text fixes that mislead most (polish.md 第 2 包, decision 121-178), on the board scenes: R1 a planning answer in
 * JSON reads as its summary; R2 an agent's Markdown is drawn; R7 the platform's routing round is one quiet system
 * line, not the person's bubble nor the secretary's words, and so is a follow-up's absorbed close (W4); a line message
 * is drawn by who wrote it (W6 by sender); the chain, its trace and the Goals conflict record write local time like
 * every other page (the browser here is Asia/Shanghai, so 09:00:01Z is 17:00:01).
 */
process.env.TZ = 'Asia/Shanghai';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { scene as mainScene } from '../scenes/Main.scene.mjs';
import { scene as planScene } from '../scenes/Plan.scene.mjs';
import { scene as chainScene } from '../scenes/Chain.scene.mjs';
import { scene as goalsScene } from '../scenes/Goals.scene.mjs';
import { scene as memberScene } from '../scenes/Member.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';
import { cardButton, openDecide } from './decide-scene.js';

type Round = Record<string, unknown> & { input: string; answer: string | null; ref: object };
const PLAN = JSON.stringify({ schemaVersion: 2, kind: 'plan', summary: '只改 **README**', plan: { tasks: [{ title: '追加一行' }] } });
const ROUTED = '平台内部路由：这条请求转交或归入目标';
const ABSORBED = '这条追问并进了正在进行的一轮，一起回答';

/** main/read with request 2 answered in JSON, request 1 in Markdown and followed by the routing round the platform writes
 * and a follow-up the platform absorbed into the round it was running. */
function thread(page: unknown): unknown {
  const out = structuredClone(page) as { value: { requests: { rounds: Round[] }[] } };
  for (const { rounds } of out.value.requests) {
    const first = rounds[0]!;
    if (first.input === '第 2 轮检查为什么没过？') first.answer = PLAN;
    if (first.input !== '先说说这个项目要做什么') continue;
    first.answer = '## 实测\n- 仓库只有 `README.md`';
    rounds.push({ ...first, ref: { ...first.ref, queryJobId: 'routing-1' }, kind: 'routing', runRef: null, answer: null,
      closeCode: 'not_entered', closeMessage: 'routing_round_created_closed' });
    /* the absorbed follow-up keeps the round's Run (request-rounds absorbRound closes it with the round) */
    rounds.push({ ...first, ref: { ...first.ref, queryJobId: 'absorbed-1' }, kind: 'followup', input: '顺便把测试也跑一遍',
      answer: null, status: 'ended', absorbedInto: first.ref, closeCode: 'not_entered', closeMessage: 'absorbed_into_execution_round' });
  }
  return out;
}
const open = (path: string, scene: Scene, edit: (route: string, answer: unknown) => unknown = (_, answer) => answer) =>
  renderRoute(path, sceneHost({ ...(scene.now === undefined ? {} : { now: scene.now }),
    reply: (route, input, body) => edit(route, scene.reply(route, input, body)) }).runtime());
const withThread = (route: string, answer: unknown) => (route === 'main/read' ? thread(answer) : answer);

describe('R1, R2, R7: the conversation', () => {
  it.each([['/main?goal=scene-goal', mainScene], ['/plan?goal=scene-goal', planScene]] as const)('%s: JSON answer, Markdown, routing round', async (path, scene) => {
    open(path, scene, withThread);
    expect(await screen.findByText('README', { selector: 'strong' }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText(/"schemaVersion": 2/).closest('details:not([open])')).not.toBeNull();
    expect(screen.getByText('完整结构化输出')).toBeInTheDocument();
    expect(screen.getByText('实测')).toHaveClass('md-h');
    expect(screen.getByText('README.md').tagName).toBe('CODE');
    expect(screen.getAllByText('先说说这个项目要做什么')).toHaveLength(1);
    expect(screen.getByText(ROUTED)).toBeInTheDocument();
    expect(screen.queryByText('routing_round_created_closed')).toBeNull();
    expect(screen.getByText('顺便把测试也跑一遍', { selector: '.bubble' })).toBeInTheDocument(); // the person's own follow-up stays
    expect(screen.getByText(ABSORBED)).toBeInTheDocument();
    expect(screen.getByText('顺便把测试也跑一遍', { selector: '.bubble' }).closest('.msg-user')!.nextElementSibling).toHaveTextContent(ABSORBED); // no Run block
    expect(screen.queryByText('absorbed_into_execution_round')).toBeNull();
  });

  it('plan: an idea’s 方案说明 is Markdown, as on Main (D4/E1)', async () => {
    open('/plan?goal=scene-goal', planScene, (route, answer) => (route !== 'main/read' ? answer
      : JSON.parse(JSON.stringify(answer).replaceAll('下一轮只跑类型检查', '下一轮只跑**类型检查**'))));
    expect((await screen.findByText('类型检查', {}, { timeout: 4000 })).tagName).toBe('STRONG');
  });

  it('plan: the goal card’s draft Goal is Markdown, the whole of what is confirmed; a version line draws its inline code (polish 第 5 包)', async () => {
    open('/plan?goal=scene-goal', planScene, (_route, answer) => (answer === undefined ? answer : JSON.parse(JSON.stringify(answer)
      .replaceAll('把检查链做稳', '把检查链做稳\\n- 先跑 `npm test`').replaceAll('先跑通检查链', '先跑通 `cli-entry` 检查链'))));
    const card = within(await screen.findByRole('region', { name: '目标卡' }, { timeout: 4000 }));
    expect(card.getByRole('listitem')).toHaveTextContent('先跑 npm test');
    expect(card.getByText('npm test').tagName).toBe('CODE');
    expect(within(screen.getByText(/^第 1 版 · 先跑通/)).getByText('cli-entry').tagName).toBe('CODE');
  });

  it('decide: the secretary’s answer under a card’s 问秘书 is Markdown (B5)', async () => {
    const { user } = await openDecide('/decide', {
      'requests/submit': () => ({ status: 'queued', requestRoot: { queryJobId: 'r1' }, round: { queryJobId: 'q1' } }),
      'requests/read': () => ({ status: 'ready', value: { requestRoot: { queryJobId: 'r1' }, rounds: [{ ref: { queryJobId: 'q1' }, answer: '能，**两个**目标不碰同一个文件' }] } }),
    });
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(cardButton('问秘书'));
    await user.type(screen.getByLabelText('问秘书'), '能并行吗？');
    await user.click(screen.getByRole('button', { name: '发送' }));
    expect(within(await screen.findByRole('group', { name: '关于这一条的问答' })).getByText('两个').tagName).toBe('STRONG');
  });
});

describe('B6/B7/C4/E2: a line message is drawn by who wrote it', () => {
  const SEC = 'session-8eefe8bdeab476198467f9047bef0ccb6d56ac5f091ed9467ad25c5ef700f63b';
  const PERSON = '把 /home/u/w/src/rules.js 第 9 行改成 254，读/写/执行 都要查';
  const AGENT = '答复你的三点：\n1）**第一点**\n2）第二点';
  const PLATFORM = '断开通知 · Session ' + SEC + ' · 2026-11-28T11:41:17.345Z · 没人接';
  const SHOWN = '断开通知 · Session 秘书 1 · 11-28 19:41 · 没人接';
  /** The Member scene's three messages to the line (all yours there), by their ids' first hex: yours, a secretary
   * Run's, the platform's. */
  const SAID: Record<string, [unknown, string]> = {
    '06d6': [{ kind: 'host', actor: { kind: 'human', id: 's6a-operator' } }, PERSON],
    '9c55': [{ kind: 'work_run', sessionRef: { projectId: 'ag2b-collab-project', sessionId: SEC } }, AGENT],
    '53e5': [{ kind: 'host', actor: { kind: 'system', id: 'platform' } }, PLATFORM],
  };
  const voices = (route: string, answer: unknown) => {
    const value = (answer as { value?: Record<string, any> }).value;
    const [sender, text] = SAID[String(value?.message?.ref.messageId ?? value?.messageRef?.messageId).slice(16, 20)] ?? [];
    if (route === 'messages/view' && sender) {
      return { status: 'ready', value: { ...value, message: { ...value!.message, sender, ...(text === AGENT ? { rejectedAt: '2026-11-28T11:41:17.345Z' } : {}) } } };
    }
    return route === 'messages/body' && value!.part === 'message' && text ? { status: 'ready', value: { ...value, text } } : answer;
  };

  it('member page (its centre is the line view Main draws): yours as written, an agent’s as Markdown, the platform’s in the page’s words with the original in the hover; the right panel and an earlier record say whose', async () => {
    const user = userEvent.setup();
    open('/member?goal=s7c-goal&lineProject=ag2b-collab-project&lineSession=session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1',
      memberScene, voices);
    expect(await screen.findByText(PERSON, { selector: '.lv-msg .bubble' }, { timeout: 8000 })).toBeInTheDocument();
    const prose = screen.getByText('第一点', { selector: 'strong' }).closest('.msg-agent')!;
    expect([prose.querySelectorAll('br').length, prose.querySelector('.msg-from')?.textContent?.startsWith('来自 秘书 1 的消息')]).toEqual([2, true]);
    const titled = (selector: string) => document.querySelector(selector + '[title="' + PLATFORM + '"]');
    expect(titled('.lv-row')?.querySelector('.lv-rt')?.textContent?.startsWith(SHOWN)).toBe(true);
    const panel = within(screen.getByRole('complementary', { name: '工作记录与改动' }));
    const rows = new Map(panel.getAllByRole('button').map((row) => [row.querySelector('.row-sub')?.textContent, row.querySelector('.row-name')]));
    expect(['直接干预', '来自 秘书 1 的消息', '来自平台的消息'].map((sub) => [rows.get(sub)?.textContent, rows.get(sub)?.getAttribute('title')]))
      .toEqual([[PERSON, PERSON], ['答复你的三点：', AGENT], [SHOWN, PLATFORM]]);
    await user.click(rows.get('直接干预')!);
    await user.click(await screen.findByRole('button', { name: '在中间查看' }));
    expect(screen.getByText(PERSON, { selector: '.bubble' })).toBeInTheDocument();
    expect(screen.getByText('第一点', { selector: 'strong' }).closest('.msg-agent')?.querySelector('.msg-from')?.textContent).toMatch(/^来自 秘书 1 的消息/);
    expect(titled('.sys-line')).toHaveTextContent(SHOWN);
    expect(screen.getByText('被拒绝').closest('.deliv')?.firstChild).toHaveTextContent('投递'); // an agent's message keeps its track
  });
});

describe('local times', () => {
  const at = '/chain?goal=s7c-goal&lineProject=ag2b-collab-project&lineSession=session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1';

  it('the chain’s attempt head and its trace rows read local time', async () => {
    const user = userEvent.setup();
    open(at, chainScene);
    expect(await screen.findByText(/^第 1 次尝试 · /, {}, { timeout: 4000 })).toHaveTextContent(/ · 10-23 17:00$/);
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    expect(document.querySelector('button.lg-row .num')?.textContent).toBe('17:00:01');
  });

  it('the Goals page’s conflict record and the card’s 检测时间 read local time', async () => {
    const user = userEvent.setup();
    open('/goals?goal=scene-goal', goalsScene, (route, answer) => {
      if (route !== 'goals/conflicts') return answer;
      const out = structuredClone(answer) as { value: { cards: Record<string, unknown>[] } };
      out.value.cards[0]!.openedAt = '2026-10-23T09:12:00.000Z';
      return out;
    });
    const line = (await screen.findByText(/^检测到冲突：/, {}, { timeout: 4000 })).closest('.sys-line')!;
    expect(within(line as HTMLElement).getByText('10-23 17:12')).toBeInTheDocument();
    await user.click(within(screen.getByRole('region', { name: '冲突' })).getByRole('button', { name: '详情' }));
    expect(screen.getAllByText('10-23 17:12')).toHaveLength(2);
  });
});
