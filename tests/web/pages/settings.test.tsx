/**
 * The settings page (page spec §9) on its board scene (`tests/web/scenes/Settings.scene.mjs`, imported fresh per
 * test: its writes move its own state). The scene answers the snapshot, rules, limits, git judgement and the
 * automation / token / caps / knowledge / rule / limit writes; the four writes it does not answer (access,
 * structural, review line, withdraw) are answered here by applying them to the scene's snapshot. Expected words
 * and inputs are copied from E3ST-settings-page S-1…S-13, E3ST-settings-host ①–③, E3ST-settings-limits ⑧,
 * E3ST-settings-project ⑥–⑩ and the frontend rulings 3, 10.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createApiRuntime } from '../../../src/web/api/runtime.js';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';

process.env['TZ'] = 'Asia/Shanghai'; // the scene's own zone (+08:00)

type Snap = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Answer = (route: string, input: any, scene: Scene) => unknown; // eslint-disable-line @typescript-eslint/no-explicit-any
const NOT_CONFIRMED = { status: 'rejected', code: 'unavailable', reason: 'the setting was saved but the Host configuration was not confirmed; retry the same save' };
const MAIN = { projectId: 'scene-settings', workspaceId: 'scene-main' };
const OTHER = { projectId: 'scene-settings', workspaceId: 'scene-other' };
let seq = 0;

/** A settings write the scene does not answer: applied to its snapshot, then answered in turn ('ok': the snapshot). */
function settingsWrite(route: string, apply: (snapshot: Snap, input: any) => void, answers: unknown[] = []): Answer { // eslint-disable-line @typescript-eslint/no-explicit-any
  let n = 0;
  return (asked, input, scene) => {
    if (asked !== 'settings/' + route) return undefined;
    const snapshot = (scene.reply('settings/snapshot') as { value: Snap }).value;
    apply(snapshot, input);
    const answer = answers[n++] ?? 'ok';
    if (answer !== 'ok') return answer;
    return { status: 'ready', value: route === 'workspaces/access' ? { settings: snapshot, bootstrap: scene.reply('bootstrap') } : snapshot };
  };
}
const access = (answers?: unknown[]) => settingsWrite('workspaces/access', (snap, input) => {
  snap['workspaces'] = snap['workspaces'].map((w: Snap) => w['scope'].workspaceId === input.scope.workspaceId
    ? { ...w, writeAllowed: input.writeAllowed, commandsAllowed: input.commandsAllowed } : w);
}, answers);
const structural = (answers?: unknown[]) => settingsWrite('structural-approval/save', (snap, input) => {
  snap['structuralApproval'].saved[input.projectId] = input.value;
}, answers);
const review = (answers?: unknown[]) => settingsWrite('command-review/save', (snap, input) => {
  const saved = input.commandReviewLineMinutes;
  snap['commandReviewLine'] = { saved, effective: saved ?? 60, default: 60 };
}, answers);
const withdraw = (answers?: unknown[]) => settingsWrite('checks/withdraw', (snap, input) => {
  const ws = snap['workspaces'].find((w: Snap) => w['scope'].workspaceId === input.scope.workspaceId);
  const plan = (ws.checkApprovals ?? []).some((a: Snap) => a['checkId'] === input.checkId);
  ws.checks = ws.checks.filter((c: Snap) => c['checkId'] !== input.checkId);
  const kept = (ws.withdrawnChecks ?? []).filter((c: Snap) => c['checkId'] !== input.checkId);
  ws.withdrawnChecks = [...kept, { checkId: input.checkId, withdrawnAt: '2026-11-24T09:05:00+08:00', ...(plan ? { plan: {} } : {}) }];
}, answers);

/** The page on a fresh scene; `hold` keeps that route's requests until `release()`. */
/** A graph write's route input is its request's `input` (the scene reads `input.ruleId`). */
const inputOf = (input: any, body: any) => body?.request?.input ?? input; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The page on a fresh scene; `hold` keeps that route's requests until `release()`. Unless `settle` is false, it
 * waits for the page, the change stream (whose connection reads everything once, ruling 6) and every read to
 * finish, then forgets the calls so far: `sent` counts what the test's own clicks caused.
 */
async function open(path = '/settings?from=main&goal=scene-goal', options: { mode?: string; answer?: Answer[]; hold?: string; settle?: boolean } = {}) {
  process.env['SCENE_MODE'] = options.mode ?? 'base';
  seq += 1;
  const fresh = pathToFileURL(resolve('tests/web/scenes/Settings.scene.mjs')).href + '?t=' + String(seq);
  const { scene } = await import(/* @vite-ignore */ fresh) as { scene: Scene };
  const host = sceneHost({ reply: (route, input, body) => {
    for (const answer of options.answer ?? []) {
      const reply = answer(route, inputOf(input, body), scene);
      if (reply !== undefined) return reply;
    }
    return scene.reply(route, inputOf(input, body), body);
  } });
  const held: Array<() => void> = [];
  const runtime = createApiRuntime({ token: host.token, base: 'http://scene.test', fetch: async (url, init) => {
    if (options.hold !== undefined && String(url).endsWith('/' + options.hold)) await new Promise<void>((go) => held.push(go));
    return host.fetch(url, init);
  } });
  const view = renderRoute(path, runtime);
  if (options.settle !== false) {
    await ready();
    await vi.waitFor(() => expect([runtime.hub.status().state, runtime.queryClient.isFetching()]).toEqual(['open', 0]));
    (host.calls as unknown[]).splice(0);
  }
  const sent = (route: string) => host.calls.filter((call) => call.route === route).map((call) => inputOf(call.input, call.body));
  return { ...view, host, sent, held, release: () => act(() => held.shift()?.()) };
}

