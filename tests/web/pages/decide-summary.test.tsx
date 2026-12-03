/**
 * 需要你决定 as a list of summaries (polish 121-178 第 4 包: 3a-3, 3a-4, 3a-7, 3a-8, 3a-9) on the Decide scene: a row says
 * what happened and why you, a Goal only as 目标 n; 请知悉 folds by Goal and Task; the conflict card explains its three
 * options; the list walks by keyboard. Expected words are the rulings' and the reused sentences' (goalCauseSentenceOf,
 * askRef, the Goals page's conflict options), hand-filled with the scene's names.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cardButton, openDecide, type Extra } from './decide-scene.js';

const WORK = '「Independent work ag2b-work」';
const PROPOSAL = { aggregateType: 'PlanProposal', projectId: 'ag2b-collab-project', workspaceId: 'ag2b-collab-workspace',
  proposalId: 'scene-check-reports-candidate' };
const GOAL = { aggregateType: 'Goal', projectId: 'ag2b-collab-project', goalId: 'ag2b-goal' };
const SUBJECT = { kind: 'goal', goalRef: GOAL };
const MESSAGE = { aggregateType: 'SessionMessage', messageId: 'session-message-scene-member', projectId: 'ag2b-collab-project',
  workspaceId: 'ag2b-collab-workspace' };
const notice = (itemKey: string, category: string, summary: string) => ({ itemKey, category, subject: SUBJECT, summary, objects: [],
  rework: null, position: { kind: 'commit', cursor: 'c0000000009', itemKey } });
/** The Goal waits on the live candidate (`change_pending`), the adviser explains the stop of ag2b-work, a member writes. */
const MORE: Extra = {
  'decisions/queue': (input, reply) => {
    if (input?.sections?.includes('history')) return reply;
    const value = structuredClone((reply as { value: any }).value);
    const key = JSON.stringify({ affected: [{ ref: PROPOSAL, revision: 2 }], code: 'change_pending', goalRef: GOAL, kind: 'goal_cause' });
    value.waitingAnswer.push({ cardKey: key, source: { kind: 'goal_cause', key, subject: SUBJECT, pins: [{ ref: GOAL, revision: 2 }, { ref: PROPOSAL, revision: 2 }] },
      subject: SUBJECT, state: 'waiting_answer', requestRef: null, objects: [], options: [], answer: null, application: null, openedAt: null,
      taskRef: null, runRef: null, readOnly: false, actions: ['answer'] });
    value.notices.push(notice('deviation-notice:ag2b-goal:ag2b-work:stop:1', 'plan_notice', 'departure for task ag2b-work at plan revision 1 (stop)\n'
      + 'usage: 1200; growth: 300\nchanged files: 1 definite (src/a.js), 0 possible; lines: at least 3 (added 3, deleted 0)\n'
      + 'taskbook: plan revision 1, task ag2b-work\nstop cause: no_new_basis · 参谋不改计划 · **检查写错了**，等你采用候选。'),
    notice('member_notice:' + JSON.stringify(MESSAGE), 'member_notice', '你有一条新通知'));
    return { status: 'ready', value };
  },
  'messages/body': (input) => (input?.messageRef?.messageId === MESSAGE.messageId
    ? { status: 'ready', value: { messageRef: MESSAGE, part: 'message', text: '- **ag2b-work** 的检查改好了\n- 其余照旧', usage: 'message' } } : undefined),
};

/** A queue section's rows as drawn: [first line, second line]. */
const rowsOf = (name: string) => [...within(screen.getByRole('group', { name })).getAllByRole('button')]
  .filter((row) => row.classList.contains('row'))
  .map((row) => [row.querySelector('.row-name')!.textContent, row.querySelector('.row-sub')?.textContent ?? '']);

describe('3a-3 a 要决定 row is its summary', () => {
  it('says what happened (the cause sentence, the candidate’s change, both Goals of a conflict) and why you with the card’s own next step', async () => {
    await openDecide();
    /* the file's first page load compiles the page (the same wait as decide-detail's first) */
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    const why = '检查未通过 · 重新入队被拒：没有新依据 · ';
    await waitFor(() => expect(rowsOf('要决定')).toEqual([
      [WORK + '：自动返工已达上限（1/3）', why + '建议：附上说明作为新依据'],
      /* its next step is off while no check covers the requirement: the line says only why (wave-2 W6) */
      [WORK + '：没有新依据，自动返工已停止', '检查未通过 · 重新入队被拒：没有新依据'],
      [WORK + '有一步不知道做完没有，等核对', why + '建议：附上说明作为新依据'],
      [WORK + '：预算耗尽', why + '建议：附上说明作为新依据'],
      ['改架构：会改回 .workbench/modules/core.json 等 3 个文件', ''],
      ['节点审核', ''],
      ['改计划：新的一版 1 个任务', '建议：采用'],
      ['改计划：新的一版 1 个任务', ''],
      ['需要你决定', '建议：继续'],
      ['目标 2 与目标 1 冲突', '都要改 src/app/core-routes.ts 等 2 个文件'],
    ]));
    /* the Goal is a small 目标 n beside the time, its name in the hover; the first line never carries it */
    const tag = document.querySelector('.dq .row .row-tag')!;
    expect([tag.textContent, tag.getAttribute('title')]).toEqual(['目标 1', '目标 1 · S6A goal one']);
  });

  it('a change_pending card is the candidate it points at: one row that says the Goal waits on it; the counts stay the Host’s', async () => {
    const { user } = await openDecide('/decide', MORE);
    await screen.findByRole('group', { name: '要决定' });
    await waitFor(() => expect(rowsOf('要决定').filter(([name]) => name === '改计划：新的一版 1 个任务').map(([, sub]) => sub))
      .toEqual(['目标因此暂停 · 建议：采用', '']));
    expect(rowsOf('要决定').some(([name]) => name === '有一份计划改动等你决定')).toBe(false);
    expect(screen.getByRole('button', { name: /需要你决定\s*10/ })).toBeTruthy();
    /* the stop the adviser explains carries its words in the card's 参谋的说明 */
    await user.click(screen.getAllByRole('button', { name: new RegExp('^' + WORK + '：没有新依据') })[0]!);
    const detail = await screen.findByRole('region', { name: '决定卡详情', hidden: true });
    expect(within(within(detail).getByRole('region', { name: '参谋的说明' })).getByText('检查写错了').tagName).toBe('STRONG');
    /* wave-2 B13: its one row is named as the section, so the row draws no label of its own */
    expect(within(detail).getByRole('region', { name: '参谋的说明' }).querySelector('dt')).toBeNull();
  });
});

