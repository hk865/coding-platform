/**
 * The text parts' readings (polish.md “文字件”, decision 121-178), node only: what an agent's JSON answer is, a Goal's
 * short title, ids, paths, big counts, query/check codes and local times. Expected values are hand-made from the rule
 * lines (old timeline `renderAssistantContent` for the summaries, `digestShort` 12 / git 7 for short ids).
 */
process.env.TZ = 'Asia/Shanghai';
import { describe, expect, it } from 'vitest';
import {
  conflictTitleOf, goalLabelOf, goalNameOf, goalTitleOf, idNamesFrom, idPartsOf, idTextOf, pathTextOf, shortCommitOf, shortIdOf, structuredOf, textOf,
  textPartsOf,
} from '../../../src/web/view-model/text.js';
import {
  CHECK_PHASE_WORD, QUERY_PHASE_WORD, QUERY_RESULT_WORD, RUN_RESULT_WORD, localClockOf, localFullAt, localShortAt,
} from '../../../src/web/view-model/task-map.js';
import { lvRecordOf } from '../../../src/web/view-model/main.js';

const HEX = 'ab'.repeat(32);
const plan = () => JSON.stringify({ schemaVersion: 2, kind: 'plan', summary: '只改 **README**',
  plan: { tasks: [{ title: '追加一行' }, { title: '跑检查' }, { taskId: 'no-title' }] }, setup: { checks: [{}, {}] } });

describe('structuredOf: an agent answer or a stored report', () => {
  it('a v2 plan: summary, task titles, how many checks it installs, and the pretty full text', () => {
    const value = structuredOf(plan());
    expect(value).toMatchObject({ kind: 'plan', summary: '只改 **README**', items: ['追加一行', '跑检查'], checks: 2 });
    expect(value.kind === 'plan' && value.full.split('\n')[1]).toBe('  "schemaVersion": 2,');
  });

  it('needs_decision lists its questions; a v1 answer is only folded JSON', () => {
    expect(structuredOf(JSON.stringify({ schemaVersion: 2, kind: 'needs_decision', summary: '要你定', questions: ['抛错？', '只减一部分？'] })))
      .toMatchObject({ kind: 'needs_decision', items: ['抛错？', '只减一部分？'], checks: 0 });
    const v1 = JSON.stringify({ schemaVersion: 1, kind: 'plan', summary: 's' });
    expect(structuredOf(v1)).toEqual({ kind: 'json', size: v1.length, full: JSON.stringify(JSON.parse(v1), null, 2) });
  });

  it('a registered check report: result word, exit code, whole seconds and the last five output lines', () => {
    const report = JSON.stringify({ schemaVersion: 1, kind: 'registered-check-report', checkId: 'node-test', outcome: 'FAIL',
      observation: { kind: 'executed', startedAt: '2026-11-28T11:00:00.000Z', finishedAt: '2026-11-28T11:00:41.600Z', exitCode: 1,
        stdout: { text: '1\n2\n3\n4\n5\n6\n' }, stderr: { text: 'boom\n' } } });
    expect(structuredOf(report)).toMatchObject({ kind: 'check_report', checkId: 'node-test', result: '未通过', exitCode: 1, seconds: 42,
      tail: '3\n4\n5\n6\nboom' });
  });

  it('prose stays prose, and broken JSON is folded only when it starts like an object', () => {
    expect(structuredOf('map\n\n（依据：只有 4 个文件）')).toEqual({ kind: 'text' });
    expect(structuredOf('[链接](https://a.b) 先看这里')).toEqual({ kind: 'text' });
    expect(structuredOf('{"kind":"plan", cut')).toEqual({ kind: 'json', size: 19, full: '{"kind":"plan", cut' });
  });
});

