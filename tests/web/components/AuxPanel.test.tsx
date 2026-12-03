/**
 * The right panel (shared components §11) on a scene Host: tabs and the + menu, 文件, a file page (edit, save,
 * conflict, quote), 命令 (grant, start, output) and Diff. Expected words are the boards' (Plan.dc.html:3225 axView,
 * Main.dc.html:1376-1961 markup, Goals.dc.html:1283 command rows); what each case catches is in its name.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import { AuxPanelContainer, useAuxState, type AuxQuotes } from '../../../src/web/components/AuxPanel/index.js';
import { sceneHost } from '../helpers/scene-host.js';

const scope = { projectId: 'p1', workspaceId: 'w1' };
const readyReply = (value: unknown) => ({ status: 'ready', value });
const TM = 'src/core/task-machine.ts';
const fileOf = (path: string, content: string, digest: string) =>
  ({ path, content, digest, digestBasis: 'raw_bytes', sizeBytes: content.length, readAt: '2026-11-30T06:12:00.000Z' });

type World = { save?: (input: { expectedRevision: string }) => unknown; allowed?: boolean; disk?: string; digest?: string; ended?: boolean };

function hostOf(w: World) {
  return sceneHost({
    reply(route, input) {
      const i = (input ?? {}) as Record<string, unknown>;
      if (route === 'bootstrap') return { workspaces: [{ scope, name: 'w', workspaceRevision: 1, commandsAllowed: w.allowed === true }], review: null, execution: {} };
      if (route === 'files/list') return readyReply({ paths: [TM, 'src/app/main.ts', 'src/ui/app/main.ts', 'README.md'], partial: false });
      if (route === 'files/uncommitted') return readyReply({ repository: 'git', head: 'h1', files: [{ path: TM, state: 'uncommitted', lines: { added: 3, deleted: 1 } }] });
      if (route === 'files/read') {
        const v = i.version as { kind: string };
        if (i.path !== TM) return undefined;
        return readyReply(fileOf(TM, v.kind === 'git' ? 'a\nb\nc\n' : w.disk ?? 'a\nB\nc\nd\n', w.digest ?? 'd1'));
      }
      if (route === 'files/save') return w.save?.(i as { expectedRevision: string });
      if (route === 'verification/installed-checks') return readyReply({ checks: [{ checkId: 'typecheck', command: 'npm run typecheck', cwd: '.', timeoutMs: 60000 }] });
      if (route === 'commands/start') return readyReply({ commandId: 'c1' });
      if (route === 'commands/read') {
        return readyReply({ state: 'settled', stdout: '0 个错误\n', stderr: '', outputTruncated: false, exitCode: 0, signal: null, timedOut: false, cancelled: false, error: null, executionMs: 41000 });
      }
      return undefined;
    },
  });
}

function Panel({ quotes }: { quotes: AuxQuotes | null }) {
  const aux = useAuxState();
  return <AuxPanelContainer aux={aux} scope={scope} panel={{ max: false, toggleMax: () => {}, hide: () => {} }} quotes={quotes}
    content={(key) => (key === 'task' ? { map: <p>任务图内容</p> } : {})} />;
}

function mount(w: World = {}, quoting = true) {
  const host = hostOf(w);
  const add = vi.fn();
  render(<ApiProvider runtime={host.runtime()}><Panel quotes={quoting ? { total: 0, ofFile: () => 0, add } : null} /></ApiProvider>);
  return { host, add, user: userEvent.setup() };
}

const tab = (name: string) => screen.getByRole('tab', { name });
const openTm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(tab('文件'));
  await user.click(await screen.findByRole('button', { name: /^src$/ }));
  await user.click(screen.getByRole('button', { name: /^core$/ }));
  await user.click(screen.getByRole('button', { name: /task-machine\.ts/ }));
  return screen.findByRole('button', { name: '选中第 2 行；按住 Shift 再点一行，选中一段' });
};

describe('AuxPanel tabs', () => {
  it('opens on 任务图 with the tool tabs; + lists them as 已打开 and offers 命令 2 (catches a lost tool tab or menu row)', async () => {
    const { user } = mount();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['任务图', '架构图', '文件', '命令', 'Diff']);
    expect(tab('任务图')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('任务图内容')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '新建页签' }));
    const menu = screen.getByRole('menu', { name: '新建页签' });
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['文件已打开', '命令已打开', '再开一个命令页（命令 2）', 'Diff已打开']);
    await user.click(within(menu).getByRole('menuitem', { name: '再开一个命令页（命令 2）' }));
    expect(tab('命令 2')).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: '关闭 命令 2：项目的命令，输出隐藏后仍保留' }));
    expect(screen.queryByRole('tab', { name: '命令 2' })).toBeNull();
    expect(tab('任务图')).toHaveAttribute('aria-selected', 'true');
  });

  it('two open files of the same name are told apart by the shortest parents that differ (catches tabs that both read app/main.ts)', async () => {
    const { user } = mount();
    await user.click(tab('文件'));
    await user.click(await screen.findByRole('button', { name: /^src$/ }));
    await user.click(screen.getByRole('button', { name: /^app$/ }));
    await user.click(screen.getByRole('button', { name: /^ui$/ }));
    await user.click(screen.getByRole('button', { name: 'app', description: 'src/ui/app' }));
    await user.click(screen.getByRole('button', { name: 'main.ts', description: 'src/app/main.ts' }));
    await user.click(tab('文件'));
    await user.click(screen.getByRole('button', { name: 'main.ts', description: 'src/ui/app/main.ts' }));
    expect(screen.getAllByRole('tab').slice(5).map((t) => t.textContent)).toEqual(['src/app/main.ts', 'ui/app/main.ts']);
  });
});

describe('AuxPanel 文件 and file page', () => {
  it('文件 says the changed count and a changed file shows git\'s counts (catches a lost note or +/− meta)', async () => {
    const { user } = mount();
    await user.click(tab('文件'));
    expect(await screen.findByText('工作区 · 改动 1 个文件')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^src$/ }));
    expect(screen.getByRole('button', { name: /^src$/ })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: /^core$/ }));
    expect(screen.getByRole('button', { name: /task-machine\.ts/ })).toHaveTextContent('task-machine.ts+3 −1');
  });

  it('editing marks the tab dirty; 保存 sends the draft with its final newline against the read digest (catches a lost newline or revision)', async () => {
    const save = vi.fn(() => readyReply({}));
    const { user, host } = mount({ save });
    await openTm(user);
    await user.click(screen.getByRole('button', { name: '编辑' }));
    const box = screen.getByLabelText('编辑 task-machine.ts');
    await user.type(box, 'X');
    expect(screen.getByText('未保存的修改')).toBeInTheDocument();
    expect(screen.getByTitle('有未保存的修改')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(screen.getByText('已保存')).toBeInTheDocument());
    expect(host.calls.find((c) => c.route === 'files/save')?.input).toEqual({ path: TM, expectedRevision: 'd1', content: 'a\nB\nc\ndX\n' });
    expect(screen.queryByTitle('有未保存的修改')).toBeNull();
  });

  it('a stale save draws the conflict bar; 仍然保存 sends the disk\'s new digest (catches an overwrite against the old read)', async () => {
    const w: World = {};
    w.save = (input) => (input.expectedRevision === 'd1' ? { status: 'rejected', code: 'source_stale', reason: 'moved' } : readyReply({}));
    const { user, host } = mount(w);
    await openTm(user);
    await user.click(screen.getByRole('button', { name: '编辑' }));
    await user.type(screen.getByLabelText('编辑 task-machine.ts'), 'X');
    w.digest = 'd2';
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('文件在磁盘上改过了')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存' })).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(host.calls.filter((c) => c.route === 'files/read' && (c.input as { path: string }).path === TM).length).toBeGreaterThan(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    await user.click(screen.getByRole('button', { name: '仍然保存' }));
    await waitFor(() => expect(screen.getByText('已保存')).toBeInTheDocument());
    expect(host.calls.filter((c) => c.route === 'files/save').map((c) => (c.input as { expectedRevision: string }).expectedRevision)).toEqual(['d1', 'd2']);
  });

  it('a failed save writes its text by 保存 and keeps the draft (catches a swallowed failure)', async () => {
    const { user } = mount({ save: () => ({ status: 'rejected', code: 'unavailable', reason: 'x' }) });
    await openTm(user);
    await user.click(screen.getByRole('button', { name: '编辑' }));
    await user.type(screen.getByLabelText('编辑 task-machine.ts'), 'X');
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('暂时写不了，可以重试。');
    expect(screen.getByText('未保存的修改')).toBeInTheDocument();
  });

  it('Shift-click selects a range and quotes it; the bar says what is selected (catches a lost range or quote)', async () => {
    const { user, add } = mount();
    await user.click(await openTm(user));
    await user.keyboard('{Shift>}');
    await user.click(screen.getByRole('button', { name: '选中第 4 行；按住 Shift 再点一行，选中一段' }));
    await user.keyboard('{/Shift}');
    expect(screen.getByText('已选第 2–4 行')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '引用到草稿' }));
    expect(add).toHaveBeenCalledWith({ path: TM, a: 2, b: 4, snip: 'B', snap: false });
    expect(screen.getByText('点行号选中一行，按住 Shift 再点一行选中一段')).toBeInTheDocument();
  });

  it('a page without a draft (Decide, lead 12-01) draws no quote button on its file pages (catches a button that does nothing)', async () => {
    const { user } = mount({}, false);
    await user.click(await openTm(user));
    expect(screen.getByText('已选第 2 行')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /引用到草稿/ })).toBeNull();
  });
});

describe('AuxPanel 命令 and Diff', () => {
  it('without the grant the run button is off with its tip and sends nothing (catches a start the Host would refuse)', async () => {
    const { user, host } = mount({ allowed: false });
    await user.click(tab('命令'));
    expect(await screen.findByText('这个工作区没有开“跑命令”的授权：命令能看，不能在这里运行。')).toBeInTheDocument();
    const run = screen.getByRole('button', { name: '运行' });
    expect(run).toHaveAttribute('title', '这个工作区没有开“跑命令”的授权');
    await user.click(run);
    expect(host.calls.some((c) => c.route === 'commands/start')).toBe(false);
  });

  it('B12 a command line cut short keeps its whole text on hover', async () => {
    const { user } = mount({ allowed: true });
    await user.click(tab('命令'));
    expect(await screen.findByText('npm run typecheck')).toHaveAttribute('title', 'npm run typecheck');
  });

  it('运行 starts the check once and shows its ended handle and output (catches a lost handle or output)', async () => {
    const { user, host } = mount({ allowed: true });
    await user.click(tab('命令'));
    expect(await screen.findByText('npm run typecheck')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '运行' }));
    expect(await screen.findByText('已结束 · 退出码 0 · 用时 41 秒')).toBeInTheDocument();
    expect(screen.getByText('0 个错误')).toBeInTheDocument();
    expect(host.calls.filter((c) => c.route === 'commands/start')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: '隐藏输出' }));
    expect(screen.getByText('输出已隐藏，仍然保留（1 行）')).toBeInTheDocument();
  });

  it('Diff draws the first changed file\'s hunk and opens it as a file page (catches lost rows or 打开文件)', async () => {
    const { user } = mount();
    await user.click(tab('Diff'));
    expect(await screen.findByText('@@ -1,3 +1,4 @@')).toBeInTheDocument();
    expect(screen.getByText('Git（HEAD）↔ 工作区 · task-machine.ts · +3 −1')).toBeInTheDocument();
    const diff = screen.getByLabelText('逐行差异');
    expect([...diff.querySelectorAll('.is-del .t, .is-add .t')].map((n) => n.textContent)).toEqual(['b', 'B', 'd']);
    await user.click(screen.getByRole('button', { name: '打开文件' }));
    expect(tab('task-machine.ts')).toHaveAttribute('aria-selected', 'true');
  });
});
