import { describe, expect, it } from 'vitest';
import {
  adaptDecide, cardReplyOf, needsOption, noticesShownOf, type DecideCard, type DecideSource, type DecideUi, type DecisionCardV1,
  type DecisionQueueReadV1, type NoticeItemV1,
} from '../../../src/web/view-model/decide.js';
import type { NavData } from '../../../src/web/view-model/nav.js';

/** D48-1, D49-16 and Y13's “已答复、待落实” split, on hand-built route values. */
const UI: DecideUi = { tab: 'done', goalFilter: null, selectedCardKey: null, factsOpen: false,
  step: null, form: {}, lineKey: null };
const makeCard = (overrides: Partial<DecisionCardV1>): DecisionCardV1 => ({
  cardKey: 'card', source: { kind: 'goal_cause', key: '', subject: { kind: 'goal',
    goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: 'g' } }, pins: [] },
  state: 'closed', subject: { kind: 'goal', goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: 'g' } },
  senderSessionRef: null, requestRef: null, objects: [], options: [], answer: null, application: null,
  openedAt: null, taskRef: null, runRef: null, readOnly: false, actions: ['answer'], closedReason: null,
  ...overrides,
});
const makeQueue = (cards: DecisionCardV1[]): DecisionQueueReadV1 => ({
  waitingAnswer: [], answeredPendingApplication: [], history: cards, notices: [],
  counts: { waitingAnswer: 0, answeredPendingApplication: cards.length, notices: {} }, countsComplete: true,
  nextCursor: null, sourceCursor: null, seenThrough: {}, displayToken: null, capabilities: [],
});
const sourceOf = (cards: DecisionCardV1[], tasks: Record<string, unknown> = {}): DecideSource => ({
  nav: { goals: [], lines: [], archived: [], scope: null } as unknown as NavData,
  scope: { projectId: 'p', workspaceId: 'w' }, workspaceRevision: 1, queue: [makeQueue(cards)], tasks,
  selectedGoalId: null,
});

describe('E3D-15 cards', () => {
  it('D48-1 a closed card says why it closed', () => {
    const data = adaptDecide(sourceOf([makeCard({ cardKey: 'closed', closedReason: 'source_resolved' })]), UI);
    expect(data.history[0]!.sub).toBe('已关闭：来源已解决');
    const cancelled = adaptDecide(sourceOf([makeCard({ cardKey: 'cancelled', closedReason: 'goal_cancelled' })]), UI);
    expect(cancelled.history[0]!.sub).toBe('已关闭：目标已取消');
  });

  it('Y13 the done tab splits 已答复、待落实 before 已处理', () => {
    const data = adaptDecide(sourceOf([
      makeCard({ cardKey: 'pending', state: 'answered_pending_application' }),
      makeCard({ cardKey: 'applied', state: 'applied' }),
    ]), UI);
    expect(data.sections.map((section) => section.name)).toEqual(['已答复、待落实', '已处理']);
    expect(data.history).toHaveLength(2);
  });

  it.each([
    ['planning_question', false],
    ['action_release', true],
    ['goal_conflict', true],
  ] as const)('Y7 needsOption follows the server for %s', (kind, expected) => {
    const card = makeCard({
      source: { kind, key: '', subject: { kind: 'goal',
        goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: 'g' } }, pins: [] },
      options: [{ id: 'approve', label: '批准', effect: 'apply' }],
    });
    expect(needsOption(card)).toBe(expected);
  });

  /* Lead 11-25: one cardReplyOf for Decide and the main card; the server refuses
     an annotation on a conflict card, so it gets the words box only. */
  it.each([
    ['goal_conflict', 0],
    ['structural_proposal', 1],
  ] as const)('Y11 cardReplyOf gives %s %i annotation fields', (kind, fields) => {
    const card = makeCard({
      source: { kind, key: '', subject: { kind: 'goal',
        goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: 'g' } }, pins: [] },
      objects: [{ kind: 'file', workspace: { projectId: 'p', workspaceId: 'w' }, path: 'src/a.ts', digest: null, label: 'src/a.ts' }],
    });
    expect(cardReplyOf(card).annotations).toHaveLength(fields);
  });

  it('D49-16 a release card from an older plan reads stale and says the current plan', () => {
    const release = makeCard({
      cardKey: 'release', state: 'waiting_answer', closedReason: null,
      source: { kind: 'action_release', key: '', subject: { kind: 'goal',
        goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: 'g' } }, pins: [] },
      taskRef: { projectId: 'p', goalId: 'g', taskId: 't' },
      options: [{ id: 'approve', label: '批准', effect: 'apply' }, { id: 'deny', label: '拒绝', effect: 'reject' }],
      actions: ['answer'], actionRelease: { action: 'dispatch',
        requester: { session: { projectId: 'p', sessionId: 's' }, duty: 'adviser' }, reason: 'go',
        planVersion: { planRevision: 2 }, preferredLine: null, stopRun: null, blockedBy: [],
        targetLoopBlockers: 'not_read', claimedPlanRef: null },
    });
    const data = adaptDecide({
      ...sourceOf([], { g: { plan: { planRevision: 3 } } }),
      queue: [{ ...makeQueue([]), waitingAnswer: [release] }],
    }, { ...UI, tab: 'open', selectedCardKey: 'release' });
    const view = data.card as DecideCard;
    expect(view.stale).toBe(true);
    expect(view.facts.find((fact) => fact.k === '请求时的计划版本')?.v)
      .toBe('计划第 2 版（已过期：现在是计划第 3 版）');
    const same = adaptDecide({
      ...sourceOf([], { g: { plan: { planRevision: 2 } } }),
      queue: [{ ...makeQueue([]), waitingAnswer: [release] }],
    }, { ...UI, tab: 'open', selectedCardKey: 'release' });
    expect((same.card as DecideCard).stale).toBe(false);
    expect((same.card as DecideCard).facts.find((fact) => fact.k === '请求时的计划版本')?.v).toBe('计划第 2 版');
  });
});

