/**
 * 请知悉, 问秘书, the right panel and the line on the Decide scene (Decide spec §9: E3D-6 D28/D31/D41/D44b/D43b,
 * E3D-7 N01/N02/N06, E3D-14 ⑤a, E3D-17 ⑤⑥, E3D-1 D04, Q7). Words and inputs are the old tests'.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cardButton, isOff, openDecide, sectionRows, settle } from './decide-scene.js';

const rowNamed = (text: string) => [...document.querySelectorAll<HTMLElement>('.dq .row')].find((row) => row.textContent?.includes(text))!;
const footButton = (name: string) => within(document.querySelector('.dc-foot') as HTMLElement).getByRole('button', { name });
const SUBMITTED = { 'requests/submit': () => ({ status: 'queued', requestRoot: { queryJobId: 'r1' }, round: { queryJobId: 'q1' } }),
  'requests/read': () => ({ status: 'ready', value: { requestRoot: { queryJobId: 'r1' }, rounds: [] } }) };

const confirmButton = (name: string) => within(screen.getByRole('alertdialog', { name: '确认全部标为已读' })).getByRole('button', { name });

describe('请知悉', () => {
  it('D28 a notice has no 标为已读 of its own; 全部标为已读（5 条） on the 请知悉 head asks first while files can still be recovered, then sends this page\'s token and positions with the Workspace pin once, and the notices go', async () => {
    const { user, sent, write } = await openDecide();
    await screen.findByRole('group', { name: '请知悉' }, { timeout: 5000 });
    await user.click(rowNamed('自动返工第 1 次'));
    expect(document.querySelector('section.decision .lvl')?.textContent).toBe('请知悉');
    expect(within(document.querySelector('section.decision') as HTMLElement).queryByRole('button', { name: /标为已读/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: '全部标为已读（5 条）' }));
    expect(screen.getByText(/还有 \d+ 个文件没恢复，标为已读后这里就看不到恢复入口了。/)).toBeTruthy();
    await user.click(confirmButton('取消'));
    expect(sent('decisions/notices/seen')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: '全部标为已读（5 条）' }));
    await user.click(confirmButton('全部标为已读'));
    await waitFor(() => expect(sent('decisions/notices/seen')).toHaveLength(1));
    const { input, meta } = write('decisions/notices/seen');
    expect(input.displayToken).toBe('scene-display-token');
    expect(Object.keys(input.seenThrough)).toEqual(['automatic_rework']);
    expect(meta.expected).toEqual([{ ref: { aggregateType: 'Workspace', projectId: 'ag2b-collab-project', workspaceId: 'ag2b-collab-workspace' }, revision: 1 }]);
    /* polish.md R4: a task id the page read (this Goal's) is written as its title; another Goal's task stays its id */
    await waitFor(() => expect(sectionRows('请知悉')).toEqual(['「Independent work ag2b-work」自动返工第 1 次（1/3）', '「s6a-cards-work-2」自动返工第 1 次（1/3）', '「Independent work ag2b-work」自动返工第 1 次（1/3）']));
  });

  it('N06 with a Goal filter 全部标为已读 is not drawn (the filtered page\'s token cannot mark, ruling 9)', async () => {
    await openDecide('/decide?goal=ag2b-goal');
    await screen.findByRole('group', { name: '请知悉' });
    expect(screen.queryByRole('button', { name: /全部标为已读/ })).toBeNull();
  });

  it('⑤a a reverted notice lists its files; 恢复 writes the one item and the row goes', async () => {
    const { user, sent } = await openDecide();
    await screen.findByRole('group', { name: '请知悉' });
    await user.click(rowNamed('被撤回'));
    /* polish 121-178 第 4 包: the notice's rows are in the pane's 详情 tab, opened with the card */
    const recover = await screen.findAllByRole('button', { name: /恢复/ });
    const before = recover.length;
    await user.click(screen.getAllByRole('button', { name: /恢复/ })[0]!);
    expect(screen.getByText('恢复这个文件')).toBeTruthy();
    await user.click(footButton('恢复'));
    await waitFor(() => expect(sent('knowledge/recover')).toHaveLength(1));
    expect(sent('knowledge/recover')[0]!.input).toEqual(expect.objectContaining({ noticeId: 'scene-notice-reverted' }));
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /^恢复/ }).length).toBeLessThan(before));
  });
});

