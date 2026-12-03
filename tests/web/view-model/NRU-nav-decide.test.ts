/**
 * NR-U U9、U10（`nru-work.md` §7 U9–U10；`w2-lead-rulings.md` “NR-U” 第 8 条）：目标行按目标数
 * `node_review` 卡（有来源读不到时是下限），Decide 页的卡名是种类词“节点审核”，目标只在行的小标签“目标 n”里（决定 121-178 第 4 包，3a-3）。
 * 纯表用生产导出的 `adaptNav`/`adaptDecide`，输入是手算的队列/目标行，期望值来自说明的字面量。
 *
 * 今天的红：`adaptNav` 的 `n`/`hasN` 仍写死 0（`src/web/view-model/nav.ts:493-495`），也没有 `nAtLeast`；
 * `KIND_WORD` 没有 `node_review`，卡名落到“需要你决定”。具名变异写在每格开头。
 */
import { describe, expect, it } from 'vitest';
import { adaptNav, type NavData } from '../../../src/web/view-model/nav.js';
import { adaptDecide, type DecideSource, type DecideUi, type DecisionCardV1, type DecisionQueueReadV1 }
  from '../../../src/web/view-model/decide.js';
import { asRecord } from '../../../src/web/view-model/values.js';


function goalRow(goalId: string, ordinal: number, objective: string): unknown {
  return { ref: { aggregateType: 'Goal', projectId: 'p', goalId }, ordinal, revision: 1, objective,
    order: ordinal, waitForGoalRef: null };
}

/** One waiting `node_review` card of `goalId`; the queue is a read value, so only the fields the adapters read. */
function nodeCard(goalId: string, key: string): unknown {
  const goalRef = { aggregateType: 'Goal', projectId: 'p', goalId };
  return { cardKey: key, readOnly: true, actions: [],
    source: { kind: 'node_review', key: '', subject: { kind: 'goal', goalRef }, pins: [] },
    subject: { kind: 'goal', goalRef }, taskRef: null, runRef: null, openedAt: null, objects: [], options: [],
    answer: null, application: null, state: 'waiting_answer', closedReason: null, senderSessionRef: null };
}

/** Two Goals (1 and 2) with the given waiting cards and (optionally) an unreadable card source. */
function navOf(waitingAnswer: unknown[], capabilities: unknown[] = []): NavData {
  return adaptNav({
    goals: { goals: [goalRow('nru9-a', 1, 'Alpha'), goalRow('nru9-b', 2, 'Beta')] },
    lines: { rows: [], counts: {} },
    queue: { counts: { waitingAnswer: waitingAnswer.length, notices: {} }, waitingAnswer, capabilities },
  }, null);
}

describe('NR-U U9 adaptNav counts this Goal’s node_review cards', () => {
  it('U9 two Goals count 1 and 2 waiting cards, and a failed card source makes the count a lower bound', () => {
    /* 今天红：`adaptNav` 的 `n`/`hasN` 还是写死的 0，也没有 `nAtLeast`，本格第一句 `n` 红。
       具名变异：`nAtLeast` 恒 false；本格最后一句（读失败时 `true`）红。 */
    const cards = [nodeCard('nru9-a', 'a1'),
      nodeCard('nru9-b', 'b1'), nodeCard('nru9-b', 'b2')];
    const nav = navOf(cards);
    expect(nav.goals[0]!.n).toBe(1);
    expect(nav.goals[0]!.hasN).toBe(true);
    expect(asRecord(nav.goals[0]).nAtLeast).toBe(false);
    expect(nav.goals[1]!.n).toBe(2);
    expect(nav.goals[1]!.hasN).toBe(true);

    const partial = navOf(cards, [{ source: 'node_review', availability: 'read_failed' }]);
    expect(asRecord(partial.goals[0]).nAtLeast).toBe(true);
    expect(partial.goals[0]!.n).toBe(1);
  });
});

describe('NR-U U10 Decide names the node_review card by its kind', () => {
  it('U10 the row label is 节点审核, its Goal the row’s 目标 1 tag (3a-3)', () => {
    /* 具名变异：删掉 `KIND_WORD` 的 `node_review` 项，卡名落回“需要你决定”，本格红。 */
    const nav = adaptNav({
      goals: { goals: [goalRow('g', 1, 'S6A goal one')] },
      lines: { rows: [], counts: {} }, queue: null,
    }, null);
    const card = nodeCard('g', 'nr-u10');
    const queue: DecisionQueueReadV1 = {
      waitingAnswer: [card as DecisionCardV1], answeredPendingApplication: [], history: [], notices: [],
      counts: { waitingAnswer: 1, answeredPendingApplication: 0, notices: {} }, countsComplete: true,
      nextCursor: null, sourceCursor: null, seenThrough: {}, displayToken: null, capabilities: [],
    };
    const source: DecideSource = {
      nav, scope: { projectId: 'p', workspaceId: 'w' }, workspaceRevision: 1, queue: [queue], tasks: {},
      selectedGoalId: 'g',
    };
    const ui: DecideUi = { tab: 'open', goalFilter: null, selectedCardKey: null, factsOpen: false,
      step: null, form: {}, lineKey: null };
    const data = adaptDecide(source, ui);
    expect([data.sections[0]!.rows[0]!.label, data.sections[0]!.rows[0]!.tag?.text]).toEqual(['节点审核', '目标 1']);
    expect(data.sections[0]!.rows[0]!.card?.source.kind).toBe('node_review');
  });
});