/* GAPA1 1b T9 (frozen card A §1b): the explanation box's action table. Each
   stop action says which of the step's fields the box words go to:
   `note` (requeue, task-level continue, reverify, note), `reason` (attest,
   defer, cancel, restore, fix), or `null` (the Goal-level continue, the
   withdraw, 去主对话说). `noteBox` is true only on `goal_cause` cards that
   carry an action; conflict and candidate cards have no box.
   Today red: `wordsField` and `noteBox` do not exist yet. */
const GAPA_GOAL = { aggregateType: 'Goal' as const, projectId: 'p', goalId: 'g' };
const GAPA_GOAL_PIN = { ref: GAPA_GOAL, revision: 2 };
const GAPA_TASK = { projectId: 'p', goalId: 'g', taskId: 't' };
const GAPA_TASK_PIN = { ref: { aggregateType: 'Task' as const, projectId: 'p', goalId: 'g', taskId: 't' } };

function gapaStopCard(stop: string | null, extra: Partial<DecisionCardV1> = {}): DecisionCardV1 {
  const key = stop === null ? '{"kind":"goal_cause","code":"interrupted_pending_resume"}' : '';
  return makeCard({
    cardKey: 'stop', state: 'waiting_answer', actions: ['answer'], taskRef: GAPA_TASK,
    source: { kind: 'goal_cause', key, subject: { kind: 'goal', goalRef: GAPA_GOAL },
      pins: [GAPA_GOAL_PIN] },
    ...extra,
  });
}

function gapaStopRow(stop: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ref: GAPA_TASK_PIN.ref, definition: { title: 't', taskKind: 'work' }, effectivePhase: 'blocked',
    disposition: 'active', phaseCause: {},
    failure: {
      automation: { verdict: { kind: 'stopped', reason: stop, detail: { operation: 'reverify' } } },
      requeueActors: ['human'], reverifyActors: ['human'], round: { ordinal: 1 },
    },
    ...extra,
  };
}

function gapaCardView(card: DecisionCardV1, graph: Record<string, unknown> | null): DecideCard {
  const data = adaptDecide({
    ...sourceOf([], graph === null ? {} : { g: graph }),
    queue: [{ ...makeQueue([]), waitingAnswer: [card] }],
  }, { ...UI, tab: 'open', selectedCardKey: card.cardKey });
  if (data.card === null) throw new Error('GAPA1 T9: the stop card did not open');
  return data.card;
}

/** Every action's `wordsField`, primary included. */
function gapaWords(view: DecideCard): Record<string, unknown> {
  const acts = [...view.acts, ...(view.primary === null ? [] : [view.primary])] as
    Array<{ key: string; wordsField?: unknown }>;
  return Object.fromEntries(acts.map((act) => [act.key, act.wordsField]));
}

