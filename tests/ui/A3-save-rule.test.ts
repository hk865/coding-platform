import { describe, expect, it } from 'vitest';
import type { GoalRef } from '../../src/contracts/ledger.js';
import type { DecisionCardV1, DecisionQueueReadV1 } from '../../src/core/work-graph/model/decision-contracts.js';
import { findButton, findClass, findElement } from './helpers/boot-page.js';
import type { FakeElement } from './helpers/dom.js';
import {
  bootDecide, card, cardButton, cardFacts, callsOf, count, factOf, opened, quiet, sectionRows, settle, worldTarget,
  writeOf, type E3DLog,
} from './helpers/E3D-page.js';
import { click } from './helpers/E3N-interact.js';
import { descendants, textOf } from './helpers/E3N-page.js';
import { graphWrite, plain } from '../helpers/AG2b-collaboration-fixture.js';
import { ready } from '../helpers/S7A-fixture.js';
import { openT33, type T33World } from './helpers/E3D-world.js';

/**
 * A3 (w2-start §7 T1–T4): a person approves a dispatch or stop release card and
 * the card asks once whether this kind should always pass. Saving writes one
 * `autonomy-rules/create` for this card's action and Goal. Only the page's
 * public boot, clicks and the world's public reads/writes are used.
 */

type World = T33World['p1']['world'];

type AutonomyRulesRead = {
  rules: Array<{
    state: string;
    actions: string[];
    scope: Array<{ kind: string; goalRef: GoalRef }>;
    expiresAt: string | null;
  }>;
};

/** The section rows that open a card whose action fact is `action`. */
async function rowForAction(root: FakeElement, rows: readonly FakeElement[], action: '派活' | '叫停'): Promise<void> {
  for (const row of rows) {
    click(row);
    await settle(() => card(root) !== undefined, 3_000);
    const open = card(root);
    const more = open === undefined ? undefined : findButton(open, '详情');
    if (more !== undefined) click(more);
    await settle(() => cardFacts(root).length > 0, 3_000);
    if (cardFacts(root).some((fact) => fact.key === '动作' && fact.value === action)) return;
  }
  throw new Error(`A3: no ${action} release card row`);
}

/** The queue's tab whose text starts with `name` (`待处理`, `已处理`). */
function queueTab(root: FakeElement, name: '待处理' | '已处理'): FakeElement | undefined {
  return findElement(root, (element) => element.getAttribute('role') === 'tab' && textOf(element).startsWith(name));
}

/** The dispatch card of `taskId` as a public `decisions/queue` read returns it. */
function dispatchCardOf(queue: DecisionQueueReadV1, taskId: string): DecisionCardV1 {
  const found = queue.waitingAnswer.find((entry) => entry.taskRef?.taskId === taskId);
  if (found === undefined) throw new Error(`A3: no dispatch card for ${taskId}`);
  return found;
}

async function readDecideQueue(world: World,
  sections: Array<'waiting_answer' | 'answered_pending_application' | 'history'>): Promise<DecisionQueueReadV1> {
  return ready<DecisionQueueReadV1>(await world.post('decisions/queue', plain(world.scope, {
    workspace: world.scope, sections, page: { limit: 100 },
  })), 'decisions/queue');
}

/** Approve the open dispatch card and save its rule from the step the approval opens. */
async function approveDispatchAndSave(root: FakeElement, log: E3DLog): Promise<void> {
  await rowForAction(root, sectionRows(root, '要决定'), '派活');
  click(cardButton(root, '批准')!);
  await settle(() => cardButton(root, '确定') !== undefined, 1_000);
  click(cardButton(root, '确定')!);
  await settle(() => cardButton(root, '存成规则') !== undefined, 5_000);
  const save = cardButton(root, '存成规则');
  expect(save, 'the 以后这类都这样 step').toBeDefined();
  click(save!);
  await settle(() => callsOf(log, 'autonomy-rules/create').some((call) => call.reply !== undefined), 5_000);
}