describe('问秘书', () => {
  it('D31/D44b/D41 opens the composer quoting the card\'s Goal; a blank question sends nothing; 不问了 brings the card back', async () => {
    const { user, host } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await settle();
    const before = host.calls.length;
    await user.click(cardButton('问秘书'));
    expect(screen.getByText('引用：S6A goal one / 「Independent work ag2b-work」：自动返工已达上限（1/3）')).toBeTruthy();
    expect(screen.getByText('发给：秘书（主对话），也记在目标 1 的对话里')).toBeTruthy();
    expect(isOff(screen.getByRole('button', { name: '发送' }))).toBe(true);
    await user.click(screen.getByRole('button', { name: '发送' }));
    await user.click(screen.getByRole('button', { name: '不问了，回到决定卡' }));
    expect(document.querySelector('section.decision')).not.toBeNull();
    expect(host.calls.length).toBe(before);
  });

  it('D43b/D44a a card without a request round submits on the card\'s Goal, reads it, and the row shows the question', async () => {
    const { user, sent } = await openDecide('/decide', SUBMITTED);
    await screen.findByRole('group', { name: '要决定' });
    await user.click(cardButton('问秘书'));
    await user.type(screen.getByLabelText('问秘书'), '这两个目标能并行吗？');
    await user.click(screen.getByRole('button', { name: '发送' }));
    await waitFor(() => expect(sent('requests/read')).toHaveLength(1));
    expect(sent('requests/ask')).toHaveLength(0);
    expect(sent('requests/submit')[0]!.input).toEqual(expect.objectContaining({ goalId: 'ag2b-goal', text: '这两个目标能并行吗？' }));
    const talk = await screen.findByRole('group', { name: '关于这一条的问答' });
    expect(within(talk).getByText('这两个目标能并行吗？')).toBeTruthy();
    expect(within(talk).getByText('还在等答复。')).toBeTruthy();
  });
});

describe('the right panel and the line', () => {
  it('N01/⑤ a stop card\'s path shows its Task on 任务图', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(screen.getByRole('button', { name: '目标 1 / Independent work ag2b-work' }));
    expect(screen.getByRole('tab', { name: '任务图', hidden: true }).getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(document.querySelector('.panel .tr.is-sel, .panel .is-sel')).not.toBeNull());
  });

  it('N02/⑥ 在架构图里看 reads the architecture, switches the tab and lights the two Goals\' files', async () => {
    const { user, sent } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(rowNamed('与目标 1 冲突'));
    await user.click(cardButton('在架构图里看'));
    await waitFor(() => expect(sent('architecture/read').length).toBeGreaterThan(0));
    expect(await screen.findByText(/^两个目标都要改 \d+ 个文件/)).toBeTruthy();
  });

  it('a conflict counts the card’s files; one the architecture does not hold is a plain row 不在架构图里 (polish 121-178 package 3)', async () => {
    const moved = (_: unknown, reply: unknown) => JSON.parse(JSON.stringify(reply).replaceAll('src/ui/views.ts', 'docs/notes.md'));
    const { user } = await openDecide('/decide', { 'decisions/queue': moved });
    await screen.findByRole('group', { name: '要决定' });
    await user.click(rowNamed('与目标 1 冲突'));
    await user.click(cardButton('在架构图里看'));
    /* broken: the count is the files found on the map (1), or the file the map lacks goes unmentioned */
    expect(await screen.findByText('两个目标都要改 2 个文件，图上找到 1 个')).toBeTruthy();
    expect(document.querySelector('.qrow.is-plain')).toHaveTextContent('docs/notes.md不在架构图里');
  });

  it('D04/Q7 a work line opens with lines/read by its key; going back stops reading it', async () => {
    const { user, sent, router, host } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(within(document.querySelector('.rail') as HTMLElement).getByRole('button', { name: /Independent work ag2b-work/ }));
    await waitFor(() => expect(sent('lines/read').length).toBeGreaterThan(0));
    expect(sent('lines/read')[0]!.input).toEqual(expect.objectContaining({ key: expect.objectContaining({ sessionId: expect.stringMatching(/^session-551d/) }) }));
    expect(router.state.location.search).toContain('lineSession=session-551d');
    await user.click(await screen.findByRole('button', { name: /回到需要你决定/ }));
    expect(await screen.findByRole('group', { name: '要决定' })).toBeTruthy();
    await settle();
    const reads = sent('lines/read').length;
    const queues = sent('decisions/queue').length;
    host.stream.emit({ name: 'change', id: 'c0000000200', data: { projectId: 'ag2b-collab-project', kinds: ['sessions', 'other'] } });
    await waitFor(() => expect(sent('decisions/queue').length).toBeGreaterThan(queues));
    await settle();
    expect(sent('lines/read')).toHaveLength(reads);
  });
});