describe('GAPA1 1b T9 the explanation box action table', () => {
  it.each([
    ['auto_rework_cap_reached', gapaStopCard('auto_rework_cap_reached', { withdrawableChecks: ['c1'] }),
      gapaStopRow('auto_rework_cap_reached'),
      { requeue: 'note', defer: 'reason', cancel: 'reason', fix: 'reason', reverify: 'note', withdraw: null }],
    ['no_new_basis', gapaStopCard('no_new_basis', { withdrawableChecks: ['c1'] }), gapaStopRow('no_new_basis'),
      { note: 'note', requeue: 'note', defer: 'reason', cancel: 'reason', withdraw: null }],
    ['unknown_outcome', gapaStopCard('unknown_outcome'), gapaStopRow('unknown_outcome'),
      { attest: 'reason', defer: 'reason', cancel: 'reason' }],
    ['task_paused', gapaStopCard('task_paused'), gapaStopRow('task_paused'),
      { continue: 'note', cancel: 'reason', defer: 'reason' }],
    ['task_cancelled', gapaStopCard('task_cancelled'), gapaStopRow('task_cancelled'),
      { restore: 'reason', defer: 'reason', cancel: 'reason' }],
    ['verification_uncovered', gapaStopCard('verification_uncovered'), gapaStopRow('verification_uncovered'),
      { speak: null, defer: 'reason', cancel: 'reason' }],
  ] as const)('T9 %s names each action’s words field', (_label, card, row, expected) => {
    /* 具名改坏（每个表项一条，删哪一条哪个表项红）: requeue/note/reverify/continue 改成
       'reason'，attest/defer/cancel/restore/fix 改成 'note'，withdraw/speak 改成 'note'；
       目标级 continue 改成 'note' 时下面那一行红。 */
    expect(gapaWords(gapaCardView(card, { tasks: [row] }))).toEqual(expected);
  });

  it('T9 the Goal-level continue is null and the card keeps a box', () => {
    const view = gapaCardView(gapaStopCard(null), null);
    expect(gapaWords(view)).toEqual({ continue: null });
    expect((view as unknown as { noteBox?: boolean }).noteBox).toBe(true);
  });

  it.each([
    ['a conflict card', makeCard({ cardKey: 'conflict', source: { kind: 'goal_conflict', key: '',
      subject: { kind: 'goal', goalRef: GAPA_GOAL }, pins: [GAPA_GOAL_PIN] } })],
    ['a candidate card', { ...makeCard({ cardKey: 'candidate', actions: ['answer', 'adopt', 'abandon'],
      source: { kind: 'candidate', key: 'candidate', subject: { kind: 'goal', goalRef: GAPA_GOAL },
        pins: [GAPA_GOAL_PIN] } }), candidateStatus: 'candidate' } as unknown as DecisionCardV1],
  ] as const)('T9 %s has no explanation box', (_label, card) => {
    const view = gapaCardView(card, null);
    expect((view as unknown as { noteBox?: boolean }).noteBox).toBe(false);
  });
});

/* GAPA1 1a T4 (frozen card A §1a): the stale candidate still draws 采用, greyed,
   with one of the four reason sentences as its tip. One entry per literal; each
   entry fails alone when the mapping falls back to 已过期.
   具名改坏: 把 `staleReason` 原样当提示 → 前三条红；把每条都写“已过期” → 第四条之外全红。 */
