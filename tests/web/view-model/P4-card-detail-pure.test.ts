import { describe, expect, it } from 'vitest';
import { stepViewOf } from '../../../src/web/pages/Decide/step-view.js';
import { cardDetailOf, factsOf, type DecideCard, type DecideCheckRow, type DecideFact } from '../../../src/web/view-model/decide.js';
import { NO_NAMES } from '../../../src/web/view-model/text.js';

/** polish 121-178 第 4 包, hand-built rows: what a card's 详情 holds and how it is cut into its sections. */
const check = (checkId: string, command: string, taskIds: 'all' | string[]): DecideCheckRow =>
  ({ checkId, command, tasksText: '', source: 'approved', sourceText: '已批准清单', taskIds });

describe('the 检查 cell of a stop or failure card (C-X1, P2b 1)', () => {
  it('the round is one row; each failed check is a row of its own, its range as words and its command apart', () => {
    const row = { failure: { failureClass: 'check_failed', round: { ordinal: 2, outcome: 'FAIL', gapCodes: [],
      failingChecks: [{ checkId: 'e2e' }, { checkId: 'lint' }, { checkId: 'gone' }] } } };
    const rows = { e2e: check('e2e', 'npm run e2e', 'all'), lint: check('lint', 'npm run lint', ['t1', 't2']) };
    expect(factsOf(row, NO_NAMES, rows).filter((fact) => fact.k === '检查' || fact.k === '没过')).toEqual([
      { k: '检查', v: '第 2 轮 · 未通过', sec: '检查' },
      { k: '没过', v: '全部任务', code: 'npm run e2e', sec: '检查' },
      { k: '没过', v: '2 个任务', code: 'npm run lint', sec: '检查' },
      { k: '没过', v: '一条检查', sec: '检查' },
    ]);
  });

  it('撤回这些检查 lists each check by its range and source, its command apart (in the step form)', () => {
    const card = { withdraw: [{ checkId: 'e2e', command: 'npm run e2e', range: '全部任务 · 已批准清单' },
      { checkId: 'gone', command: null, range: '一条检查（命令暂时读不到）' }] } as unknown as DecideCard;
    expect(stepViewOf('withdraw', card, {}, { recover: null, hasWords: false, wordsAsReason: false }).evidence).toEqual([
      { k: '检查', v: '全部任务 · 已批准清单', code: 'npm run e2e' }, { k: '检查', v: '一条检查（命令暂时读不到）' }]);
  });
});

describe('the 详情 in its sections (3a-6)', () => {
  it('the rows with no section first, then 变化、理由、检查、审阅意见、参谋的说明、原文 in that order; the Goal’s whole text closes 原文', () => {
    const rows: DecideFact[] = [{ k: '失败类别', v: '检查没过' }, { k: '任务书', v: '', sec: '原文' }, { k: '审阅', v: '审阅通过', sec: '审阅意见' },
      { k: '会装上的检查', v: 'a', sec: '检查' }, { k: '理由', v: '先拆', sec: '理由' }, { k: '任务', v: '甲、乙', sec: '变化' }];
    const detail = cardDetailOf(rows, '目标甲\n\n完成标准：\n- 一');
    expect([detail.lead.map((row) => row.k), detail.sections.map((section) => [section.name, section.rows.map((row) => row.k)])]).toEqual([
      ['失败类别'], [['变化', ['任务']], ['理由', ['理由']], ['检查', ['会装上的检查']], ['审阅意见', ['审阅']], ['原文', ['任务书', '目标']]]]);
    expect(detail.sections.at(-1)!.rows.at(-1)).toEqual({ k: '目标', v: '', md: '目标甲\n\n完成标准：\n- 一', sec: '原文' });
    expect(cardDetailOf([{ k: '理由', v: '先拆', sec: '理由' }], '').sections.map((section) => section.name)).toEqual(['理由']);
  });
});
