/**
 * The task map's replay words and the detail's file lines on the board scene (fe2e2; fe2cut §3 rows 4 and 6): the parts
 * of the deleted E35-2 and E37-1 that drew the old board (`git show 9af8b97c:tests/ui/E35-2-replay.test.ts`,
 * `E37-1-detail-lines.test.ts`), through what a person sees and clicks. Expected words are those rows' own; the counts
 * at the cursor are worked out by hand from the timeline each row answers. The scene's now is 10-04 14:15 (Asia/Shanghai);
 * Shift+← moves the cursor one hour back.
 */
process.env.TZ = 'Asia/Shanghai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';
import { scene } from '../scenes/TaskMap.scene.mjs';

type Reply = (route: string, input: unknown) => unknown;

function open(override: Reply) {
  const host = sceneHost({ now: scene.now, reply: (route, input) => override(route, input) ?? scene.reply(route, input) });
  return { host, ...renderRoute('/tasks?goal=g1', host.runtime()) };
}
const node = async (name: string) => (await screen.findAllByRole('button', { name: new RegExp('^' + name + '，') })).find((b) => b.classList.contains('dg-node'))!;
const nowList = () => screen.getByRole('region', { name: '竖条所在时刻在进行的任务' });

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(scene.now)); });
afterEach(() => { vi.useRealTimers(); });

describe('replay words (E35-2)', () => {
  it('2.4 in replay the 标出 note says its count is now’s', async () => {
    const { user } = open(() => undefined);
    await node('启动核对');
    screen.getByRole('slider').focus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    await screen.findByText('回放 · 10-04 13:15');
    /* in replay the group is now's (现在需要关注); the scene's chip is 需要你决定 2 (old row 2.4 used 失败 1) */
    await user.click(within(screen.getByRole('group', { name: '现在需要关注' })).getByRole('button', { name: /^需要你决定\s*2$/ }));
    /* 具名改坏: 回放时“标出”去掉（现在）；本行红。 */
    expect(await screen.findByText('标出：需要你决定 2（现在）')).toBeInTheDocument();
  });

  it('2.6/2.7 a bar across the cursor says how long so far; a run handed to its check waits for it', async () => {
    const seg = (state: string, from: string, to: string | null) => ({ state, from: `2026-10-04T${from}:00+08:00`, to: to && `2026-10-04T${to}:00+08:00` });
    const timeline = { status: 'ready', value: { tasks: [{ taskId: 'T14', segments: [seg('running', '10:25', '11:35'), seg('awaiting_check', '11:35', '14:05')] }], next: null } };
    const { user } = open((route) => (route === 'tasks/timeline' ? timeline : undefined));
    await node('启动核对');
    screen.getByRole('slider').focus();
    const at = async (steps: number) => {
      await user.keyboard('{Shift>}' + '{ArrowLeft}'.repeat(steps) + '{/Shift}');
      const fold = within(nowList()).queryByRole('button', { name: '展开' });
      if (fold !== null) await user.click(fold);
    };
    await at(2);
    await screen.findByText('回放 · 10-04 12:15');
    /* 12:15 − 11:35 = 40 minutes waiting for the check. 具名改坏: awaiting_check 读成在执行；本行红。 */
    await waitFor(() => expect(nowList()).toHaveTextContent('已交给正式检查，等检查开始，已 40 分'));
    await at(1);
    await screen.findByText('回放 · 10-04 11:15');
    /* 11:15 − 10:25 = 50 minutes running. 具名改坏: 跨竖条的条写今天的计数；本行红。 */
    await waitFor(() => expect(nowList()).toHaveTextContent('已 50 分'));
  });
});

describe('the detail’s file lines (E37-1 U4)', () => {
  const ui = (name: string, certainty = 'definite', runId = 'r1') => ({ runRef: { runId }, path: 'src/ui/' + name, workspaceId: 'scene', certainty });
  const ready = (files: unknown[]) => ({ status: 'ready', value: { repository: 'git', files } });
  const CATALOG = { status: 'ready', value: { catalog: { catalog: {
    modules: [{ ref: { moduleId: 'e37-ui' }, name: '界面', paths: ['src/ui/'] }], containment: { parentOf: [] } } } } };

  async function openDetail(files: unknown[], uncommitted: unknown, wait: string) {
    const { host, user } = open((route, input) => {
      if (route === 'files/uncommitted') return uncommitted;
      if (route === 'architecture/read') return CATALOG;
      if (route !== 'graph/detail') return undefined;
      const read = structuredClone(scene.reply(route, input)) as { value?: { task?: Record<string, unknown> } };
      if (read.value?.task !== undefined) read.value.task['actualFiles'] = { availability: 'available', value: files };
      return read;
    });
    await user.click(await node('重新入队与失败类别'));
    const detail = await screen.findByRole('region', { name: '节点详情' });
    await waitFor(() => expect(detail).toHaveTextContent(wait));
    const sent = host.calls.filter((call) => call.route === 'files/uncommitted').map((call) => call.body);
    return { detail, sent, sum: detail.querySelector('.d-arch-sum')?.textContent ?? '' };
  }
  const three = [ui('x.ts'), ui('x.ts', 'definite', 'r2'), ui('y.ts', 'possible')];

  it('U4a the deduped paths go out with the page scope; the tag and the summary carry the read', async () => {
    const seen = await openDetail(three, ready([{ path: 'src/ui/x.ts', state: 'uncommitted', lines: { added: 2, deleted: 1 } },
      { path: 'src/ui/y.ts', state: 'clean' }]), '（未提交）');
    /* 具名改坏: 不去重（三个路径）或只发 definite 的（少了 y.ts）；本行红。 */
    expect(seen.sent.at(-1)).toEqual({ scope: { projectId: 'ple34b', workspaceId: 'scene' }, input: {
      workspace: { aggregateType: 'Workspace', projectId: 'ple34b', workspaceId: 'scene' }, paths: ['src/ui/x.ts', 'src/ui/y.ts'] } });
    expect(seen.detail).toHaveTextContent('实际改过 +2 −1（未提交）');
    expect(seen.detail).toHaveTextContent('可能改过');
    expect(seen.sum).toBe('实际改过／可能改过（现在） · 工作区里还没提交的改动，可能混有别的执行的改动');
  });

  it('U4b a refused read leaves the tags without counts and the summary at （现在）', async () => {
    const seen = await openDetail(three, { status: 'rejected', code: 'unavailable', reason: 'e37' }, '实际改过');
    expect(seen.detail).not.toHaveTextContent('（未提交）');
    expect(seen.sum).toBe('实际改过／可能改过（现在）');
  });

  it('U4c only the first 100 paths are sent', async () => {
    const name = (i: number) => 'f' + String(i).padStart(3, '0') + '.ts';
    const seen = await openDetail(Array.from({ length: 101 }, (_, i) => ui(name(i))), ready([]), '实际改过');
    /* 具名改坏: 不截到 100（Host 会拒 101 个）；本行红。 */
    expect((seen.sent.at(-1) as { input: { paths: string[] } }).input.paths).toEqual(Array.from({ length: 100 }, (_, i) => 'src/ui/' + name(i)));
  });
});
