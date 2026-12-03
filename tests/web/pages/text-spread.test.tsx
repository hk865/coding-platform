/**
 * The text rules spread over the pages (polish.md 第 2 包, second half, decision 121-178), on the board scenes with the
 * platform's real shapes put back: a confirmed Goal's objective carries its “完成标准：” list (goal-confirm.ts writes
 * it so), notices carry ids and paths in their sentences. Expected words come from the rules in polish.md “文字件”.
 */
process.env.TZ = 'Asia/Shanghai';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';
import { openDecide } from './decide-scene.js';

const CRITERIA = '\n\n完成标准：\n- 第一条 `x`\n- 第二条';
const LINE = 'lineProject=ag2b-collab-project&lineSession=session-ad6323a33c216470e3f25cc5599fc99d0911b5564b6b7914e78268f9f043cad1';

/** Every Goal record (`ref` or `goalRef` beside `objective`) gains the platform's 完成标准 list; a draft does not. */
function withCriteria(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withCriteria);
  if (value === null || typeof value !== 'object') return value;
  const goal = 'objective' in value && ('ref' in value || 'goalRef' in value);
  return Object.fromEntries(Object.entries(value).map(([k, v]) =>
    [k, goal && k === 'objective' && typeof v === 'string' && v !== '' ? v + CRITERIA : withCriteria(v)]));
}

let copies = 0;
/** A fresh copy of a scene module (some keep what writes moved), every reply passed through `edit`. */
async function openScene(name: string, path: string, edit: (route: string, answer: unknown) => unknown) {
  copies += 1;
  const { scene } = await import(/* @vite-ignore */ '../scenes/' + name + '.scene.mjs?p2b=' + String(copies)) as { scene: Scene };
  const host = sceneHost({ ...(scene.now === undefined ? {} : { now: scene.now }),
    reply: (route, input, body) => edit(route, scene.reply(route, input, body)) });
  return { host, ...renderRoute(path, host.runtime()) };
}

const RAIL = '.rail .row.is-on .row-name';
const HEAD = '.main .head-title';
const ROOT = '.tr.root .tr-name';

