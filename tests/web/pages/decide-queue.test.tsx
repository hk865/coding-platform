/**
 * The Decide queue, its tabs and the Goal filter (Decide spec §9: E3D-1 D01-D04, E3D-2 D09-D17/Q2/Q2b/D11/D45,
 * Q-decide-unreadable-page D9; rulings 4 and 10). Expected words are the old tests' and the board's.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openDecide, sectionRows, settle, type Extra } from './decide-scene.js';

const GOAL_2 = 's6a-goal-2';
const goalOf = (entry: { subject?: { goalRef?: { goalId?: string } } }) => entry.subject?.goalRef?.goalId;
/** A Host that answers the filter: only the Goal's cards and notices. */
const filtered: Extra = {
  'decisions/queue': (input, reply) => {
    const goal = input?.goalRef?.goalId;
    if (goal === undefined) return reply;
    const value = structuredClone((reply as { value: any }).value);
    value.waitingAnswer = value.waitingAnswer.filter((card: any) => goalOf(card) === goal);
    value.notices = value.notices.filter((notice: any) => goalOf(notice) === goal);
    return { status: 'ready', value };
  },
};
const lastQueueInput = (sent: (route: string) => Array<{ input: unknown }>) => sent('decisions/queue').at(-1)!.input as { goalRef?: { goalId: string }; sections: string[]; workspace: unknown };
/** 3a-2/WI-11: a Host with two projects, an empty one first (the G6 Host had 13). */
const twoProjects: Extra = {
  ...filtered,
  bootstrap: (_input, reply) => ({ ...(reply as object),
    workspaces: [{ scope: { projectId: 'placeholder', workspaceId: 'placeholder' }, name: 'placeholder', workspaceRevision: 1 }, ...(reply as { workspaces: unknown[] }).workspaces] }),
  'goals/read': (input, reply) => (input?.projectId === 'placeholder' ? { status: 'rejected', code: 'not_found', reason: 'not here' } : reply),
};
const rail = () => within(document.querySelector('.rail') as HTMLElement);
const cardTitle = () => document.querySelector('section.decision .dc-title')?.textContent;

describe('the queue', () => {
  it('D01 需要你决定 counts the waiting cards and opens the first; the row is the page itself', async () => {
    const { user } = await openDecide();
    const inbox = await screen.findByRole('button', { name: /需要你决定\s*10/ }, { timeout: 5000 });
    await user.click(inbox);
    expect(cardTitle()).toBe('「Independent work ag2b-work」：自动返工已达上限（1/3）');
    expect(inbox.getAttribute('aria-current')).toBe('page');
  });

  it('D02 the automatic reworks are 请知悉 rows, the first by its summary, never 要决定', async () => {
    await openDecide();
    await screen.findByRole('group', { name: '请知悉' });
    expect(sectionRows('请知悉')[0]).toBe('「Independent work ag2b-work」自动返工第 1 次（1/3）'); // polish.md R4: the task by its title (was its id)
    expect(sectionRows('要决定')).not.toContain('「Independent work ag2b-work」自动返工第 1 次（1/3）');
  });

  it('D03 a Goal row filters the queue to that Goal; the filter bar names it', async () => {
    const { user, sent } = await openDecide('/decide', filtered);
    await user.click(await screen.findByRole('button', { name: /S6A goal two/ }));
    await waitFor(() => expect(sectionRows('请知悉')).toHaveLength(1));
    expect(lastQueueInput(sent).goalRef?.goalId).toBe(GOAL_2);
    expect(document.querySelector('.dq-filter')?.textContent).toBe('只看目标 2：S6A goal two');
    expect(document.querySelector('.head-sub')?.textContent).toBe('目标 2 · S6A goal two');
  });

  it('Q10 the first read never says there is nothing to handle while it is on its way', async () => {
    const { host } = await openDecide('/decide', { 'decisions/queue': () => undefined });
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('重试');
    expect(screen.queryByText(/现在没有需要你处理的事/)).toBeNull();
    expect(host.calls.some((call) => call.route === 'decisions/queue')).toBe(true);
  });

  it('D9 a source that could not be read is named and the page is not called empty', async () => {
    const unreadable: Extra = { 'decisions/queue': (_input, reply) => {
      const value = structuredClone((reply as { value: any }).value);
      Object.assign(value, { waitingAnswer: [], notices: [], capabilities: [{ source: 'candidate', availability: 'read_failed' }] });
      return { status: 'ready', value };
    } };
    await openDecide('/decide', unreadable);
    expect(await screen.findByText('暂时读不到：计划候选。其余照常显示。')).toBeTruthy();
    expect(screen.queryByText(/现在没有需要你处理的事/)).toBeNull();
  });
});