describe('GAPA1 1a T4 the stale candidate tip', () => {
  it.each([
    ['basedOn is not the active Plan pointer', '计划已经变了，这份候选不能直接采用'],
    ['来源已撤回', '来源已撤回'],
    ['来源不可读', '来源暂时读不到'],
    ['something else', '已过期'],
  ] as const)('T4 %s reads as %s', (reason, tip) => {
    const goalRef = { aggregateType: 'Goal' as const, projectId: 'p', goalId: 'g' };
    const card = {
      ...makeCard({ cardKey: 'candidate', state: 'waiting_answer', actions: ['answer', 'regenerate', 'abandon'],
        source: { kind: 'candidate', key: 'candidate', subject: { kind: 'goal', goalRef },
          pins: [{ ref: goalRef, revision: 2 },
            { ref: { aggregateType: 'PlanProposal', projectId: 'p', workspaceId: 'w', proposalId: 'proposal-1' },
              revision: 3 }] } }),
      candidateStatus: 'stale', staleReason: reason,
    } as unknown as DecisionCardV1;
    const data = adaptDecide({ ...sourceOf([]),
      queue: [{ ...makeQueue([]), waitingAnswer: [card] }] },
    { ...UI, tab: 'open', selectedCardKey: 'candidate' });
    const view = data.card as DecideCard;
    const adopt = [...view.acts, ...(view.primary === null ? [] : [view.primary])]
      .find((act) => act.label === '采用');
    expect(adopt, 'the stale candidate still draws 采用').toBeDefined();
    expect(adopt!.off).toBe('true');
    expect(adopt!.tip).toBe(tip);
  });

  /* review A5: 全部标为已读 counts the 请知悉 of every page and sends the window of the last page showing one (the Host
     marks up to a position; a later page's seenThrough covers the pages before it) */
  const seenAt = (key: string) => ({ kind: 'commit', cursor: 'c-' + key, itemKey: key }) as NoticeItemV1['position'];
  const page = (token: string, keys: string[], goalOf = (_key: string) => 'g'): DecisionQueueReadV1 => ({ ...makeQueue([]), displayToken: token,
    notices: keys.map((key) => ({ itemKey: key, category: 'automatic_rework', position: seenAt(key), summary: key, objects: [], rework: null,
      subject: { kind: 'goal', goalRef: { aggregateType: 'Goal', projectId: 'p', goalId: goalOf(key) } } })),
    seenThrough: keys.length === 0 ? {} : { automatic_rework: seenAt(keys.at(-1)!) } });
  it.each([
    ['two pages of 请知悉', [page('t1', ['a', 'b']), page('t2', ['c'])], { n: 3, recoverable: 0, window: { displayToken: 't2', seenThrough: { automatic_rework: seenAt('c') } } }],
    /* wave-2 B1: drawn by Goal (a, c, b), the last row is not the last page's */
    ['two pages drawn by Goal', [page('t1', ['a', 'b'], (key) => (key === 'b' ? 'h' : 'g')), page('t2', ['c'])],
      { n: 3, recoverable: 0, window: { displayToken: 't2', seenThrough: { automatic_rework: seenAt('c') } } }],
    ['a last page without one', [page('t1', ['a', 'b']), page('t2', [])], { n: 2, recoverable: 0, window: { displayToken: 't1', seenThrough: { automatic_rework: seenAt('b') } } }],
  ])('A5 全部标为已读 over %s', (_, queue, shown) => {
    const nav = { goals: [], lines: [], archived: [], scope: null } as unknown as NavData;
    expect(noticesShownOf(adaptDecide({ ...sourceOf([]), nav, queue }, { ...UI, tab: 'open' }))).toEqual(shown);
  });

  it('B15, B9: a card of a Goal without an ordinal has no gap in its path, and its name drops the inline marks', () => {
    const nav = { goals: [{ goalId: 'g', ordinal: null, objective: '改 `isEmail` 的 **上限**', phase: null, displayPhase: null }], lines: [], archived: [], scope: null } as unknown as NavData;
    expect(adaptDecide({ ...sourceOf([makeCard({})]), nav }, UI).history[0]!.view?.path).toBe('目标 / 改 isEmail 的 上限');
  });
});

/* wave-2 D1 (polish 121-178 第 4 包, 3a-3/3a-4): a row's two lines from what the card carries (B8 what is asked, B7 the
   requester's reason, B12 the sender's line without its range, B5 no count without the cap, D5 a change_pending whose
   candidate is not in the queue), and a rewritten notice's own sentence (B6). */