describe('names and machine formats', () => {
  it('goalTitleOf keeps the first paragraph before 完成标准：', () => {
    expect(goalTitleOf('给 isEmail 加长度上限。\n\n完成标准：\n- 超长返回 false\n- 有用例')).toBe('给 isEmail 加长度上限。');
    expect(goalTitleOf('第一段\n\n第二段')).toBe('第一段');
  });

  it('where only words fit, a Goal’s name drops its inline marks; on its own line it is “目标 n · 名字”', () => {
    const objective = '给 `src/rules.js` 的 **isEmail** 加上限\n\n完成标准：\n- a';
    expect(goalNameOf(objective)).toBe('给 src/rules.js 的 isEmail 加上限');
    expect(goalLabelOf({ ordinal: 3, objective })).toBe('目标 3 · 给 src/rules.js 的 isEmail 加上限');
    expect(goalLabelOf({ ordinal: null, objective })).toBe('给 src/rules.js 的 isEmail 加上限');
  });

  it('short ids: 12 characters for an id or digest, 7 for a commit', () => {
    expect(shortIdOf(HEX)).toBe('abababababab');
    expect(shortCommitOf('1e61fca8deadbeef')).toBe('1e61fca');
  });

  const names = idNamesFrom({
    goals: [{ goalId: 'goal-confirm:goal.confirmDraft:' + HEX, ordinal: 3, objective: '加 `上限`\n\n完成标准：\n- x' },
      { goalId: 'g-null', ordinal: null, objective: '无序号目标' }, { goalId: 'g6-e05-mx0blvsw-27', ordinal: 2, objective: '邮箱校验' }],
    lines: [{ sessionId: 'session-' + HEX, name: '顾问 1' }],
    projects: [{ projectId: '9713eb2aca7ea6579021c8c32995cb33', name: 'g6-e05' }],
    tasks: [{ taskId: 't-rules-254', title: '改 isEmail' }, { taskId: 'rules', title: '规则任务' }],
  });

  it('known ids read as names, unknown long ones as 12 characters with the whole id kept', () => {
    expect(idTextOf('t-rules-254', names)).toEqual({ text: '改 isEmail', full: 't-rules-254' });
    expect(idTextOf('sha256:' + HEX, names)).toEqual({ text: 'abababababab', full: 'sha256:' + HEX });
    expect(idTextOf('short-id', names)).toEqual({ text: 'short-id' });
  });

  const CD = 'cd'.repeat(32);
  it.each([
    ['goal-confirm:goal.confirmDraft:' + CD, '目标 cdcdcdcdcdcd'],
    ['session-' + CD, 'Session cdcdcdcdcdcd'],
    ['session-message-' + CD, '消息 cdcdcdcdcdcd'],
    ['session-message-forward-' + CD, '消息 cdcdcdcdcdcd'],
    ['session-message-transfer-reply-' + CD, '消息 cdcdcdcdcdcd'],
    ['g-null', '目标「无序号目标」'],
  ])('an id with a known prefix reads as its kind and 12 characters; a Goal without an ordinal has no gap: %s', (id, text) => {
    expect(idTextOf(id, names)).toEqual({ text, full: id });
  });

  it('a platform sentence names a forwarded message by its kind and 12 characters', () => {
    const parts = idPartsOf('转给 session-message-forward-' + CD + ' 了', names);
    expect(textOf(parts)).toBe('转给 消息 cdcdcdcdcdcd 了');
    expect(parts[1]?.full).toBe('session-message-forward-' + CD);
    expect(textOf(idPartsOf('回 session-message-transfer-reply-' + CD, names))).toBe('回 消息 cdcdcdcdcdcd');
  });

  it('idPartsOf names the ids inside a platform sentence and leaves the words', () => {
    const text = '队列分配：goal-confirm:goal.confirmDraft:' + HEX + ' → 顾问 session-' + HEX + '（项目 9713eb2aca7ea6579021c8c32995cb33）';
    expect(idPartsOf(text, names).map((part) => part.text).join('')).toBe('队列分配：目标 3「加 上限」 → 顾问 顾问 1（项目 g6-e05）');
  });

  it('wave-2 D6: an id the names know is named as it stands, whatever its shape; inside a path it stays', () => {
    expect(textOf(idPartsOf('队列分配：g6-e05-mx0blvsw-27 → 顾问；src/g6-e05-mx0blvsw-27.md', names)))
      .toBe('队列分配：目标 2「邮箱校验」 → 顾问；src/g6-e05-mx0blvsw-27.md');
  });

  it('wave-2 E7: a conflict names the later Goal first, by its ordinal or else its name without marks', () => {
    expect([conflictTitleOf({ ordinal: 3, objective: 'a' }, { ordinal: 2, objective: 'b' }),
      conflictTitleOf({ ordinal: null, objective: '修 `登录页`\n\n完成标准：\n- x' }, { ordinal: 2, objective: 'b' })])
      .toEqual(['目标 3 与目标 2 冲突', '目标 修 登录页 与目标 2 冲突']);
  });

  it('paths: decoded, relative inside the workspace, a file name outside it', () => {
    expect(pathTextOf('/w/accept/src/rules.js', '/w/accept/')).toEqual({ text: 'src/rules.js', full: '/w/accept/src/rules.js' });
    expect(pathTextOf('/data/taskbooks/goal-confirm%3Ag1__rev-1.md', '/w/accept'))
      .toEqual({ text: 'goal-confirm:g1__rev-1.md', full: '/data/taskbooks/goal-confirm:g1__rev-1.md' });
    expect(pathTextOf('src/50%.md', null)).toEqual({ text: 'src/50%.md' });
  });

  it('textPartsOf: a platform sentence with its ids named, its paths and ISO times in the page’s words, each whole value kept', () => {
    const path = '/home/u/data/taskbooks/9713eb2aca7ea6579021c8c32995cb33/goal-confirm%3Agoal.confirmDraft%3A' + HEX + '__rev-1.md';
    const parts = textPartsOf('任务书 stage-readme 已导出（' + path + '）', names);
    expect(textOf(parts)).toBe('任务书 stage-readme 已导出（goal-confirm:goal.confirmDraft:abababababab__rev-1.md）');
    expect(parts[1]?.full).toBe(decodeURIComponent(path));
    const notice = textPartsOf('断开通知 · Session session-' + HEX + ' · 2026-11-28T11:41:17.345Z · 没人接', names);
    expect(textOf(notice)).toBe('断开通知 · Session 顾问 1 · 11-28 19:41 · 没人接');
    expect(notice.filter((part) => part.full !== undefined).map((part) => part.full)).toEqual(['session-' + HEX, '2026-11-28 19:41:17']);
    expect(textOf(textPartsOf('见 https://example.com/a/b 和 src/rules.js', names))).toBe('见 https://example.com/a/b 和 src/rules.js');
    expect(textOf(textPartsOf('token 113811 · 增长 2623 · 提交 c0000000005', names))).toBe('token 113,811 · 增长 2623 · 提交 c0000000005');
    const tasks = textPartsOf('改 2 个任务（t-rules-254、gate） · xt-rules-254', names);
    expect(textOf(tasks)).toBe('改 2 个任务（改 isEmail、gate） · xt-rules-254');
    expect(tasks.find((part) => part.text === '改 isEmail')?.full).toBe('t-rules-254');
  });

  it.each([
    ['请确认 读/写/执行 权限', '请确认 读/写/执行 权限'],
    ['配置在 ~/.config/a/b', '配置在 ~/.config/a/b'],
    ['见 http://x.y/z/w', '见 http://x.y/z/w'],
    ['已导出到/home/u/a/b.md', '已导出到/home/u/a/b.md'],
    ['已导出（/home/u/a/b.md）', '已导出（b.md）'],
    ['改了 /home/u/a.md', '改了 a.md'],
    ['路径：/a/b/c', '路径：c'],
    ['x=/a/b/c', 'x=c'],
    ['D:/1.project/a/b.md', 'b.md'],
    ['在 2026-11-28T11:41:17.345Z', '在 11-28 19:41'],
  ])('a path starts at the line’s start, a space, a bracket, a quote, a colon or “=”, never after a word or “~”: %s', (said, shown) => {
    expect(textOf(textPartsOf(said, names))).toBe(shown);
  });

  it.each([
    ['改了 src/rules.js 和 rules', '改了 src/rules.js 和 规则任务'],
    ['见 src/rules 目录', '见 src/rules 目录'],
    ['改了 D:\\w\\src\\rules.js', '改了 D:\\w\\src\\rules.js'],
    ['见 rules.md', '见 rules.md'],
    ['先做 rules.', '先做 规则任务.'],
  ])('a task id inside a path or a file name stays; one standing alone reads as its title: %s', (said, shown) => {
    expect(textOf(textPartsOf(said, names))).toBe(shown);
  });

  it.each([
    ['用量 113811 token', '用量 113,811 token'],
    ['共 123456789012 字', '共 123,456,789,012 字'],
    ['编号 000123456', '编号 000123456'],
    ['时间戳 1733212345678', '时间戳 1733212345678'],
    ['编号 12345678901234567890', '编号 12345678901234567890'],
  ])('a count of 5 to 12 digits is grouped as written; a leading zero or 13 digits and more stay: %s', (said, shown) => {
    expect(textOf(textPartsOf(said, names))).toBe(shown);
  });

  it('query and check codes read in Chinese', () => {
    expect([QUERY_PHASE_WORD.settled, QUERY_RESULT_WORD.answered, CHECK_PHASE_WORD.finished]).toEqual(['已结束', '已回答', '已跑完']);
    expect(RUN_RESULT_WORD.crashed).toBe('中断'); // an attempt that crashed (real data: “第 4 次尝试 · 已结束 · crashed”)
  });

  it('local times: localShortAt, and with seconds for a record list (Asia/Shanghai)', () => {
    expect(localShortAt('2026-11-28T11:22:05Z')).toBe('11-28 19:22');
    expect(localShortAt('2026-11-28T11:22:05Z', true)).toBe('11-28 19:22:05');
    expect([localClockOf('2026-11-28T11:22:05Z'), localClockOf('2026-11-28T11:22:05Z', true)]).toEqual(['19:22', '19:22:05']);
    expect(localFullAt('2026-11-28T11:22:05Z')).toBe('2026-11-28 19:22:05');
  });
});

describe('R9: a line record’s read-only query in Chinese', () => {
  it('the query row reads 只读咨询 · its result, its phase as the state word', () => {
    const record = lvRecordOf({
      executions: [{ kind: 'query', queryRunRef: { runId: 'q1' }, startedAt: '2026-11-28T11:22:05Z', generation: 1, phase: 'settled', outcome: 'answered' }] as never,
      messages: [], messageViews: [], bodies: {}, copies: [], runStepsByRun: new Map(), names: idNamesFrom({ goals: [], lines: [], projects: [], tasks: [] }),
      line: { title: '执行者', taskRef: null, attempt: { ordinal: 1 }, key: { projectId: 'p', sessionId: 's' } } as never,
    });
    expect(record.entries.map((entry) => [entry.label, entry.word])).toEqual([['只读咨询 · 已回答', '已结束']]);
  });
});