describe('R3: a Goal is named by its title', () => {
  /* each place that names the Goal says just its title (review D1: no sleep to prove the list never shows) */
  it.each([
    ['Main', '/main?goal=scene-goal', [[RAIL, '场景目标'], [HEAD, '场景目标'], [ROOT, '场景目标']]],
    ['Plan', '/plan?goal=scene-goal', [[RAIL, '场景目标'], [HEAD, '场景目标'], [ROOT, '场景目标']]],
    ['Goals', '/goals?goal=scene-goal', [['.gx-name .row-name', '场景目标一']]],
    ['Done', '/done?goal=ag2b-goal', [[RAIL, 'S6A goal one'], [HEAD, 'S6A goal one'], [ROOT, 'S6A goal one']]],
    ['Decide', '/decide', [['.rail .row-name', 'S6A goal one'], ['.dq-goal', '目标 1 · S6A goal one'], [ROOT, 'S6A goal one']]],
    ['TaskMap', '/tasks?goal=g1', [['.tm-gname', '目标 1 · 状态机可靠性改造']]],
    ['Chain', '/chain?goal=s7c-goal&' + LINE, [[RAIL, 'S7C member world'], ['.head-sub', '目标 3 · S7C member world']]],
    ['Member', '/member?goal=s7c-goal&' + LINE, [[RAIL, 'S7C member world'], ['.head-sub', '目标 3 · S7C member world']]],
    ['ArchOverview', '/architecture?goal=arch-goal', [['.ov-goal', '目标 1 · 状态机可靠性改造']]],
  ] as const)('%s: the rail, the head, cards and maps write the title, never the 完成标准 list', async (name, path, places) => {
    const { user } = await openScene(name, path, (_, answer) => withCriteria(answer));
    /* polish 121-178 第 4 包: Decide opens on its first card with the pane on that card's 详情; the map is a tab away */
    if (name === 'Decide') await user.click(await screen.findByRole('tab', { name: '任务图' }, { timeout: 5000 }));
    const texts = (selector: string) => [...document.querySelectorAll(selector)].map((element) => element.textContent);
    await waitFor(() => { for (const [place, title] of places) expect(texts(place)).toContain(title); }, { timeout: 6000 });
  });

  it('the rail draws a title’s inline code as code (InlineText)', async () => {
    const code = (value: unknown): unknown => JSON.parse(JSON.stringify(value).replaceAll('"objective":"场景目标"', '"objective":"改 `README.md` 末尾"'));
    await openScene('Main', '/main?goal=scene-goal', (_, answer) => code(answer));
    const name = await screen.findByText((_, element) => element?.matches('.rail .row-name') === true && element.textContent === '改 README.md 末尾',
      {}, { timeout: 5000 });
    expect(within(name).getByText('README.md').tagName).toBe('CODE');
  });

  /* review C5: every place that can hold a node draws the name with InlineText */
  it.each([
    ['Main', '/main?goal=scene-goal', '.main .head-title'], ['Plan', '/plan?goal=scene-goal', '.main .head-title'],
    ['Done', '/done?goal=ag2b-goal', '.main .head-title'], ['Main', '/main?goal=scene-goal', '.panel .tr.root .tr-name'],
    ['Goals', '/goals?goal=scene-goal', '.gx-name .row-name'],
  ])('%s: %s draws a title’s inline code as code', async (name, path, place) => {
    await openScene(name, path, (_, answer) => JSON.parse(JSON.stringify(answer).replaceAll('"objective":"', '"objective":"改 `README.md` ')));
    await waitFor(() => expect(document.querySelector(place)?.querySelector('code')?.textContent).toBe('README.md'), { timeout: 5000 });
  });

  /* review rt-1: where only words fit (a native hover, aria, quiet words, the filter, queue rows, a note) the name reads
     without its inline marks */
  it.each([
    ['Main', '/main?goal=scene-goal', ['.head-title@title', '.tr.root button.nc@aria-label']],
    ['Plan', '/plan?goal=scene-goal', ['.head-title@title', '.tr.root button.nc@aria-label', '.plan-foot .note']],
    ['Goals', '/goals?goal=scene-goal', ['.head-sub', '.head-sub@title', '.gx-name@title']],
    ['Done', '/done?goal=ag2b-goal', ['.head-title@title', '.tr.root button.nc@aria-label']],
    ['Decide', '/decide', ['.tr.root button.nc@aria-label', '.dq .row-tag@title', '.dq-goal']],
    ['Decide', '/decide?goal=ag2b-goal', ['.head-sub', '.head-sub@title', '.dq-filter span', '.dq-filter span@title']],
    ['TaskMap', '/tasks?goal=g1', ['.tm-gname', '.tm-gname@title']],
    ['Chain', '/chain?goal=s7c-goal&' + LINE, ['.head-sub', '.head-sub@title']],
    ['Member', '/member?goal=s7c-goal&' + LINE, ['.head-sub']],
  ] as const)('%s %s: a place that holds only words names the Goal without backticks or **', async (name, path, places) => {
    const { user } = await openScene(name, path, (_, answer) => JSON.parse(JSON.stringify(answer).replaceAll('"objective":"', '"objective":"改 `README.md` 的 **末尾** ')));
    if (name === 'Decide') await user.click(await screen.findByRole('tab', { name: '任务图' }, { timeout: 5000 }));
    const words = (place: string) => {
      const [selector, attr] = place.split('@') as [string, string | undefined];
      return [...document.querySelectorAll(selector)].map((el) => (attr === undefined ? el.textContent : el.getAttribute(attr)) ?? '')
        .filter((text) => text.includes('README.md'));
    };
    await waitFor(() => {
      for (const place of places) expect([place, words(place).length > 0, words(place).filter((text) => /`|\*\*/.test(text))]).toEqual([place, true, []]);
    }, { timeout: 6000 });
  });
});

describe('R6: commands and checks in Code, never “id：command” in one sentence', () => {
  const asIs = (_: string, answer: unknown) => answer;

  it('settings: a check reads as its id, its command in mono under it', async () => {
    await openScene('Settings', '/settings?from=main&goal=scene-goal', asIs);
    const name = await screen.findByText('scene-typecheck', { selector: '.rl-name' }, { timeout: 5000 });
    expect(within(name.closest('.rl') as HTMLElement).getByText('npm run typecheck').tagName).toBe('CODE');
  });

  it('decide: a candidate’s check to install is its id and its command apart', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click([...document.querySelectorAll<HTMLElement>('.dq .row')].find((row) => row.textContent?.includes('改计划'))!);
    const facts = within(await screen.findByRole('group', { name: '详情' }));
    const row = facts.getByText('会装上的检查').nextElementSibling as HTMLElement;
    expect(row.firstChild?.textContent).toBe('report-check');
    expect(within(row).getByText('npm run check:reports').tagName).toBe('CODE');
  });

  it('main: a check notice’s fold names the check with its command in mono', async () => {
    const { user } = await openScene('Main', '/main?goal=scene-goal', asIs);
    const notice = (await screen.findByText(/加了检查「scene-docs-check」/, {}, { timeout: 5000 })).parentElement!;
    await user.click(within(notice).getByRole('button', { name: '展开' }));
    await screen.findByRole('button', { name: '撤回' });
    const row = screen.getByText('检查', { selector: 'dt' }).nextElementSibling as HTMLElement;
    expect(row.firstChild?.textContent).toBe('scene-docs-check');
    expect(row.querySelector('code')?.textContent).toMatch(/\S/);
    expect(screen.queryByText('命令', { selector: 'dt' })).toBeNull();
  });

  it('chain: a check row’s command is in the mono face, a review conclusion is not', async () => {
    const { user } = await openScene('Chain', '/chain?goal=s7c-goal&' + LINE, asIs);
    await user.click(await screen.findByRole('button', { name: /正式检查 · 第 1 轮/ }, { timeout: 5000 }));
    await screen.findByRole('button', { name: /其余 \d+ 项通过/ });
    const verbs = [...document.querySelectorAll('.grp .step .step-verb')].filter((verb) => !/^其余|^收起/.test(verb.textContent ?? ''));
    expect(verbs.length).toBeGreaterThan(0);
    for (const verb of verbs) expect(verb.classList.contains('mono')).toBe(verb.textContent !== '审阅结论');
  });
});

const HEX = 'ab'.repeat(32);
const SAID = '任务书 stage-readme 已导出（/home/u/data/taskbooks/goal-confirm%3Ag1__rev-1.md） · 报告 sha256:' + HEX
  + ' · 2026-11-28T11:41:17.345Z';
const SHOWN = '任务书 stage-readme 已导出（goal-confirm:g1__rev-1.md） · 报告 abababababab · 11-28 19:41';
const notice = (projectId: string, goalId: string) => ({ itemKey: 'project_notice:p2b', category: 'project_notice',
  subject: { kind: 'goal', goalRef: { aggregateType: 'Goal', projectId, goalId } }, summary: SAID, objects: [], rework: null });
/** The hover of each shortened part, in order. */
const hovers = (element: Element) => [...element.querySelectorAll('span[title]')].map((span) => span.getAttribute('title'));
/** An element of `selector` whose whole text (across its hover spans) is `text`. */
const whole = (selector: string, text: string) => (_: string, element: Element | null) => element?.matches(selector) === true && element.textContent === text;
const FULL = ['/home/u/data/taskbooks/goal-confirm:g1__rev-1.md', 'sha256:' + HEX, '2026-11-28 19:41:17'];

describe('R4: ids, paths and times in the page’s words, each whole value in the hover', () => {
  it('main: a notice’s fold line', async () => {
    await openScene('Main', '/main?goal=scene-goal', (route, answer) => {
      if (route !== 'main/read') return answer;
      const out = structuredClone(answer) as { value: { notices: unknown[] } };
      out.value.notices.push(notice('e3w-scene', 'scene-goal'));
      return out;
    });
    const line = await screen.findByText(whole('.plan-line > span', '请知悉：' + SHOWN), {}, { timeout: 5000 });
    expect(hovers(line)).toEqual(FULL);
  });

  it('decide: a notice’s list row and its card title', async () => {
    const { user } = await openDecide('/decide', { 'decisions/queue': (_, reply) => {
      const out = structuredClone(reply) as { value: { notices?: unknown[] } };
      out.value.notices = [...(out.value.notices ?? []), notice('ag2b-collab-project', 'ag2b-goal')];
      return out;
    } });
    const row = await screen.findByText(whole('.row-name', SHOWN), {}, { timeout: 5000 });
    expect(hovers(row)).toEqual(FULL);
    await user.click(row.closest('button')!);
    expect(hovers(await screen.findByText(whole('.dc-title', SHOWN)))).toEqual(FULL);
  });

  it('goals: the head names the project, not its id', async () => {
    await openScene('Goals', '/goals?goal=scene-goal', (_, answer) => answer);
    await waitFor(() => expect(document.querySelector('.head-sub')?.textContent).toMatch(/^E3G scene · \d+ 个目标/), { timeout: 5000 });
  });

  it('decide: a card’s details name the ids in a candidate’s reason and a rework’s reason; a budget is grouped', async () => {
    const goalId = 'goal-confirm:goal.confirmDraft:' + HEX;
    /* every rework entry's reason and every Run budget of the task rows, as the platform writes them */
    const real = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(real);
      if (value === null || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'tokenBudget' ? 400000000
        : k === 'entries' && Array.isArray(v) ? v.map((entry) => ({ ...entry, reason: 'goal ' + goalId + ' resumed at epoch 4' })) : real(v)]));
    };
    const { user } = await openDecide('/decide', {
      'tasks/query': (_, reply) => real(reply),
      'plans/proposal': (_, reply) => {
        const out = structuredClone(reply) as { value: { reason: { text: string } } };
        out.value.reason.text = '问过 session-' + HEX + ' 之后再改';
        return out;
      },
    });
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    const details = async (name: string) => {
      await user.click([...document.querySelectorAll<HTMLElement>('.dq .row')].find((row) => row.textContent?.includes(name))!);
      return within(await screen.findByRole('group', { name: '详情' }));
    };
    const cell = (facts: ReturnType<typeof within>, k: string) => facts.getAllByText(k, { selector: 'dt' })[0]!.nextElementSibling as HTMLElement;
    /* wave-2 B13: 理由's one row is named as its section, so its value has no label of its own */
    const reason = (await details('改计划')).getByRole('region', { name: '理由' }).querySelector('dd') as HTMLElement;
    expect(reason.textContent).toBe('问过 Session abababababab 之后再改');
    expect(hovers(reason)).toEqual(['session-' + HEX]);
    const stop = await details('ag2b-work');
    expect(cell(stop, '返工').textContent).toContain('goal 目标 abababababab resumed at epoch 4');
    expect(hovers(cell(stop, '返工'))).toEqual([goalId]);
    expect(cell(stop, '执行').textContent).toContain('预算 400,000K');
  });

  it('tasks: a node’s rework line names this page’s Goal 目标 n alone (its long name would fold the cell, polish 121-178 package 3), with the whole id in the hover; a person’s path keeps its whole too (review rt-2)', async () => {
    const goal = 'goal-confirm:goal.confirmDraft:' + HEX;
    const reasons: Record<string, string> = { T13: 'goal ' + goal + ' resumed at epoch 4', T08: '把 /home/u/w/src/rules.js 第 9 行改成 254' };
    const { user } = await openScene('TaskMap', '/tasks?goal=' + encodeURIComponent(goal), (route, answer) => {
      const out = answer === undefined ? answer : JSON.parse(JSON.stringify(answer).replaceAll('"g1"', JSON.stringify(goal)));
      if (route === 'tasks/query') for (const task of out.value.tasks) for (const entry of task.rework?.entries ?? []) entry.reason = reasons[task.definition.taskId] ?? entry.reason;
      return out;
    });
    const openNode = async (name: string) => user.click((await screen.findAllByRole('button', { name: new RegExp('^' + name + '，') }, { timeout: 5000 }))
      .find((node) => node.classList.contains('dg-node'))!);
    const lines = () => [...screen.getByRole('region', { name: '节点详情' }).querySelectorAll('.d-line')].filter((line) => line.textContent!.startsWith('第 1 次'));
    await openNode('重新入队与失败类别');
    await waitFor(() => expect(lines().map((line) => [line.textContent, hovers(line)]))
      .toEqual([[expect.stringContaining(' · goal 目标 1 resumed at epoch 4 · '), [goal]]]));
    await openNode('执行事实读取迁移');
    await waitFor(() => expect(lines().map(hovers)).toEqual([['/home/u/w/src/rules.js']]));
  });
});

describe('R8: several entries are a list, not one cell joined with “；”', () => {
  it('decide: a candidate’s review findings and check gaps, one per line, each drawn as Markdown', async () => {
    const { user } = await openDecide('/decide', { 'decisions/candidate-card': (_, reply) => {
      const out = structuredClone(reply) as { value: Record<string, unknown> };
      out.value.diagnosis = [{ message: '检查 a 覆盖不到 b' }, { message: '检查 c 缺少基线' }];
      out.value.exactReview = { status: 'ready', value: { status: 'decided', verdict: 'revise', findings: [
        { taskId: 'report-check', text: '第 9 行 `value.length <= 254` 已在位' }, { taskId: 'gone', text: '**同一用例第 43 行已有**' }] } };
      return out;
    } });
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click([...document.querySelectorAll<HTMLElement>('.dq .row')].find((row) => row.textContent?.includes('改计划'))!);
    const facts = within(await screen.findByRole('group', { name: '详情' }));
    const items = (k: string) => [...(facts.getByText(k).nextElementSibling as HTMLElement).querySelectorAll('li')];
    expect(items('检查缺口').map((li) => li.textContent)).toEqual(['检查 a 覆盖不到 b', '检查 c 缺少基线']);
    const review = items('审阅');
    expect(review.map((li) => li.textContent)).toEqual(['「核对报告目录」第 9 行 value.length <= 254 已在位', '同一用例第 43 行已有']);
    expect(within(review[0]!).getByText('value.length <= 254').tagName).toBe('CODE');
    expect(within(review[1]!).getByText('同一用例第 43 行已有').tagName).toBe('STRONG');
  });
});

describe('R8, R9, R4 in a continuation brief', () => {
  it('chain: each failed check is its own line, its phase in Chinese, its report a short digest with the whole one in the hover', async () => {
    const m2 = 'lineProject=ag2b-collab-project&lineSession=session-26a072d14b4fa4429dd50ba8335057f5163ab40c1e948c7cdac8be8eaeb73e43';
    await openScene('Chain', '/chain?goal=s7c-goal&' + m2, (_, answer) => answer);
    const cell = (await screen.findByText('失败的检查', { selector: 'dt' }, { timeout: 5000 })).nextElementSibling as HTMLElement;
    const items = [...cell.querySelectorAll('li')];
    expect(items.map((li) => li.textContent)).toEqual(['chain-unit：未通过，已跑完，报告 0ef22998be49']);
    expect(items[0]!.title).toBe('sha256:0ef22998be499fedb5077a7891480a7cd5c7fddea072d2e95c3e0ed38f2a7e7e');
  });

  it('chain: what reached the executor before it resumed is one line each; a message reads as 消息 and 12 characters, then its own first line, the delivered text in the hover', async () => {
    const m2 = 'lineProject=ag2b-collab-project&lineSession=session-26a072d14b4fa4429dd50ba8335057f5163ab40c1e948c7cdac8be8eaeb73e43';
    const scope = { projectId: 'ag2b-collab-project', workspaceId: 'ag2b-collab-workspace' };
    const messageId = 'session-message-' + HEX;
    const delivered = '消息 ' + messageId + '，来自 平台，要回复：否，叫醒你：否\n先别动 README；等我\n第二行\n';
    const inputs = {
      steers: ['先修登录；再说\n细节', '好'].map((text, at) => ({ intentRef: { aggregateType: 'ControlIntent', ...scope, intentId: 'i' + String(at) },
        text: { text, truncated: false } })),
      steersOmitted: 0,
      messages: [{ messageRef: { aggregateType: 'SessionMessage', ...scope, messageId }, part: 'message', excerpt: { text: delivered, truncated: false } }],
      messagesOmitted: 2,
    };
    const withInputs = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(withInputs);
      if (value === null || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'acceptedInputs' ? inputs : withInputs(v)]));
    };
    await openScene('Chain', '/chain?goal=s7c-goal&' + m2, (route, answer) => (route === 'executions/brief' ? withInputs(answer) : answer));
    const cell = async (k: string) => (await screen.findByText(k, { selector: 'dt' }, { timeout: 5000 })).nextElementSibling as HTMLElement;
    const lines = (element: HTMLElement) => [...element.querySelectorAll('li')].map((li) => li.textContent);
    expect(lines(await cell('接着做之前你插的话'))).toEqual(['先修登录；再说', '好']);
    const messages = await cell('接着做之前收到的消息');
    expect(lines(messages)).toEqual(['消息 abababababab：先别动 README；等我', '另有 2 条']);
    expect(messages.querySelector('li')!.title).toBe(delivered);
  });
});

describe('R9: no English codes in the page', () => {
  it('chain: an automatic reverify’s machine reason is never printed', async () => {
    const withCode = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(withCode);
      if (value === null || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).map(([k, v]) =>
        [k, k === 'reverify' && v !== null && typeof v === 'object' ? { ...v, reason: 'auto-reverify:check_incomplete#1' } : withCode(v)]));
    };
    await openScene('Chain', '/chain?goal=s7c-goal&' + LINE, (route, answer) => (route === 'verification/round' ? withCode(answer) : answer));
    await screen.findAllByText(/重新检查/, {}, { timeout: 5000 });
    expect(document.body.textContent).not.toContain('auto-reverify');
  });
});

describe('Done: the evidence of one requirement', () => {
  it('each check writes its own command and result; the round lines are not repeated and end without “·”; a person is 你', async () => {
    const commands = ['test -f README.md', 'node --test', 'npm run lint'];
    const { user } = await openScene('Done', '/done?goal=ag2b-goal', (route, answer) => {
      if (route !== 'verification/round') return answer;
      const out = structuredClone(answer) as { value: { delivery: { requirements: { requirementId: string; checks: Record<string, unknown>[] }[] } } };
      const goal = out.value.delivery.requirements.find((row) => row.requirementId === 'pl-requirement-goal')!;
      goal.checks = commands.map((command, at) => ({ ...goal.checks[0]!, roundOrdinal: 1, checkId: 'c' + String(at), command, outcome: 'PASS',
        incompleteCause: null, executor: { kind: at === 0 ? 'human' : 'system' } }));
      return out;
    });
    await screen.findByText(/通过 · 验收检查/, {}, { timeout: 5000 });
    await user.click(within(screen.getByRole('region', { name: '交付' })).getByRole('button', { name: /^验收要求与证据/ }));
    const row = await screen.findByRole('button', { name: /pl-obligation-goal static check/ });
    expect(row).toHaveTextContent('3 条检查 · 通过');
    await user.click(row);
    const more = row.nextElementSibling as HTMLElement;
    const cell = (k: string) => within(more).getByText(k, { selector: 'dt' }).nextElementSibling as HTMLElement;
    expect([...cell('检查').querySelectorAll('code')].map((code) => code.textContent)).toEqual(commands);
    expect([...cell('检查').querySelectorAll('.dv-check')].map((check) => check.textContent?.endsWith('第 1 轮 通过'))).toEqual([true, true, true]);
    expect(cell('轮次').textContent).toBe('第 1 轮 通过');
    expect(cell('检查人').textContent).toBe('你');
  });
});