describe('wave-2 B7/B8 a release row', () => {
  it('says what is asked, verb first, and the requester’s reason', async () => {
    await openDecide('/decide', {}, 'rule-ask');
    await waitFor(() => expect(rowsOf('要决定')[0]).toEqual(['请求派活' + WORK, '检查报告已经到齐，可以派人核对。']));
  });
});

describe('3a-4/3a-7 请知悉 by Goal and Task', () => {
  it('folds a Task’s notices into one row by kind; opening it lists them; a member notice reads its message’s first line', async () => {
    const { user } = await openDecide('/decide', MORE);
    const notices = await screen.findByRole('group', { name: '请知悉' });
    /* the scene's notices: Goal 1 has a rework of ag2b-work and of s6a-cards-work-2 (another Goal's task, named by its
       id), Goal 2 a rework of ag2b-work, the project its two knowledge notices */
    await waitFor(() => expect(rowsOf('请知悉').map(([name]) => name)).toEqual([
      WORK + ' · 自动返工 1 次 · 偏差 1 次',
      '「s6a-cards-work-2」自动返工第 1 次（1/3）',
      'ag2b-work 的检查改好了',
      WORK + '自动返工第 1 次（1/3）',
      '架构图和注记被撤回了 2 处',
      '知识文件有 2 处问题：.workbench/modules/core.json、.workbench/architecture.json',
    ]));
    expect([...notices.querySelectorAll('.dq-goal')].map((head) => head.textContent)).toEqual(
      ['目标 1 · S6A goal one', '目标 2 · S6A goal two', '项目']);
    const group = screen.getByRole('button', { name: WORK + ' · 自动返工 1 次 · 偏差 1 次' });
    expect(group.getAttribute('aria-expanded')).toBe('false');
    await user.click(group);
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(rowsOf('请知悉').slice(1, 3)).toEqual([[WORK + '自动返工第 1 次（1/3）', ''], [WORK + '停下：没有新依据', '参谋不改计划']]);
  });
});

describe('3a-8 the conflict card', () => {
  it('is titled with both Goals and each option says what it does', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(screen.getByRole('button', { name: /^目标 2 与目标 1 冲突/ }));
    expect(document.querySelector('section.decision .dc-title')?.textContent).toBe('目标 2 与目标 1 冲突');
    const hows: string[] = [];
    for (const radio of within(screen.getByRole('radiogroup', { name: '怎么处理冲突' })).getAllByRole('radio')) {
      await user.click(radio);
      hows.push(document.querySelector('section.decision .opt.is-on .opt-how')!.textContent!);
    }
    expect(hows).toEqual(['先只做方案，等另一个目标完成再开始执行。', '把后面的目标调到前面，先改重叠的文件。',
      '两个目标同时进行；同一个文件同一时间只让一条工作线改。']);
  });
});

describe('3a-9 the keyboard', () => {
  it('↑/↓ move in the list without opening; Enter opens and the card takes the focus; Esc goes back to the row; 下一条 focuses the next card', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    const row = (name: RegExp) => screen.getByRole('button', { name });
    const first = row(new RegExp('^' + WORK + '：自动返工已达上限'));
    expect(first.tabIndex).toBe(0);
    first.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const third = row(new RegExp('^' + WORK + '有一步'));
    expect(document.activeElement).toBe(third);
    expect(document.querySelector('section.decision .dc-title')?.textContent).toBe(WORK + '：自动返工已达上限（1/3）');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('section.decision')));
    expect(document.querySelector('section.decision .dc-title')?.textContent).toBe(WORK + '有一步不知道做完没有，等核对');
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(row(new RegExp('^' + WORK + '有一步')));
    await user.click(within(document.querySelector('.dc-head') as HTMLElement).getByRole('button', { name: '下一条' }));
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('section.decision')));
    expect(cardButton('问秘书')).toBeTruthy();
    expect(document.querySelector('section.decision .dc-title')?.textContent).toBe(WORK + '：预算耗尽');
  });

  it.each([[{ isComposing: true }], [{ keyCode: 229 }]])('wave-2 B11: Esc while an input method composes (%o) stays in the card’s box', async (composing) => {
    await openDecide();
    const box = await screen.findByLabelText('你的话（可选）');
    box.focus();
    fireEvent.keyDown(box, { key: 'Escape', ...composing });
    expect(box).toHaveFocus();
  });
});
