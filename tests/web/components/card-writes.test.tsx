/**
 * The card writes (`DecisionCard/actions.ts`) against a scene Host: what a click sends, and the sentence a refusal
 * shows. Inputs and pins as `boot.ts` sent them (:919-937 answer, :1014-1068 ask, :1121-1158 node writes, :1741-1767
 * candidate, :2033-2052 seen); sentences as the old failure tests expect them (E3D-17-write-failures,
 * GAPA1-candidate-card, NRU-node-review).
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, onTestFinished } from 'vitest';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import {
  CardWriteError, useAnswerCard, useAskCard, useCandidateWrite, useMarkSeen, useNodeReviewWrite, type NodeWriteInput,
} from '../../../src/web/components/DecisionCard/index.js';
import type { DecisionCardV1 } from '../../../src/web/view-model/decide.js';
import { sceneHost } from '../helpers/scene-host.js';

const scope = { projectId: 'p1', workspaceId: 'w1' };
const goalPin = { ref: { aggregateType: 'Goal', projectId: 'p1', goalId: 'g1' }, revision: 4 };
const proposalPin = { ref: { aggregateType: 'PlanProposal', projectId: 'p1', proposalId: 'pp1' }, revision: 2 };
const refused = (code: string, reason = '') => ({ status: 'rejected', code, reason });
/** The sentence of a run that failed (the run's own answer; the hook's `failed` follows it a tick later). */
const failure = (outcome: { ok: boolean; error?: Error }) => (outcome.ok ? null : outcome.error?.message);

function cardOf(kind: DecisionCardV1['source']['kind'], over: Partial<DecisionCardV1> = {}): DecisionCardV1 {
  const subject: DecisionCardV1['subject'] = { kind: 'goal', goalRef: { aggregateType: 'Goal', projectId: 'p1', goalId: 'g1' } };
  return {
    cardKey: 'card-1', source: { kind, key: 'k1', subject, pins: [goalPin, proposalPin] as DecisionCardV1['source']['pins'] },
    state: 'waiting_answer', subject, requestRef: null, objects: [], options: [], answer: null, application: null,
    openedAt: null, taskRef: null, runRef: null, readOnly: false, actions: [], ...over,
  };
}

/** One write hook on a scene Host; `reply` answers each call (a throw is a dropped connection). */
function hookOn<T>(hook: () => T, reply: (route: string) => unknown) {
  const host = sceneHost({ reply });
  const runtime = host.runtime();
  onTestFinished(() => { runtime.hub.stop(); runtime.queryClient.clear(); });
  const { result } = renderHook(hook, { wrapper: ({ children }: { children: ReactNode }) => <ApiProvider runtime={runtime}>{children}</ApiProvider> });
  return { host, result, sent: (at: number) => host.calls[at]!.input as { input: unknown; meta: { requestId: string; expected: unknown } } };
}

describe('答卡', () => {
  it('sends the source, the option, the words and the card\'s pins; a `ready` answer with a committed receipt is a success', async () => {
    const { result, host, sent } = hookOn(useAnswerCard, () => ({ status: 'ready', value: { answer: { status: 'committed' } } }));
    const card = cardOf('message');
    const outcome = await act(() => result.current.run({ scope, card, optionId: 'approve', text: '可以' }));
    expect(outcome).toEqual({ ok: true, value: null });
    expect(host.calls[0]!.route).toBe('decisions/answer');
    expect(sent(0)).toMatchObject({ input: { source: card.source, selection: { kind: 'option', optionId: 'approve' }, text: '可以', annotations: [] },
      meta: { expected: [goalPin, proposalPin] } });
  });

  it('words alone answer `other`; an unrecorded application hands back the same request, whose replay fails as a plain write', async () => {
    const replies: unknown[] = [{ status: 'committed', value: { state: 'application_not_recorded' } }, refused('unavailable')];
    const { result, sent } = hookOn(useAnswerCard, () => replies.shift());
    const first = await act(() => result.current.run({ scope, card: cardOf('message'), optionId: null, text: '先停' }));
    expect(sent(0)).toMatchObject({ input: { selection: { kind: 'other' } } });
    if (!first.ok || first.value === null) throw new Error('expected a pending application');
    expect(first.value.state).toBe('application_not_recorded');
    const again = await act(() => result.current.run(first.value!.replay));
    expect(sent(1)).toEqual(sent(0));
    expect(failure(again)).toBe('暂时写不了，可以重试。');
  });

  it.each([
    [refused('revision_conflict'), '这张卡依据的事实刚变过，等页面刷新后再看一次。'],
    [refused('invalid', 'the selection names neither a stored option nor the explicit other selection'), '这张卡要选一项；只想说话，点‘问秘书’'],
    [refused('forbidden'), '这次写入没有被允许。'],
  ])('a refusal %o reads “%s” (catches the raw Host words on the card)', async (reply, text) => {
    const { result } = hookOn(useAnswerCard, () => reply);
    await act(() => result.current.run({ scope, card: cardOf('message'), optionId: 'approve' }));
    await waitFor(() => expect(result.current.failed).toBe(text));
  });
});