const block = (name: string) => within(screen.getByText(name, { selector: '.blk-name' }).closest('.blk') as HTMLElement);
const row = (blockName: string, text: string, selector = '.ws, .cl-ws, .rl') =>
  within(block(blockName).getByText(text).closest(selector) as HTMLElement);
const radio = (group: string, name: RegExp) => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });
const ready = () => screen.findAllByRole('radio', { name: /^出卡问我/ }, { timeout: 5000 });
const limCells = (duty: string) => [...document.querySelectorAll(`.lim-v[data-duty="${duty}"]`)];

describe('settings page (spec §9)', () => {
  it('S-1 reads bootstrap and the snapshot, draws the four groups and the project, and 返回工作台 keeps the Goal', async () => {
    const { host } = await open();
    expect(host.requests).toContain('/api/real/core/bootstrap');
    expect(host.requests).toContain('/api/real/settings/snapshot');
    for (const name of ['工作区与权限', '自动化与规则', '运行上限', '架构图和注记']) expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    expect(screen.getByText('设置场景项目', { selector: '.head-sub' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '返回工作台' })).toHaveAttribute('href', '/main?goal=scene-goal');
  });

  it.each([
    ['member', '/member?goal=g1&lineProject=p1&lineSession=s1'],
    ['Member', '/member?goal=g1&lineProject=p1&lineSession=s1'],
    ['tasks', '/tasks?goal=g1&lineProject=p1&lineSession=s1'],
  ])('S-12 from=%s goes back to %s with goal, lineProject and lineSession (ruling 3)', async (from, back) => {
    await open(`/settings?goal=g1&from=${from}&lineProject=p1&lineSession=s1`);
    expect(await screen.findByRole('link', { name: '返回工作台' })).toHaveAttribute('href', back);
  });

  it('S-2 ticking 允许跑命令 writes once, says 已保存 and takes the answer’s snapshot without a second read; a fixed workspace is grey with its reason', async () => {
    const { sent, user } = await open(undefined, { answer: [access()] });
    const fixed = row('执行者能做什么', '主工作区').getByRole('checkbox', { name: '允许改文件' });
    expect(fixed).toBeDisabled();
    expect(fixed.closest('label')).toHaveAttribute('title', '这个工作区有启动绑定：权限以启动配置为准，这里改不了。要改，改启动配置再重启 Host。');
    await user.click(row('执行者能做什么', '另一个工作区').getByRole('checkbox', { name: '允许跑命令' }));
    await vi.waitFor(() => expect(row('执行者能做什么', '另一个工作区').getByRole('checkbox', { name: '允许跑命令' })).toBeChecked());
    expect(sent('settings/workspaces/access')).toEqual([{ scope: OTHER, writeAllowed: true, commandsAllowed: true }]);
    expect(row('执行者能做什么', '另一个工作区').getByText(/^已保存 \d\d:\d\d · 下一次开工起生效$/)).toBeInTheDocument();
    expect(sent('settings/snapshot')).toHaveLength(0);
  });

  it('S-3 S-11 a check is withdrawn only after its inline 撤回, once, and moves to the fold; an empty workspace says so', async () => {
    const { sent, user } = await open(undefined, { answer: [withdraw()] });
    expect(row('检查和已撤回', '另一个工作区').getByText('这个工作区没有在平台里装上的检查。')).toBeInTheDocument();
    const check = () => row('检查和已撤回', 'npm run typecheck');
    expect(check().getByText('全部任务 · 计划带来的')).toBeInTheDocument();
    expect(row('检查和已撤回', 'npm test').getByText('2 个任务 · 已批准清单')).toBeInTheDocument();
    await user.click(check().getByRole('button', { name: '撤回' }));
    expect(check().getByText('撤回以后，这条检查不再跑；要用得重新加')).toBeInTheDocument();
    await user.click(check().getByRole('button', { name: '取消' }));
    expect(check().queryByText('撤回以后，这条检查不再跑；要用得重新加')).toBeNull();
    await user.click(check().getByRole('button', { name: '撤回' }));
    await user.click(check().getAllByRole('button', { name: '撤回' })[1]!);
    await vi.waitFor(() => expect(block('检查和已撤回').queryByText('npm run typecheck')).toBeNull());
    expect(sent('settings/checks/withdraw')).toEqual([{ scope: MAIN, checkId: 'scene-typecheck' }]);
    await user.click(block('检查和已撤回').getByRole('button', { name: '已撤回 2 条' }));
    expect(row('检查和已撤回', 'scene-typecheck').getByText('计划带来的 · 11-24 09:05 撤回')).toBeInTheDocument();
  });

  it('S-4 both structural switches start 自动 (默认); 出卡问我 sends the other switch’s value once', async () => {
    const { sent, user } = await open(undefined, { answer: [structural()] });
    expect(radio('结构提案自动批准', /^自动/)).toHaveAccessibleName('自动 · 默认');
    expect(radio('结构提案自动批准', /^自动/)).toHaveClass('is-on');
    expect(radio('结构修补自动批准', /^自动/)).toHaveClass('is-on');
    await user.click(radio('结构提案自动批准', /^出卡问我/));
    await vi.waitFor(() => expect(radio('结构提案自动批准', /^出卡问我/)).toHaveClass('is-on'));
    expect(sent('settings/structural-approval/save')).toEqual([{ projectId: 'scene-settings', value: { proposals: 'ask', repairs: 'auto' } }]);
    expect(screen.getByText(/之后的结构提案出卡问你；已经在等的卡照旧/)).toHaveClass('sw-saved');
    expect(sent('settings/snapshot')).toHaveLength(0);
  });

  it('S-5 Q4 the review line is off until changed, saves 30, then empty saves null, with no second read', async () => {
    const { sent, user } = await open(undefined, { answer: [review()] });
    const save = () => block('命令审查线').getByRole('button', { name: '保存' });
    expect(block('命令审查线').getByText('60 分钟（默认）')).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: '命令审查线' }), '30');
    await user.click(save());
    expect(await block('命令审查线').findByText('30 分钟')).toBeInTheDocument();
    expect(block('命令审查线').getByText(/^已保存 .* 马上生效；已经超过旧线的命令不再提醒$/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: '命令审查线' }));
    await user.click(save());
    expect(await block('命令审查线').findByText('60 分钟（默认）')).toBeInTheDocument();
    expect(sent('settings/command-review/save')).toEqual([{ commandReviewLineMinutes: 30 }, { commandReviewLineMinutes: null }]);
    expect(sent('settings/snapshot')).toHaveLength(0);
  });

  it.each(['abc', '0', '1.5', '-3'])('S-9 the review line refuses %s here and sends nothing', async (raw) => {
    const { sent, user } = await open();
    const field = screen.getByRole('textbox', { name: '命令审查线' });
    await user.type(field, raw);
    await user.click(block('命令审查线').getByRole('button', { name: '保存' }));
    expect(field).toHaveClass('is-bad');
    expect(block('命令审查线').getByText('要 1 或更大的整数分钟；清空就回默认')).toHaveClass('err');
    expect(sent('settings/command-review/save')).toEqual([]);
  });

  it('S-13 Esc in a field only leaves the field; Esc on the page goes back', async () => {
    const { router, user } = await open();
    const field = screen.getByRole('textbox', { name: '命令审查线' });
    await user.click(field);
    await user.keyboard('{Escape}');
    expect(field).not.toHaveFocus();
    expect(router.state.location.pathname).toBe('/settings');
    await user.keyboard('{Escape}');
    expect(router.state.location).toMatchObject({ pathname: '/main', search: '?goal=scene-goal' });
  });

  it('S-7 a stored but unconfirmed save reads the snapshot again, says 已保存，尚未生效, and 重试 sends the same input', async () => {
    const { sent, user } = await open(undefined, { answer: [review([NOT_CONFIRMED])] });
    await user.type(screen.getByRole('textbox', { name: '命令审查线' }), '30');
    await user.click(block('命令审查线').getByRole('button', { name: '保存' }));
    expect(await block('命令审查线').findByText('已保存，尚未生效', { exact: false })).toHaveClass('lim-saved');
    expect(block('命令审查线').getByText('30 分钟')).toBeInTheDocument();
    expect(sent('settings/snapshot')).toHaveLength(1);
    await user.click(block('命令审查线').getByRole('button', { name: '重试' }));
    await vi.waitFor(() => expect(block('命令审查线').queryByText('已保存，尚未生效', { exact: false })).toBeNull());
    expect(sent('settings/command-review/save')).toEqual([{ commandReviewLineMinutes: 30 }, { commandReviewLineMinutes: 30 }]);
    expect(sent('settings/snapshot')).toHaveLength(1);
  });

  it.each([
    { kind: 'access', answer: access([NOT_CONFIRMED]) },
    { kind: 'structural', answer: structural([NOT_CONFIRMED]) },
    { kind: 'withdraw', answer: withdraw([{ ...NOT_CONFIRMED, reason: '撤回已保存，Host 还没确认；重做同一个撤回' }]) },
  ])('S-8 $kind: 已保存，尚未生效 draws the stored value after a reread and 重试 sends it again', async ({ kind, answer }) => {
    const { sent, user } = await open(undefined, { answer: [answer] });
    let place: () => ReturnType<typeof within>;
    if (kind === 'access') {
      place = () => row('执行者能做什么', '另一个工作区');
      await user.click(place().getByRole('checkbox', { name: '允许跑命令' }));
      await vi.waitFor(() => expect(place().getByRole('checkbox', { name: '允许跑命令' })).toBeChecked());
    } else if (kind === 'structural') {
      place = () => within(screen.getByText('结构提案自动批准', { selector: '.sw-name' }).closest('.sw') as HTMLElement);
      await user.click(radio('结构提案自动批准', /^出卡问我/));
      await vi.waitFor(() => expect(radio('结构提案自动批准', /^出卡问我/)).toHaveClass('is-on'));
    } else {
      await user.click(row('检查和已撤回', 'npm test').getByRole('button', { name: '撤回' }));
      await user.click(row('检查和已撤回', 'npm test').getAllByRole('button', { name: '撤回' })[1]!);
      place = () => row('检查和已撤回', 'scene-tests');
    }
    await vi.waitFor(() => expect(place().getByText('已保存，尚未生效', { exact: false })).toBeInTheDocument());
    expect(sent('settings/snapshot')).toHaveLength(1);
    await user.click(place().getByRole('button', { name: '重试' }));
    await vi.waitFor(() => expect(screen.queryByText('已保存，尚未生效', { exact: false })).toBeNull());
    const route = kind === 'access' ? 'workspaces/access' : kind === 'structural' ? 'structural-approval/save' : 'checks/withdraw';
    expect(sent('settings/' + route)).toHaveLength(2);
    expect(sent('settings/' + route)[1]).toEqual(sent('settings/' + route)[0]);
  });

  it.each([
    { act: 'access', code: 'invalid', reason: 'commandsAllowed requires writeAllowed', text: '跑命令要先允许改文件' },
    { act: 'access', code: 'unsupported', reason: 'the Host does not publish the workspace access switch', text: '这个工作区的权限由启动配置决定，这里改不了' },
    { act: 'access', code: 'unavailable', reason: 'the settings file could not be written', text: '设置文件写不进去，可以重试' },
    { act: 'review', code: 'invalid', reason: 'commandReviewLineMinutes must be null or a positive integer', text: '要 1 或更大的整数分钟；清空就回默认' },
    { act: 'withdraw', code: 'invalid', reason: '这个工作区的设置里没有检查 gone-check（Host 启动配置里的检查在启动配置里改）', text: '这个工作区的设置里没有检查 gone-check（Host 启动配置里的检查在启动配置里改）' },
    { act: 'access', code: 'invalid', reason: 'something unexpected', text: '没有保存成功，可以重试', unknown: true },
  ])('S-10 a Host $code says “$text”, never the reason', async ({ act: what, code, reason, text, unknown }) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rejected = [{ status: 'rejected', code, reason }];
    const answer = what === 'access' ? access(rejected) : what === 'review' ? review(rejected) : withdraw(rejected);
    const { user } = await open(undefined, { answer: [answer] });
    if (what === 'access') await user.click(row('执行者能做什么', '另一个工作区').getByRole('checkbox', { name: '允许跑命令' }));
    else if (what === 'review') {
      await user.type(screen.getByRole('textbox', { name: '命令审查线' }), '30');
      await user.click(block('命令审查线').getByRole('button', { name: '保存' }));
    } else {
      await user.click(row('检查和已撤回', 'npm test').getByRole('button', { name: '撤回' }));
      await user.click(row('检查和已撤回', 'npm test').getAllByRole('button', { name: '撤回' })[1]!);
    }
    expect(await screen.findByText(text)).toBeInTheDocument();
    if (what !== 'withdraw') expect(screen.queryByText(reason, { exact: false })).toBeNull();
    if (unknown === true) expect(logged).toHaveBeenCalledWith('workspaces/access', code, reason);
  });

  it('S-6 a failed first snapshot read says so with 重试, and 重试 draws the page', async () => {
    let failing = true;
    const unreadable: Answer = (route) => (route === 'settings/snapshot' && failing
      ? { status: 'rejected', code: 'unavailable', reason: 'the settings snapshot could not be read' } : undefined);
    const { user } = await open(undefined, { answer: [unreadable], settle: false });
    expect(await screen.findByText('暂时读不到，可以重试。', { exact: false })).toHaveClass('empty');
    expect(screen.getByRole('navigation', { name: '设置分组' })).toBeInTheDocument();
    failing = false;
    await user.click(screen.getByRole('button', { name: '重试' }));
    await ready();
    expect(screen.queryByText('暂时读不到，可以重试。', { exact: false })).toBeNull();
  });

  it('ruling 10: a dropped stream shows its line at the top of the page', async () => {
    const { host } = await open();
    act(() => host.stream.end());
    expect(await screen.findByText('连接断开，正在重连。')).toHaveClass('sys-line');
  });

  it('① 启动时自动续做 and 自动返工上限 save together; over 10 stays here', async () => {
    const { sent, user } = await open();
    const auto = block('启动时自动续做');
    expect(radio('启动时自动续做', /^问我/)).toHaveAccessibleName('问我 · 默认');
    expect(radio('启动时自动续做', /^问我/)).toHaveClass('is-on');
    expect(auto.getByText(/^问我：记下原因/)).toBeInTheDocument();
    expect(auto.getByRole('textbox', { name: '自动返工上限' })).toHaveValue('3');
    expect(auto.getByRole('button', { name: '保存' })).toBeDisabled();
    await user.click(radio('启动时自动续做', /^自动/));
    expect(auto.getByText(/^自动：Host 启动后直接续做/)).toBeInTheDocument();
    await user.clear(auto.getByRole('textbox', { name: '自动返工上限' }));
    await user.type(auto.getByRole('textbox', { name: '自动返工上限' }), '11');
    await user.click(auto.getByRole('button', { name: '保存' }));
    expect(auto.getByRole('textbox', { name: '自动返工上限' })).toHaveClass('is-bad');
    expect(auto.getByText('自动返工上限要 0 到 10 的整数')).toHaveClass('err');
    await user.clear(auto.getByRole('textbox', { name: '自动返工上限' }));
    await user.type(auto.getByRole('textbox', { name: '自动返工上限' }), '5');
    await user.click(auto.getByRole('button', { name: '保存' }));
    expect(await auto.findByText(/^已保存 .* 马上生效$/)).toBeInTheDocument();
    expect(sent('settings/automation/save')).toEqual([{ autoReworkLimit: 5, resumeOnStartup: 'auto' }]);
    expect(radio('启动时自动续做', /^自动/)).toHaveClass('is-on');
  });

  it('② the token budget shows n 亿, saves an integer, clears to null and refuses over the maximum', async () => {
    const { sent, user } = await open();
    const tok = block('每次执行的 token 上限');
    const field = () => tok.getByRole('textbox', { name: '每次执行的 token 上限' });
    expect(tok.getByText('4 亿（默认）')).toHaveClass('tok-cur');
    expect(tok.getByRole('button', { name: '保存' })).toBeDisabled();
    await user.type(field(), '300000000');
    expect(tok.getByText('= 3 亿')).toHaveClass('fld-hint');
    await user.click(tok.getByRole('button', { name: '保存' }));
    expect(await tok.findByText('3 亿')).toHaveClass('tok-cur');
    await user.clear(field());
    await user.click(tok.getByRole('button', { name: '保存' }));
    expect(await tok.findByText('4 亿（默认）')).toBeInTheDocument();
    await user.type(field(), '700000000');
    await user.click(tok.getByRole('button', { name: '保存' }));
    expect(tok.getByText('要 1 到 600000000（6 亿）之间的整数')).toHaveClass('err');
    expect(sent('settings/run-budget/save')).toEqual([{ workRunTokenBudget: 300000000 }, { workRunTokenBudget: null }]);
  });

  it.each([
    ['base', '能设上限'], ['machine', '没有资源上限：没有 systemd 的用户会话'], ['unknown', '还没检查'],
  ])('③ caps (%s): the machine line says “%s”; both cells save together and 填回默认值 saves null', async (mode, machine) => {
    const { sent, user } = await open(undefined, { mode });
    const caps = block('命令的内存和进程数');
    expect(caps.getByText(machine)).toHaveClass('machine');
    expect(caps.getByRole('button', { name: '保存' })).toBeDisabled();
    await user.type(caps.getByRole('textbox', { name: '内存上限' }), '1024');
    await user.type(caps.getByRole('textbox', { name: '进程数上限' }), '256');
    await user.click(caps.getByRole('button', { name: '保存' }));
    expect(await caps.findByText(/^已保存 .* 之后启动的命令用新值$/)).toBeInTheDocument();
    expect(caps.getByRole('textbox', { name: '内存上限' })).toHaveValue('1024');
    await user.click(caps.getByRole('button', { name: '填回默认值' }));
    expect(caps.getByRole('textbox', { name: '内存上限' })).toHaveValue('');
    await user.click(caps.getByRole('button', { name: '保存' }));
    await vi.waitFor(() => expect(sent('settings/resource-caps/save')).toEqual([
      { memoryMaxMiB: 1024, tasksMax: 256 }, { memoryMaxMiB: null, tasksMax: null }]));
  });

  it('⑧ the work-line limits show defaults and “现在”, refuse 0, save one changed cell, and stay editable after a conflict', async () => {
    /* After the first save a write elsewhere moves the limits to revision 2 (secretary 保留 6): the next save is
       refused once, and every later read answers revision 2. */
    let elsewhere = false;
    let refused = false;
    const moved: Answer = (route) => {
      if (!elsewhere) return undefined;
      if (route === 'projects/role-limits/set' && !refused) {
        refused = true;
        return { status: 'rejected', code: 'revision_conflict', reason: 'the role limits changed elsewhere' };
      }
      return route !== 'projects/role-limits' ? undefined : { status: 'ready', value: {
        revision: 2, running: { secretary: 4, adviser: 4, scribe: 2, executor: 8 }, open: { secretary: 6, adviser: 8, scribe: 4, executor: 20 } } };
    };
    const { sent, user } = await open(undefined, { answer: [moved] });
    const limits = block('工作线上限');
    expect(limCells('executor').map((cell) => cell.textContent)).toEqual(['8', '12默认 16']);
    expect(limits.getAllByText(/^\d+ 条$/).map((cell) => cell.textContent)).toEqual(['2 条', '3 条', '1 条', '9 条']);
    await user.click(limits.getByRole('button', { name: '改' }));
    expect(limCells('secretary').map((cell) => cell.querySelector('.lim-d')?.textContent)).toEqual(['默认 4', '默认 8']);
    await user.clear(limits.getByRole('textbox', { name: '执行者保留' }));
    await user.type(limits.getByRole('textbox', { name: '执行者保留' }), '0');
    await user.click(limits.getByRole('button', { name: '保存' }));
    expect(limits.getByText('每一格要 1 或更大的整数')).toHaveClass('err');
    await user.clear(limits.getByRole('textbox', { name: '执行者保留' }));
    await user.type(limits.getByRole('textbox', { name: '执行者保留' }), '20');
    await user.click(limits.getByRole('button', { name: '保存' }));
    await vi.waitFor(() => expect(limits.getByRole('button', { name: '改' })).toHaveFocus());
    expect(limits.getByText(/^已保存 .* 改了 1 格，记下了你、时间和从几改到几$/)).toBeInTheDocument();
    expect(sent('projects/role-limits/set')).toEqual([{ commandId: expect.any(String), expectedRevision: 1, open: { executor: 20 } }]);
    expect(limCells('executor')[1]).toHaveTextContent('20默认 16');

    elsewhere = true;
    await user.click(limits.getByRole('button', { name: '改' }));
    await user.clear(limits.getByRole('textbox', { name: '秘书同时运行' }));
    await user.type(limits.getByRole('textbox', { name: '秘书同时运行' }), '3');
    await user.click(limits.getByRole('button', { name: '保存' }));
    expect(await limits.findByText('工作线上限刚被别处改过，已经重读，请再改一次。')).toHaveClass('err');
    expect(limits.getByRole('textbox', { name: '秘书保留' })).toHaveValue('6');
    expect(limits.getByRole('textbox', { name: '秘书同时运行' })).toHaveValue('3');
    await user.click(limits.getByRole('button', { name: '保存' }));
    await vi.waitFor(() => expect(sent('projects/role-limits/set')).toHaveLength(3));
    expect(sent('projects/role-limits/set')[2]).toEqual({ commandId: expect.any(String), expectedRevision: 2, running: { secretary: 3 } });
  });
});