describe('A3 save rule', () => {
  it('T1 approving dispatch saves one goal rule for agent_dispatch', async () => {
    // Today red: after 批准/确定 no 以后这类都这样 step opens. Astra 落了以后 the
    // approval sets ruleAsk, the refresh opens the step and 存成规则 writes once.
    /* 具名改坏: saveRuleViewOf 去掉 offer 判定（saveRule 恒 null）；批准后不开步骤，:70 红。 */
    const { p1 } = await openT33();
    const before = dispatchCardOf(await readDecideQueue(p1.world, ['waiting_answer']), p1.task.tA.taskId);
    const { page, log } = await bootDecide(worldTarget(p1.world));
    try {
      await opened(log);
      await approveDispatchAndSave(page.root, log);
      expect(count(log, 'autonomy-rules/create')).toBe(1);
      const sent = writeOf(callsOf(log, 'autonomy-rules/create')[0]!);
      expect(sent.input['actions']).toEqual(['agent_dispatch']);
      expect(sent.input['scope']).toEqual([{ kind: 'goal', goalRef: p1.goal }]);
      expect(sent.input['limits']).toEqual({ open: {} });
      expect(sent.input['expiresAt']).toBeNull();
      const approvedFrom = sent.input['approvedFrom'] as { cardKey: string; answerMessageRef: unknown };
      expect(approvedFrom.cardKey).toBe(before.cardKey);
      const after = await readDecideQueue(p1.world, ['answered_pending_application', 'history']);
      const answered = [...after.answeredPendingApplication, ...after.history].find((entry) => entry.cardKey === before.cardKey);
      expect(answered, 'the answered dispatch card').toBeDefined();
      expect(answered!.answerMessageRef).not.toBeNull();
      expect(approvedFrom.answerMessageRef).toEqual(answered!.answerMessageRef);
      await settle(() => textOf(page.root).includes('已存成规则，以后这类直接放行'), 8_000);
      expect(textOf(page.root)).toContain('已存成规则，以后这类直接放行');
      const rules = ready<AutonomyRulesRead>(await p1.world.post('autonomy-rules', plain(p1.world.scope, {
        projectRef: { projectId: p1.world.scope.projectId },
      })), 'autonomy-rules');
      expect(rules.rules).toEqual(expect.arrayContaining([expect.objectContaining({
        state: 'active', actions: ['agent_dispatch'], scope: [{ kind: 'goal', goalRef: p1.goal }], expiresAt: null,
      })]));
    } finally {
      await page.restore();
      await p1.close();
    }
  }, 180_000);

  it('T2 denying a stop card offers no rule and writes none', async () => {
    // Today green: the base offers the step on no card at all. Astra 落了以后
    // still green, because only 批准 sets ruleAsk and 拒绝 does not.
    /* 具名改坏: submitAnswer 把拒绝也设 ruleAsk；拒绝后出现提议，:127 红。 */
    const { p1 } = await openT33();
    const { page, log } = await bootDecide(worldTarget(p1.world));
    try {
      await opened(log);
      await rowForAction(page.root, sectionRows(page.root, '要决定'), '叫停');
      click(cardButton(page.root, '拒绝')!);
      await settle(() => cardButton(page.root, '确定') !== undefined, 1_000);
      click(cardButton(page.root, '确定')!);
      await settle(() => callsOf(log, 'decisions/answer').some((call) => call.reply !== undefined), 3_000);
      await quiet(log);
      expect(descendants(page.root).some((element) => textOf(element).includes('以后这类都这样吗'))).toBe(false);
      expect(count(log, 'autonomy-rules/create')).toBe(0);
    } finally {
      await page.restore();
      await p1.close();
    }
  }, 180_000);

  it('T3 a reloaded done card shows the saved line and no button', async () => {
    // Today red: the approval never opens the step, so the rule is never saved
    // and the reloaded card has no 已存成规则 line. Astra 落了以后 the stored rule
    // is read back and the card shows the line without the button.
    /* 具名改坏: makeView 把 stored 当成不写卡面字；刷新后 :160 红。 */
    const { p1 } = await openT33();
    const first = await bootDecide(worldTarget(p1.world));
    try {
      await opened(first.log);
      await approveDispatchAndSave(first.page.root, first.log);
      expect(count(first.log, 'autonomy-rules/create')).toBe(1);
    } finally {
      await first.page.restore();
    }
    const { page, log } = await bootDecide(worldTarget(p1.world));
    try {
      await opened(log);
      const done = findElement(page.root, (element) => element.getAttribute('role') === 'tab'
        && textOf(element).startsWith('已处理'));
      expect(done, 'the 已处理 tab').toBeDefined();
      click(done!);
      await settle(() => sectionRows(page.root, '已答复、待落实').length > 0
        || sectionRows(page.root, '已处理').length > 0, 3_000);
      await rowForAction(page.root, [...sectionRows(page.root, '已答复、待落实'), ...sectionRows(page.root, '已处理')], '派活');
      expect(cardButton(page.root, '以后这类都这样…')).toBeUndefined();
      expect(textOf(page.root)).toContain('已存成规则，以后这类直接放行');
      expect(count(log, 'autonomy-rules/create')).toBe(0);
    } finally {
      await page.restore();
      await p1.close();
    }
  }, 240_000);

  it('T4 an existing active rule leaves the approval with no step and no button', async () => {
    // Today green: the base has no offer at all. Astra 落了以后 still green,
    // because the queue read's active agent_dispatch rule for this Goal suppresses it.
    /* 具名改坏: saveRuleViewOf 不看 rules 里的同类 active 规则；批准后步骤出现，:188 红。 */
    const { p1 } = await openT33();
    try {
      const seeded = (await p1.world.post('autonomy-rules/create', graphWrite(p1.world.scope, {
        actions: ['agent_dispatch'], scope: [{ kind: 'goal', goalRef: p1.goal }],
        limits: { open: {} }, expiresAt: null, approvedFrom: null,
      }, 'a3-existing'))).body as { status?: string };
      expect(seeded.status, 'the existing rule').toBe('committed');
      const { page, log } = await bootDecide(worldTarget(p1.world));
      try {
        await opened(log);
        await rowForAction(page.root, sectionRows(page.root, '要决定'), '派活');
        click(cardButton(page.root, '批准')!);
        await settle(() => cardButton(page.root, '确定') !== undefined, 1_000);
        click(cardButton(page.root, '确定')!);
        await settle(() => callsOf(log, 'decisions/answer').some((call) => call.reply !== undefined), 3_000);
        await quiet(log);
        expect(findClass(page.root, 'dc-step')).toBeUndefined();
        expect(descendants(page.root).some((element) => textOf(element) === '存成规则')).toBe(false);
        expect(descendants(page.root).some((element) => textOf(element) === '以后这类都这样…')).toBe(false);
        expect(count(log, 'autonomy-rules/create')).toBe(0);
        /* w2 截图裁定第 2 条：不提议时照“不用”回到待处理（草图 save-rule §0 点击核对“再批准”），不停在“已处理”。
           具名改坏: componentDidUpdate 不提议的分支只清 ruleAsk；页签停在“已处理”，本行红。 */
        expect(queueTab(page.root, '待处理')?.getAttribute('aria-selected')).toBe('true');
      } finally {
        await page.restore();
      }
    } finally {
      await p1.close();
    }
  }, 180_000);

  it('T5 不用 on the offer the approval opened goes back to 待处理 and opens the next waiting card', async () => {
    // lead 定（草图 save-rule §0 点击核对“甲 不用以后：卡=秘书要派活：检查报告归档”）：答完自动开的提议
    // 点“不用”，回到“待处理”页签、开下一张待答的卡。T33 的待答卡是派活、叫停两张放行卡（openT33）
    // 和 P1 世界里 p1-tc 的两张目标原因卡；批准派活以后剩 3 张，最新的叫停卡排第一，就是下一张。
    /* 具名改坏: dismiss 不看 fromAnswer、照旧去“已处理”里的下一张；页签停在“已处理”，本格的 aria-selected 红。 */
    const { p1 } = await openT33();
    const { page, log } = await bootDecide(worldTarget(p1.world));
    try {
      await opened(log);
      await rowForAction(page.root, sectionRows(page.root, '要决定'), '派活');
      click(cardButton(page.root, '批准')!);
      await settle(() => cardButton(page.root, '确定') !== undefined, 1_000);
      click(cardButton(page.root, '确定')!);
      await settle(() => cardButton(page.root, '不用') !== undefined, 5_000);
      const no = cardButton(page.root, '不用');
      expect(no, 'the offer the approval opened').toBeDefined();
      click(no!);
      await settle(() => queueTab(page.root, '待处理')?.getAttribute('aria-selected') === 'true'
        && sectionRows(page.root, '要决定').length > 0, 5_000);
      await quiet(log);
      expect(queueTab(page.root, '待处理')?.getAttribute('aria-selected')).toBe('true');
      expect(findClass(page.root, 'dc-step')).toBeUndefined();
      const rows = sectionRows(page.root, '要决定');
      expect(rows).toHaveLength(3);
      expect(rows[0]!.getAttribute('aria-current')).toBe('true');
      click(findButton(card(page.root)!, '详情')!);
      await settle(() => cardFacts(page.root).length > 0, 3_000);
      expect(factOf(page.root, '动作')).toBe('叫停');
      expect(count(log, 'autonomy-rules/create')).toBe(0);
    } finally {
      await page.restore();
      await p1.close();
    }
  }, 180_000);
});