it('采用 applies the proposal at its revision with the Goal pin; a stale candidate says the page was read again', async () => {
  const replies: unknown[] = [{ status: 'committed', value: {} }, refused('source_stale')];
  const { result, host, sent } = hookOn(useCandidateWrite, () => replies.shift());
  const card = cardOf('candidate', { actions: ['adopt', 'abandon'] });
  await act(() => result.current.run({ scope, card, action: 'adopt' }));
  expect(host.calls[0]!.route).toBe('plans/apply');
  expect(sent(0)).toMatchObject({ input: { proposalRef: proposalPin.ref, expectedProposalRevision: 2, decisionRefs: [] }, meta: { expected: [goalPin] } });
  const stale = await act(() => result.current.run({ scope, card, action: 'abandon' }));
  expect(host.calls[1]!.route).toBe('plans/abandon');
  expect(failure(stale)).toBe('这份候选已经过期（来源撤回或计划已变），页面已重新读取。');
});

it('标为已读 marks through the shown position with the Workspace pin; with no page token it sends nothing', async () => {
  const { result, host, sent } = hookOn(useMarkSeen, () => ({ status: 'committed', value: {} }));
  const seenThrough = { decide: { at: '2026-10-03T14:02:00Z' } };
  await act(() => result.current.run({ scope, displayToken: 'tok', seenThrough, workspaceRevision: 9 }));
  expect(sent(0)).toMatchObject({ input: { workspace: scope, displayToken: 'tok', seenThrough },
    meta: { expected: [{ ref: { aggregateType: 'Workspace', projectId: 'p1', workspaceId: 'w1' }, revision: 9 }] } });
  const none = await act(() => result.current.run({ scope, displayToken: null, seenThrough, workspaceRevision: 9 }));
  expect(host.calls).toHaveLength(1);
  expect(failure(none)).toBe('写入失败。');
});

it('问秘书 asks on the card\'s round and returns that round\'s answer once read (E3 Plan A §2.3)', async () => {
  const round = { aggregateType: 'QueryJob' as const, projectId: 'p1', workspaceId: 'w1', queryJobId: 'q1' };
  const { result, sent } = hookOn(useAskCard, (route) => route === 'requests/ask'
    ? { status: 'queued', followupRound: { queryJobId: 'q2' } }
    : { status: 'ready', value: { rounds: [{ ref: { queryJobId: 'q1' }, answer: '旧的' }, { ref: { queryJobId: 'q2' }, answer: '因为要拆' }] } });
  const outcome = await act(() => result.current.run({ scope, card: cardOf('message', { requestRef: round }), text: '为什么拆', goalId: null }));
  expect(outcome).toEqual({ ok: true, value: { root: 'p1/w1/q1', input: '为什么拆', answer: '因为要拆' } });
  expect(sent(0)).toMatchObject({ round, cardRefs: [goalPin, proposalPin], regenerate: false, text: '为什么拆' });
});

describe('节点审核', () => {
  const commit = (taskId: string): NodeWriteInput => ({ scope, kind: 'commit', taskRef: { projectId: 'p1', goalId: 'g1', taskId },
    goalRevision: 4, reductionRevision: 7, decision: 'commit', message: '拆开', reviewed: [{ path: 'src/a.ts', blob: 'b1' }] });

  it('a dropped connection keeps the request id, so 再点一次 replays the same command; the next write gets a new one (NR-07)', async () => {
    let drop = true;
    const { result, sent } = hookOn(useNodeReviewWrite, () => {
      if (drop) { drop = false; throw new Error('socket closed'); }
      return { status: 'committed', value: {} };
    });
    const dropped = await act(() => result.current.run(commit('t-drop')));
    expect(failure(dropped)).toBe('没收到结果：连接断了，不知道这次成没成。再点一次不会重复提交。');
    await act(() => result.current.run(commit('t-drop')));
    await act(() => result.current.run(commit('t-drop')));
    expect(sent(1).meta.requestId).toBe(sent(0).meta.requestId);
    expect(sent(2).meta.requestId).not.toBe(sent(0).meta.requestId);
    expect(sent(0)).toMatchObject({ input: { decision: 'commit', message: '拆开', reviewed: [{ path: 'src/a.ts', blob: 'b1' }] },
      meta: { expected: [{ ref: { aggregateType: 'Goal', goalId: 'g1' }, revision: 4 }, { ref: { aggregateType: 'TaskReduction', taskId: 't-drop' }, revision: 7 }] } });
  });

  it.each([
    [refused('unavailable', 'fatal: index.lock exists'), '提交没成功：', 'fatal: index.lock exists', false],
    [refused('invalid', 'the node is already reviewed'), '这次写入的输入无效。', '', true],
    [refused('source_stale'), '刚变了：你看过以后文件又变了。下面已经重读，再看一遍。', '', false],
  ])('a refusal %o: the card says “%s”, the Host\'s words “%s”, reviewed elsewhere: %s', async (reply, text, detail, elsewhere) => {
    const { result } = hookOn(useNodeReviewWrite, () => reply);
    const outcome = await act(() => result.current.run(commit('t-refused')));
    const error = outcome.ok ? null : outcome.error;
    expect(error).toBeInstanceOf(CardWriteError);
    expect([error?.message, (error as CardWriteError).detail, (error as CardWriteError).reviewedElsewhere]).toEqual([text, detail, elsewhere]);
  });
});