/* The scene's live rules, top to bottom: R1 refine + reverify (a Goal, expires 11-30, from a card), R2 create a member
   (the project, executor ≤ 4, never expires, made directly), R3 agent dispatch (a Goal, from a card); one revoked. */
const R1 = 'scene-rule-refine';
const R2 = 'scene-rule-member';
const R3 = 'scene-goal-dispatch';
const rule = (id: string) => within(document.querySelector(`.rl:not(.is-revoked)[data-rule="${id}"]`) as HTMLElement);
const editOf = (id: string) => document.querySelector(`.rl:not(.is-revoked)[data-rule="${id}"] .rl-edit`) as HTMLElement | null;
const revokeOf = (id: string) => rule(id).getAllByRole('button', { name: '撤销' }).at(-1)!;
const failOnce = (route: string): Answer => {
  let failed = false;
  return (asked) => {
    if (asked !== route || failed) return undefined;
    failed = true;
    return { status: 'rejected', code: 'unavailable', reason: 'the rule write failed' };
  };
};

describe('settings page: rules, git, anchor (spec §9 ⑥–⑩)', () => {
  it('⑥ draws the rules, changes one expiry and revokes another inline', async () => {
    const { host, sent, user } = await open();
    expect(screen.getByRole('link', { name: /^自动化与规则/ })).toHaveTextContent('3 条规则');
    expect(rule(R1).getByText('范围内细化、自动重新检查')).toHaveClass('rl-name');
    expect(rule(R1).getByText('目标 2 · 工作台界面改版 · 不限条数 · 到 11-30 23:59 · 你在 11-10 答的“目标 2 · 工作台界面改版”那张卡上存的')).toHaveClass('rl-sub');
    expect(rule(R2).getByText('整个项目 · 执行者最多保留 4 条 · 不过期 · 你直接建的')).toHaveClass('rl-sub');

    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    expect(within(editOf(R2)!).getByRole('radio', { name: '不过期' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(editOf(R2)!).getByRole('radio', { name: '到某天' }));
    expect(screen.getByLabelText('到哪天')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('到哪天'), { target: { value: '2026-12-31' } });
    await user.click(within(editOf(R2)!).getByRole('button', { name: '保存' }));
    expect(await rule(R2).findByText(/ · 到 12-31 23:59 · /)).toBeInTheDocument();
    expect(sent('autonomy-rules/update')).toEqual([{ ruleId: R2, expectedRevision: 1, expectedSetRevision: 3, expiresAt: new Date(2026, 11, 31, 23, 59).toISOString() }]);
    const update = host.calls.find((call) => call.route === 'autonomy-rules/update')!.body as { request: { meta: { requestId: string; expected: unknown[] } } };
    expect(update.request.meta.expected).toEqual([]);
    expect(update.request.meta.requestId).not.toBe('');
    await vi.waitFor(() => expect(rule(R2).getByRole('button', { name: '改有效期' })).toHaveFocus());

    await user.click(rule(R1).getByRole('button', { name: '撤销' }));
    expect(rule(R1).getByText('撤销以后，这类事又会先问你；已经照这条做了的不变。')).toBeInTheDocument();
    await user.click(rule(R1).getByRole('button', { name: '取消' }));
    expect(editOf(R1)).toBeNull();
    await user.click(rule(R1).getByRole('button', { name: '撤销' }));
    await user.click(revokeOf(R1));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: '已撤销 2 条' })).toHaveFocus());
    expect(sent('autonomy-rules/revoke')).toEqual([{ ruleId: R1, expectedRevision: 2, expectedSetRevision: 4 }]);
    expect(screen.getByRole('link', { name: /^自动化与规则/ })).toHaveTextContent('2 条规则');
    await user.click(screen.getByRole('button', { name: '已撤销 2 条' }));
    expect(screen.getByText('目标 2 · 工作台界面改版 · 已撤销')).toHaveClass('rl-sub');
  });

  it('⑦ a stale revoke says so after a reread; the next one keeps 撤销 and 取消 off while it is out, even after the slot moved', async () => {
    const { sent, user, release, host } = await open(undefined, { mode: 'conflict', hold: 'autonomy-rules/revoke' });
    await user.click(rule(R3).getByRole('button', { name: '撤销' }));
    await user.click(revokeOf(R3));
    release();
    expect(await within(editOf(R3)!).findByText('这条规则刚被别处改过，已经重读，请再点一次。')).toHaveClass('err');
    expect(host.calls.filter((call) => call.route === 'autonomy-rules').length).toBeGreaterThan(0);
    await user.click(revokeOf(R3));
    await vi.waitFor(() => expect(revokeOf(R3)).toBeDisabled());
    expect(within(editOf(R3)!).getByRole('button', { name: '取消' })).toBeDisabled();
    await user.click(rule(R1).getByRole('button', { name: '改有效期' }));
    expect(editOf(R3)).toBeNull();
    await user.click(rule(R3).getByRole('button', { name: '撤销' }));
    expect(revokeOf(R3)).toBeDisabled();
    release();
    await vi.waitFor(() => expect(document.querySelector(`.rl:not(.is-revoked)[data-rule="${R3}"]`)).toBeNull());
    expect(sent('autonomy-rules/revoke')).toEqual([{ ruleId: R3, expectedRevision: 1, expectedSetRevision: 3 }, { ruleId: R3, expectedRevision: 1, expectedSetRevision: 3 }]);
  });

  it('⑦b ⑦c a failed revoke comes back to its own row with its words; a later success closes only its own row', async () => {
    const { sent, user, release } = await open(undefined, { answer: [failOnce('autonomy-rules/revoke')], hold: 'autonomy-rules/revoke' });
    await user.click(rule(R3).getByRole('button', { name: '撤销' }));
    await user.click(revokeOf(R3));
    await vi.waitFor(() => expect(within(editOf(R3)!).getByRole('button', { name: '取消' })).toBeDisabled());
    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    release();
    await vi.waitFor(() => expect(editOf(R3)).not.toBeNull());
    expect(await within(editOf(R3)!).findByText('暂时写不了，可以重试。')).toHaveClass('err');
    expect(editOf(R2)).toBeNull();
    await user.click(revokeOf(R3));
    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    release();
    await vi.waitFor(() => expect(document.querySelector(`.rl:not(.is-revoked)[data-rule="${R3}"]`)).toBeNull());
    expect(editOf(R2)).not.toBeNull();
    expect(sent('autonomy-rules/revoke')).toHaveLength(2);
  });

  it('⑦c2 a revoke landing while a row below is open leaves that row open and focused', async () => {
    const { user, release } = await open(undefined, { hold: 'autonomy-rules/revoke' });
    await user.click(rule(R1).getByRole('button', { name: '撤销' }));
    await user.click(revokeOf(R1));
    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    act(() => rule(R2).getByRole('button', { name: '改有效期' }).focus());
    release();
    await vi.waitFor(() => expect(document.querySelector(`.rl:not(.is-revoked)[data-rule="${R1}"]`)).toBeNull());
    expect(editOf(R2)).not.toBeNull();
    expect(rule(R2).getByRole('button', { name: '改有效期' })).toHaveFocus();
  });

  it('⑦c3 a revoke landing while its own expiry form is open puts the focus on the revoked fold', async () => {
    const { user, release } = await open(undefined, { hold: 'autonomy-rules/revoke' });
    await user.click(rule(R2).getByRole('button', { name: '撤销' }));
    await user.click(revokeOf(R2));
    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    release();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: '已撤销 2 条' })).toHaveFocus());
  });

  it('⑦d a failed expiry save after another row opened comes back to its row with its own date', async () => {
    const { sent, user, release } = await open(undefined, { answer: [failOnce('autonomy-rules/update')], hold: 'autonomy-rules/update' });
    await user.click(rule(R1).getByRole('button', { name: '改有效期' }));
    fireEvent.change(screen.getByLabelText('到哪天'), { target: { value: '2026-12-31' } });
    await user.click(within(editOf(R1)!).getByRole('button', { name: '保存' }));
    await user.click(rule(R2).getByRole('button', { name: '改有效期' }));
    release();
    await vi.waitFor(() => expect(editOf(R1)).not.toBeNull());
    expect(await within(editOf(R1)!).findByText('暂时写不了，可以重试。')).toHaveClass('err');
    expect(editOf(R2)).toBeNull();
    expect(screen.getByLabelText('到哪天')).toHaveValue('2026-12-31');
    expect(sent('autonomy-rules/update')).toHaveLength(1);
  });

  it('⑨ 只留在本机 is drawn per git checkout and writes once per click; a failure drops the old saved line', async () => {
    let writes = 0;
    const failThird: Answer = (route) => (route === 'settings/knowledge-local' && ++writes === 3
      ? { status: 'rejected', code: 'unavailable', reason: 'the settings file could not be written' } : undefined);
    const { sent, user } = await open(undefined, { answer: [failThird] });
    expect(row('只留在本机，不进 git', '另一个工作区').queryByRole('checkbox')).toBeNull();
    expect(row('只留在本机，不进 git', '另一个工作区').getByText('不在 git 仓库里，没有这一项。')).toHaveClass('ws-why');
    const box = () => row('只留在本机，不进 git', '主工作区').getByRole('checkbox', { name: '只留在本机' });
    await user.click(box());
    await vi.waitFor(() => expect(box()).toBeChecked());
    expect(row('只留在本机，不进 git', '主工作区').getByText(/^已保存 .* 已写进 info\/exclude$/)).toHaveClass('saved');
    await user.click(box());
    expect(await row('只留在本机，不进 git', '主工作区').findByText(/^已保存 .* 已从 info\/exclude 去掉，之后会出现在 git 的改动里$/)).toHaveClass('saved');
    expect(sent('settings/knowledge-local')).toEqual([
      { projectId: 'scene-settings', workspaceId: 'scene-main', localOnly: true },
      { projectId: 'scene-settings', workspaceId: 'scene-main', localOnly: false }]);
    await user.click(box());
    expect(await row('只留在本机，不进 git', '主工作区').findByText('设置文件写不进去，可以重试')).toHaveClass('err');
    expect(row('只留在本机，不进 git', '主工作区').queryByText(/^已保存/)).toBeNull();
  });

  it('⑥b the #g-lim anchor scrolls to its group once and lights its nav row after the first draw', async () => {
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrolled, configurable: true });
    try {
      await open('/settings?from=main&goal=scene-goal#g-lim');
      await vi.waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1));
      expect(scrolled.mock.contexts[0]).toHaveAttribute('id', 'g-lim');
      const nav = within(screen.getByRole('navigation', { name: '设置分组' }));
      expect(nav.getByRole('link', { name: '运行上限' })).toHaveClass('is-on');
      for (const name of [/^工作区与权限/, /^自动化与规则/, /^架构图和注记/]) expect(nav.getByRole('link', { name })).not.toHaveClass('is-on');
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('⑩ a failed rule read empties only its block, and its own 重试 reads it again', async () => {
    const { user, host } = await open(undefined, { mode: 'fail' });
    expect(block('规则').getByText('暂时读不到规则。', { exact: false })).toHaveClass('rl-empty');
    expect(screen.getByRole('link', { name: /^自动化与规则/ })).not.toHaveTextContent('条规则');
    expect(block('工作线上限').getByText('职责')).toHaveClass('lim-th');
    expect(screen.getByRole('heading', { name: '架构图和注记' })).toBeInTheDocument();
    const reads = host.calls.filter((call) => call.route === 'autonomy-rules').length;
    await user.click(screen.getByRole('button', { name: '重试' }));
    await vi.waitFor(() => expect(host.calls.filter((call) => call.route === 'autonomy-rules').length).toBeGreaterThan(reads));
  });
});