describe('tabs, the filter and the address', () => {
  it('D09/D10 待处理 is selected; 已处理 lists the answered cards and reads an answer body only on 看答复', async () => {
    const { user, sent } = await openDecide();
    expect((await screen.findByRole('tab', { name: '待处理' })).getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getByRole('tab', { name: /已处理/ }));
    await screen.findByRole('group', { name: '已处理' });
    expect(lastQueueInput(sent).sections).toEqual(['answered_pending_application', 'history']);
    expect(document.querySelector('section.decision [role="radio"]')).toBeNull();
    const withBody = [...document.querySelectorAll<HTMLElement>('.dq .row')];
    for (const row of withBody) {
      await user.click(row);
      if (screen.queryByRole('button', { name: '看答复' }) !== null) break;
    }
    expect(sent('materials/open')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: '看答复' }));
    await waitFor(() => expect(sent('materials/open')).toHaveLength(1));
  });

  it('Q2 ?goal= draws the filter; clearing it reads every Goal', async () => {
    const { user, sent } = await openDecide('/decide?goal=ag2b-goal', filtered);
    await screen.findByRole('group', { name: '要决定' });
    expect(document.querySelector('.head-sub')?.textContent).toBe('目标 1 · S6A goal one');
    expect(lastQueueInput(sent).goalRef?.goalId).toBe('ag2b-goal');
    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    await waitFor(() => expect(document.querySelector('.head-sub')?.textContent).toBe('全部目标'));
    expect(document.querySelector('.dq-filter')).toBeNull();
    await waitFor(() => expect(lastQueueInput(sent).goalRef).toBeUndefined());
  });

  it('Q2b ?goal= lights its Goal row; a click on it shows every Goal on the same tab', async () => {
    const { user, sent } = await openDecide('/decide?goal=ag2b-goal&tab=done', filtered);
    await screen.findByRole('group', { name: '已答复、待落实' });
    const row = within(document.querySelector('.rail') as HTMLElement).getByRole('button', { name: /^1S6A goal one/ });
    expect(row.className).toContain('is-on');
    await user.click(row);
    await waitFor(() => expect(document.querySelector('.head-sub')?.textContent).toBe('全部目标'));
    await waitFor(() => expect(lastQueueInput(sent)).toEqual(expect.objectContaining({ sections: ['answered_pending_application', 'history'] })));
    expect(lastQueueInput(sent).goalRef).toBeUndefined();
    expect(screen.getByRole('tab', { name: /已处理/ }).getAttribute('aria-selected')).toBe('true');
  });

  it.each([
    ['清除筛选', () => screen.getByRole('button', { name: '清除筛选' })],
    ['the filter bar’s ×', () => screen.getByRole('button', { name: '看全部目标' })],
    ['the rail’s own Goal row', () => rail().getByRole('button', { name: /^1S6A goal one/ })],
    ['the rail’s 需要你决定', () => rail().getByRole('button', { name: /需要你决定/ })],
    ['the rail’s 请知悉', () => rail().getByRole('button', { name: /请知悉/ })],
  ])('3a-2/WI-11 %s shows every Goal of the filtered Goal’s own project, on a Host with two', async (_name, control) => {
    const { user, sent, router } = await openDecide('/decide?goal=ag2b-goal', twoProjects);
    await screen.findByRole('group', { name: '要决定' });
    await user.click(control());
    await waitFor(() => expect(document.querySelector('.head-sub')?.textContent).toBe('全部目标'));
    await waitFor(() => expect(lastQueueInput(sent).goalRef).toBeUndefined());
    expect(lastQueueInput(sent).workspace).toEqual({ projectId: 'ag2b-collab-project', workspaceId: 'ag2b-collab-workspace' });
    expect(new URLSearchParams(router.state.location.search).get('goal')).toBe('ag2b-goal');
  });

  it('ruling 4: the card in the address opens; a card no longer there falls back to the first', async () => {
    const first = await openDecide('/decide?card=scene-wait-for-earlier-goal');
    await screen.findByRole('group', { name: '要决定' });
    await waitFor(() => expect(cardTitle()).toBe('目标 2 与目标 1 冲突'));
    first.unmount();
    const { router } = await openDecide('/decide?card=gone');
    await waitFor(() => expect(cardTitle()).toBe('「Independent work ag2b-work」：自动返工已达上限（1/3）'));
    expect(router.state.location.search).toContain('card=gone');
  });

  it('D16 下一条 in a hidden panel walks the cards and reads nothing', async () => {
    const { user, host } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(screen.getAllByRole('button', { name: '显示或隐藏右栏' })[0]!);
    expect(document.querySelector('.kit')?.className).toContain('no-panel');
    await settle();
    const before = host.calls.length;
    const seen = [document.querySelector('.dc-head .pos')?.textContent];
    for (let i = 0; i < 3; i += 1) {
      await user.click(within(document.querySelector('.dc-head') as HTMLElement).getByRole('button', { name: '下一条' }));
      seen.push(document.querySelector('.dc-head .pos')?.textContent);
    }
    expect(seen).toEqual(['1 / 10', '2 / 10', '3 / 10', '4 / 10']);
    await settle();
    expect(host.calls.slice(before).filter((call) => !call.route.startsWith('knowledge/'))).toEqual([]);
  });

  it('D17 稍后处理 closes the card and keeps the row', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    const rows = sectionRows('要决定').length;
    await user.click(screen.getByRole('button', { name: '稍后处理' }));
    expect(document.querySelector('section.decision')).toBeNull();
    expect(sectionRows('要决定')).toHaveLength(rows);
    expect(screen.getByText('选一条，决定卡会出现在这里；每张卡都可以先问秘书。')).toBeTruthy();
  });

  it('D11/D45 返回工作台 goes to the shown Goal\'s main conversation; the secretary row is a link there', async () => {
    await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    expect(screen.getByRole('link', { name: /返回工作台/ }).getAttribute('href')).toBe('/main?goal=ag2b-goal');
    const secretary = screen.getByRole('link', { name: '秘书（主对话）' });
    expect(secretary.getAttribute('href')).toMatch(/^\/main\b/);
  });
});