describe('wave-2 a row’s two lines', () => {
  const goalRef = { aggregateType: 'Goal' as const, projectId: 'p', goalId: 'g' };
  const nav = { goals: [{ goalId: 'g', ordinal: 1, objective: '目标一', order: 0, phase: null, displayPhase: null }], archived: [], scope: null, projectName: '',
    lines: [{ key: { projectId: 'p', sessionId: 's' }, name: '执行者 甲' }] } as unknown as NavData;
  const card = (kind: DecisionCardV1['source']['kind'], key: string, extra: Partial<DecisionCardV1> = {}) => makeCard({ cardKey: kind,
    state: 'waiting_answer', source: { kind, key, subject: { kind: 'goal', goalRef }, pins: [] }, ...extra });
  const release = (action: 'dispatch' | 'stop') => card('action_release', '', { taskRef: { projectId: 'p', goalId: 'g', taskId: 't' },
    options: [{ id: 'approve', label: 'approve', effect: 'apply' }], actionRelease: { action, reason: '报告到齐了',
      requester: { session: { projectId: 'p', sessionId: 's' }, duty: 'adviser' }, planVersion: null, preferredLine: null,
      stopRun: null, blockedBy: [], targetLoopBlockers: 'not_read', claimedPlanRef: null } });
  const nodes = [{ task: { taskId: 't', title: '接口任务' }, pending: true, files: [], reduction: null, draft: null }];
  it.each<[string, DecisionCardV1, unknown, string[]]>([
    ['B8/B7 a dispatch release', release('dispatch'), {}, ['请求派活「接口任务」', '报告到齐了']],
    ['B8 a stop release', release('stop'), {}, ['请求叫停「接口任务」', '报告到齐了']],
    ['B8/B12 a rework request', card('rework_request', JSON.stringify({ kind: 'rework_request', requestRef: { taskId: 't' } }),
      { senderSessionRef: { projectId: 'p', sessionId: 's' } }), {}, ['请求返工「接口任务」', '来自 执行者 甲']],
    ['B8 a node review its delivery read names', card('node_review', ''), { nodeReviews: { g: { delivery: { nodes }, files: [] } } },
      ['「接口任务」做完了，等你审', '']],
    ['B5 an automatic rework without its Task row', card('goal_cause', '{"code":"auto_rework_count"}'), {}, ['「一个任务」自动返工', '']],
    ['D5 a change_pending whose candidate is not in the queue', card('goal_cause', '{"code":"change_pending"}'), {},
      ['有一份计划改动等你决定', '目标因此暂停']],
    ['RC-D1 a command rerun request, from the card text core writes', card('command_rerun_request', '', { objects: [{ kind: 'aggregate',
      pin: { ref: { aggregateType: 'Task' }, revision: 1 }, label: '#2@0a1b2c3d\n原命令：npm test\n这次请求：npm test -- --run a.test.ts\n'
        + '命中：npm test -- --run a.test.ts\n原因：只想重跑没过的那一个文件\n批准后只重跑这一条。' }] as unknown as DecisionCardV1['objects'] }), {},
    ['请求重跑：npm test -- --run a.test.ts', '只想重跑没过的那一个文件']],
    ['RC-D1 a structural proposal, from the files the page read', card('structural_proposal', ''), { proposalFiles: { structural_proposal: [
      { workspaceId: 'w', path: 'docs/architecture.json', moduleId: null, action: 'modify', source: 'platform', willRevert: false },
      { workspaceId: 'w', path: 'm/core.json', moduleId: 'm', action: 'modify', source: 'uncommitted', willRevert: true }, // the detail's first
      { workspaceId: 'w', path: null, moduleId: 'm', action: 'create', source: null, willRevert: false }] } },
    ['改架构：会改回 m/core.json 等 3 个文件', '']],
  ])('%s', (_, waiting, extra, lines) => {
    const data = adaptDecide({ ...sourceOf([], { g: { tasks: [{ ref: { taskId: 't' }, definition: { title: '接口任务' } }] } }), nav,
      queue: [{ ...makeQueue([]), waitingAnswer: [waiting] }], ...extra as Partial<DecideSource> }, { ...UI, tab: 'open' });
    expect([data.sections[0]!.rows[0]!.label, data.sections[0]!.rows[0]!.sub]).toEqual(lines);
  });

  it('B6 a notice the page rewrote keeps the platform’s sentence under 原文; one drawn as it came has none', () => {
    const notice = (itemKey: string, category: NoticeItemV1['category'], rework: unknown) => ({ itemKey, category, rework,
      summary: 'requeued t-x', subject: { kind: 'goal', goalRef }, position: { kind: 'commit', cursor: 'c', itemKey }, objects: [] }) as unknown as NoticeItemV1;
    const queue = [{ ...makeQueue([]), notices: [notice('r', 'automatic_rework', { taskRef: { taskId: 't-x' }, count: 1, cap: 3, requestedAt: null }),
      notice('p', 'plan_notice', null)] }];
    const { noticeFacts } = adaptDecide({ ...sourceOf([]), nav, queue }, { ...UI, tab: 'open' });
    expect([noticeFacts.r, noticeFacts.p]).toEqual([[{ k: '原句', v: 'requeued t-x', parts: [{ text: 'requeued t-x' }], sec: '原文' }], undefined]);
  });
});
