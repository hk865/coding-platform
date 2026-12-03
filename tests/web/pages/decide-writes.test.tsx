/**
 * The Decide card's writes on the Decide scene (Decide spec §9: E3D-4 D22/D24/D26/D30/D30b/D34, E3D-5 D20,
 * E3D-16-stop-card ②, GAPA1 T1/T2/T5, GAPB-5 B5-1, A3 T1). The card is the scene's first stop card (Task ag2b-work, Run
 * 3dfcce3b, pins Goal:2 Run:5 Task:0), the Goal interruption, the conflict, the two candidates and the approved
 * dispatch; inputs and pins are the old tests'.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cardButton, isOff, openDecide, type Extra } from './decide-scene.js';

const RUN = { aggregateType: 'Run', projectId: 'ag2b-collab-project', goalId: 'ag2b-goal', runId: '3dfcce3b-64aa-41f6-a156-ad09250750a5' };
const GOAL = { aggregateType: 'Goal', projectId: 'ag2b-collab-project', goalId: 'ag2b-goal' };
const committed = (value: unknown = {}) => () => ({ status: 'committed', value });
const writes: Extra = {
  'tasks/requeue': committed({ kind: 'requeued' }),
  'workflow/driver-start': () => ({ status: 'ready', value: {} }),
  'plans/propose': committed({ ref: { aggregateType: 'PlanProposal', proposalId: 'p1' }, revision: 1, issues: [] }),
  'plans/apply': committed(),
};
const rowNamed = (text: string, index = 0) => [...document.querySelectorAll<HTMLElement>('.dq .row')].filter((row) => row.textContent?.includes(text))[index]!;
const stepConfirm = (name: string) => within(document.querySelector('.dc-foot') as HTMLElement).getByRole('button', { name });

describe('the stop card', () => {
  it('D34/D22 重新入队: no reason keeps the confirm off; then it sends the Task, the Run and the Goal and Run pins', async () => {
    const { user, sent, write } = await openDecide('/decide', writes);
    await screen.findByRole('group', { name: '要决定' });
    await user.click(cardButton('重新入队'));
    expect(isOff(stepConfirm('确认重新入队'))).toBe(true);
    await user.click(stepConfirm('确认重新入队'));
    expect(sent('tasks/requeue')).toHaveLength(0);
    await user.type(screen.getByLabelText(/原因/), '先看 lint');
    await user.click(stepConfirm('确认重新入队'));
    await waitFor(() => expect(sent('tasks/requeue')).toHaveLength(1));
    const { input, meta } = write('tasks/requeue');
    expect(input.taskRef).toEqual({ projectId: 'ag2b-collab-project', goalId: 'ag2b-goal', taskId: 'ag2b-work' });
    expect(input.afterRunRef).toEqual(RUN);
    expect(input.reason).toBe('先看 lint');
    expect(input.budget).toBeUndefined();
    expect(meta.expected.map((pin: { ref: { aggregateType: string } }) => pin.ref.aggregateType)).toEqual(['Goal', 'Run']);
    await waitFor(() => expect(document.querySelector('.dc-step')).toBeNull());
  });

  it('T5/D26/② the box\'s words prefill 附上说明; a refused reverify keeps the step with its reason, a retry goes through', async () => {
    const { user, sent, write } = await openDecide('/decide', writes);
    await screen.findByRole('group', { name: '要决定' });
    await user.type(screen.getByLabelText('你的话（可选）'), '报告改到 reports/');
    await user.click(cardButton('附上说明作为新依据'));
    expect((screen.getByLabelText('说明') as HTMLTextAreaElement).value).toBe('报告改到 reports/');
    await user.click(stepConfirm('附上说明并重新检查'));
    await waitFor(() => expect(sent('verification/reverify')).toHaveLength(1));
    const { input, meta } = write('verification/reverify');
    expect(input.note).toBe('报告改到 reports/');
    expect(meta.expected).toEqual([{ ref: input.predecessorRoundRef, revision: expect.any(Number) }]);
    expect(await within(document.querySelector('.dc-step') as HTMLElement).findByText(/./, { selector: '.tx-failed' })).toBeTruthy();
    await user.click(stepConfirm('附上说明并重新检查'));
    await waitFor(() => expect(sent('verification/reverify')).toHaveLength(2));
    await waitFor(() => expect(document.querySelector('.dc-step')).toBeNull());
  });

  it('D20 延后任务 proposes the next plan with the Task deferred and adopts it, both pinned to the Goal', async () => {
    const { user, sent, write } = await openDecide('/decide', writes);
    await screen.findByRole('group', { name: '要决定' });
    await user.click(cardButton('延后任务'));
    await user.click(stepConfirm('延后任务'));
    await waitFor(() => expect(sent('plans/apply')).toHaveLength(1));
    const propose = write('plans/propose');
    expect(propose.input.goalRef).toEqual(GOAL);
    expect(propose.input.reason).toEqual({ text: '延后任务', sources: [], affectedTaskIds: ['ag2b-work'] });
    expect(JSON.stringify(propose.input.draft)).toContain('"disposition":"deferred"');
    expect(propose.meta.expected).toEqual([{ ref: GOAL, revision: 2 }]);
    expect(write('plans/apply').input.proposalRef).toEqual({ aggregateType: 'PlanProposal', proposalId: 'p1' });
  });

  it('D24 继续 on the Goal interruption starts the Goal\'s driver, not a requeue', async () => {
    const { user, sent, write } = await openDecide('/decide', writes);
    await screen.findByRole('group', { name: '要决定' });
    await user.click(rowNamed('需要你决定'));
    await user.click(cardButton('继续'));
    await waitFor(() => expect(sent('workflow/driver-start')).toHaveLength(1));
    const body = sent('workflow/driver-start')[0]!.input as { advance: { kind: string; goalRef: unknown } };
    expect(body.advance.kind).toBe('select_work');
    expect(body.advance.goalRef).toEqual(GOAL);
    expect(sent('tasks/requeue')).toHaveLength(0);
  });
});

describe('answers', () => {
  it('D30b/D30/B5-1 the conflict waits for an option, answers with the conflict selection and pins, and 重试落实 replays it', async () => {
    const { user, sent, write } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(rowNamed('与目标 1 冲突'));
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    expect(isOff(cardButton('确定'))).toBe(true);
    await user.click(cardButton('确定'));
    expect(sent('decisions/answer')).toHaveLength(0);
    await user.click(radios[0]!);
    expect(sent('decisions/answer')).toHaveLength(0);
    await user.click(cardButton('确定'));
    await waitFor(() => expect(sent('decisions/answer')).toHaveLength(1));
    const first = write('decisions/answer');
    expect(first.input.selection.kind).toBe('conflict_wait');
    expect(first.input.text).toBe('');
    expect(first.input.annotations).toEqual([]);
    expect(first.meta.expected.map((pin: { ref: { aggregateType: string } }) => pin.ref.aggregateType)).toEqual(['Goal', 'Goal', 'PlanRevision', 'PlanRevision']);
    expect(await screen.findByText('已答复，落实没记上。')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /已处理/ }).getAttribute('aria-selected')).toBe('true');
    await user.click(cardButton('重试落实'));
    await waitFor(() => expect(sent('decisions/answer')).toHaveLength(2));
    expect(write('decisions/answer', 1)).toEqual(first);
    /* wave-2 B10: the hand-over to 已处理 leaves no focus for a card the mouse opens later */
    await user.click(screen.getByRole('tab', { name: /^待处理/ }));
    await waitFor(() => expect(document.querySelector('section.decision')).not.toBeNull());
    expect(screen.getByRole('tab', { name: /^待处理/ })).toHaveFocus();
  });

  it('GAPA1 T1/T2 采用 applies the live candidate with its proposal and the Goal pin; the stale one is off and 放弃 asks first', async () => {
    const { user, sent, write } = await openDecide();
    await screen.findByRole('group', { name: '要决定' });
    await user.click(rowNamed('改计划', 1));
    expect(isOff(cardButton('采用'))).toBe(true);
    await user.click(cardButton('放弃'));
    expect(screen.getByText('放弃候选')).toBeTruthy();
    expect(sent('plans/abandon')).toHaveLength(0);
    await user.click(rowNamed('改计划', 0));
    await user.click(cardButton('采用'));
    await waitFor(() => expect(sent('plans/apply').length).toBeGreaterThan(0));
    const apply = write('plans/apply');
    expect(apply.input.proposalRef.proposalId).toBe('scene-check-reports-candidate');
    expect(apply.meta.expected).toEqual([{ ref: GOAL, revision: 2 }]);
  });

  it('A3 T1 approving a dispatch release offers 以后这类都这样吗 and saves a Goal rule', async () => {
    const { user, sent, write } = await openDecide('/decide', {}, 'rule-ask');
    await screen.findByRole('group', { name: '要决定' });
    const release = [...document.querySelectorAll<HTMLElement>('.dq .row')][0]!;
    await user.click(release);
    await user.click(within(screen.getByRole('radiogroup', { name: '选一个处理办法' })).getByRole('radio', { name: /批准/ }));
    await user.click(cardButton('确定'));
    expect(await screen.findByText('以后这类都这样吗')).toBeTruthy();
    await user.click(stepConfirm('存成规则'));
    await waitFor(() => expect(sent('autonomy-rules/create')).toHaveLength(1));
    expect(write('autonomy-rules/create').input.scope).toEqual([{ kind: 'goal', goalRef: GOAL }]);
  });
});
