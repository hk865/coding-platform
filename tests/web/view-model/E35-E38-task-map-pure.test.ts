/**
 * The task map adapter cases of the old board tests that never rendered the board (E35-4 4.5-4.7 and 4.11, E36-1's
 * first four, E36-2's last, E38-R10's adapter table), moved here at the switch with their assertions unchanged; the
 * board-rendering cases of the same files were deleted with the old runtime (README ruling 22). The scene is the
 * E3-5 task map scene (`tests/web/helpers/task-map-scene.ts`).
 */
import { describe, expect, it } from 'vitest';
import { adaptTaskMap, adaptTaskMapDetail, adaptTaskMapTime, type TaskMapLineRead, type TaskMapSummaryRead, type TaskMapTrackLineRead,
  type TaskMapTrackPageRead } from '../../../src/web/view-model/task-map.js';
import { scene } from '../helpers/task-map-scene.js';
import { textOf } from '../../../src/web/view-model/text.js';

type Row = Record<string, unknown>;
const value = <T,>(route: string, input: Row = {}): T => (scene.reply(route, input) as unknown as { value: T }).value;

const summaryOf = (task: Record<string, unknown>, taskId = 't') =>
  ({ section: 'summary', task: { task: { taskId }, ...task } }) as unknown as TaskMapSummaryRead;
const catalog = { modules: [{ ref: { moduleId: 'core' }, name: '核心', paths: ['src/core'] }], containment: { parentOf: [] } };
const CORE = [{ projectId: 'p', moduleId: 'core' }];
const X = 'src/core/x.ts';
const Y = 'src/core/y.ts';
const Z = 'src/core/z.ts';
const W = 'lib/w.ts';
/** `actualFiles` as `graph/detail` sends it (ExecutedFileV1: runRef, path, certainty). */
const ran = (...files: Array<[string, 'definite' | 'possible', string?]>) =>
  ({ availability: 'available', value: files.map(([path, certainty, runId = 'r1']) => ({ runRef: { runId }, path, certainty })) });
const detailOf = (task: Record<string, unknown>, state: string, taskId = 't') =>
  adaptTaskMapDetail(summaryOf(task, taskId), [], null, catalog, state, '', null, '', [], null, null)!;

describe('E35-4 the detail (adapter)', () => {
  it('E35-4 4.5 a planned module without files is one 计划要改 group named by the module', () => {
    /* Named mutations: a planned module without files is skipped; a catalog module with paths: [] is dropped. */
    const summary = { section: 'summary', task: { task: { taskId: 't' }, plannedModules: [{ projectId: 'p', moduleId: 'm1' }] } } as TaskMapSummaryRead;
    const catalog = { modules: [{ ref: { moduleId: 'm1' }, name: '调度', paths: [] }] };
    expect(adaptTaskMapDetail(summary, [], null, catalog, 'pending')!.files)
      .toEqual([{ crumb: '调度', files: [{ path: '', name: '调度', certainty: 'planned', tag: '计划要改' }] }]);
  });

  it('E35-4 4.6 the disposition row says who changed it, in which plan, to what and why', () => {
    /* Named mutation: the disposition row writes its word only. */
    const detail = (by: string, at: string, text: string) => adaptTaskMapDetail({ section: 'summary', task: { task: { taskId: 't' }, disposition: 'deferred' } } as TaskMapSummaryRead,
      [], null, null, 'deferred', '', { to: 'deferred', actor: { kind: by }, reason: { text } }, at)!.disposition;
    expect([detail('human', '10-03 10:00', '先做别的'), detail('agent', '', '')]).toEqual([
      { word: '已延后', text: '由 人工 于计划 10-03 10:00 改为 已延后：先做别的' }, { word: '已延后', text: '由 Agent 改为 已延后' }]);
  });

  it('E35-4 4.7 a rework line reads 第 n 次 · who · class · reason', () => {
    /* Named mutation: print the rework code reason (auto-rework:check_failed#1); this row is also 1.3's. */
    const rework = { entries: [{ automatic: true, autoCount: 1, failureClass: 'check_failed', reason: 'auto-rework:check_failed#1', requestedAt: '' },
      { automatic: false, requestedBy: { kind: 'human' }, failureClass: 'interrupted', reason: '重跑', requestedAt: '' },
      { automatic: false, requestedBy: { kind: 'agent' }, failureClass: 'run_failed', reason: '换做法', requestedAt: '' }] };
    const graph = { plan: { stages: [], executionDag: { dependsOn: [] } }, tasks: [{ definition: { taskId: 't', title: 'T' }, effectivePhase: 'failed', rework }] };
    expect(adaptTaskMap(value('goals/read'), graph, value('goals/display')).tasks[0]!.rework.map(textOf))
      .toEqual(['第 1 次 · 系统自动 · 检查未通过', '第 2 次 · 人工 · 平台中断 · 重跑', '第 3 次 · Agent · 执行失败 · 换做法']);
  });

  it('E35-4 4.11 the Goal’s owner adds the working, else the paused lines', () => {
    /* Named mutation: the Goal's owner leaves out the other lines. */
    const goalOwner = (working: number, paused: number) => adaptTaskMap(value('goals/read'), { plan: { stages: [], executionDag: { dependsOn: [] } }, tasks: [] },
      value('goals/display'), { hover: { groups: [{ node: { kind: 'goal' }, owners: [{ name: { primary: '秘书' }, status: { own: 'standby' } }],
        workingLines: { status: 'exact', value: working }, pausedLines: { status: 'exact', value: paused } }] } }).dag.goalOwner;
    expect([goalOwner(2, 1), goalOwner(0, 1), goalOwner(0, 0)]).toEqual(['秘书 · 待命，另有 2 条工作线工作中', '秘书 · 待命，另有 1 条工作线已暂停', '秘书 · 待命']);
  });
});

describe('E36-1 the detail and the track (adapter)', () => {
  it.each([
    ['the planned module itself', 'src/app/server/a.ts', ['app-server'], '实际改过'],
    ['a child of the planned module', 'src/app/server/sse/b.ts', ['app-server'], '实际改过'],
    ['the planned module’s parent', 'src/app/c.ts', ['app-server'], '实际改过 · 不在计划里'],
    ['an unrelated module', 'src/ui/d.ts', ['app-server'], '实际改过 · 不在计划里'],
    ['a Task with no planned module', 'src/ui/d.ts', [], '实际改过'],
  ])('E36-1 an executed file in %s is judged against the planned modules (prototype:3382)', (_, path, planned, tag) => {
    /* Named mutation: compare the moduleId only, not the planned module's children (the child row reads 不在计划里). */
    const catalog = { modules: [['app', 'src/app'], ['app-server', 'src/app/server'], ['app-server-sse', 'src/app/server/sse'], ['ui-files', 'src/ui']]
      .map(([id, p]) => ({ ref: { moduleId: id }, name: id, paths: [p] })),
    containment: { parentOf: [['app', 'app-server'], ['app-server', 'app-server-sse']].map(([p, c]) => ({ parent: { moduleId: p }, child: { moduleId: c } })) } };
    const summary = summaryOf({ plannedModules: planned.map((moduleId) => ({ moduleId })), actualFiles: { availability: 'available', value: [{ path, certainty: 'definite' }] } });
    expect(adaptTaskMapDetail(summary, [], null, catalog, 'running')!.files.flatMap((g) => g.files).find((f) => f.path === path)!.tag).toBe(tag);
  });

  it.each([
    ['pending', 'request_execution', { eligible: true, reasons: [] }, 'claimable'],
    ['pending', 'request_execution', { eligible: false, reasons: [{ code: 'goal_not_active' }] }, 'pending'],
    ['ready', 'request_execution', { eligible: false, reasons: [{ code: 'goal_not_active' }] }, 'pending'],
    ['pending', 'plan_only', { eligible: false, reasons: [{ code: 'task_planning_only' }] }, 'future'],
  ])('E36-1 a %s %s Task with the platform’s eligibility %j is drawn %s (E3I:142, UIW:96)', (phase, intent, eligibility, st) => {
    /* Named mutation: back to "only ready is claimable" (the first and third rows turn). */
    const graph = { plan: { stages: [], executionDag: { dependsOn: [] } }, tasks: [{ definition: { taskId: 't', title: 't', executionIntent: intent }, effectivePhase: phase, eligibility }] };
    expect(adaptTaskMap(value('goals/read'), graph, value('goals/display')).tasks[0]!.st).toBe(st);
  });

  it('E36-1 an overlap on a file names the file, not its path (prototype:3400)', () => {
    /* Named mutation: the file branch writes shared.path whole. */
    const risks = [{ items: [{ task: { taskId: 'T06' }, title: '检查轮次写入收口', shared: { kind: 'file', path: 'src/a/b.ts' } }], nextCursor: null }];
    expect(adaptTaskMapDetail(summaryOf({}), [], null, null, 'pending', '', null, '', risks)!.overlaps[0]!.text).toBe('检查轮次写入收口 · b.ts（没有连线）');
  });

  it('E36-1 a run bar carries the Host’s reason verbatim; a check bar carries none', () => {
    /* Named mutation: the projection drops the run's reason. */
    const page = value<TaskMapTrackPageRead>('activity/track'); const lines = value<TaskMapLineRead & { rows: TaskMapTrackLineRead[] }>('lines/list');
    page.bars.forEach((bar) => { if ((bar as Row).kind === 'check') (bar as Row).reason = 'check reason'; });
    const bars = adaptTaskMapTime([page], null, null, lines.rows, scene.now, lines.counts).rows.flatMap((row) => row.bars);
    expect([bars.find((bar) => bar.id.includes('/s18/'))!.reason, bars.find((bar) => bar.kind === 'check')!.reason]).toEqual(['检查链测试超时，命令没有返回（系统自动重新入队（1/3））', '']);
  });
});

describe('E36-2 ordinals (adapter)', () => {
  it('E36-2 负责 adds 第 n 次尝试 after a line, never after 未分配; the detail carries the row’s attemptOrdinal', () => {
    /* Named mutation: 未分配 gets the ordinal too. */
    const graph = { plan: { stages: [], executionDag: { dependsOn: [] } }, tasks: [{ definition: { taskId: 't', title: 't' }, effectivePhase: 'running', attemptOrdinal: 4 }] };
    const line = [{ name: { primary: '执行者 · SSE 推送' }, status: { own: 'working' } }];
    const owner = (owners: Row[]) => adaptTaskMap(value('goals/read'), graph, value('goals/display'), { hover: { tasks: [{ task: { taskId: 't' }, owners }] } }).dag.owners.t;
    const detail = (task: Row) => adaptTaskMapDetail({ section: 'summary', task: { task: { taskId: 't' }, ...task } } as TaskMapSummaryRead, [], null, null, 'running', '', null, '', [], 4)!;
    expect([owner(line), owner([]), detail({ responsibleNow: line }).owner, detail({ responsibleNow: line }).attemptOrdinal, detail({ responsibility: 'none' }).owner])
      .toEqual(['执行者 · SSE 推送 · 工作中，第 4 次尝试', '未分配', '执行者 · SSE 推送 · 工作中，第 4 次尝试', 4, '未分配']);
  });
});

/* Named mutations (the row's, spec §7 R10): with a list, 不在计划里 is still judged by module (清单外，在模块里: z reads
   实际改过); with a list, the planned module's row is still written (只计划 gets one more row). Each cell names its own below. */
describe('E38-R10 the adapter: planned files in 架构 (spec §3.4, §3.6)', () => {
  it.each([
    /* 只计划. Named mutation: in src/web/view-model/task-map.ts the planned-module loop (base :805) still runs when the
       Task has a list: a first row { path: '', name: '核心', certainty: 'planned', tag: '计划要改' }; red at the files toEqual. */
    ['只计划', { plannedFiles: [X, Y], plannedModules: CORE }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'planned', tag: '计划要改' }, { path: Y, name: 'y.ts', certainty: 'planned', tag: '计划要改' }] }], 2],
    /* 计划且改过. Named mutation: an executed file on the list is tagged without the “计划要改 · ” prefix (x reads
       实际改过); red at the files toEqual. */
    ['计划且改过', { plannedFiles: [X, Y], plannedModules: CORE, actualFiles: ran([X, 'definite']) }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'definite', tag: '计划要改 · 实际改过' }, { path: Y, name: 'y.ts', certainty: 'planned', tag: '计划要改' }] }], 2],
    /* 计划且可能改过. Named mutation: the list's prefix branch writes the definite word whatever the certainty (x reads
       计划要改 · 实际改过); red at the files toEqual. */
    ['计划且可能改过', { plannedFiles: [X], actualFiles: ran([X, 'possible']) }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'possible', tag: '计划要改 · 可能改过' }] }], 1],
    /* 清单外，在模块里. Named mutation: with a list, 不在计划里 is still judged by module (base :836, z is in the
       planned module core): z reads 实际改过; red at the files toEqual. */
    ['清单外，在模块里', { plannedFiles: [X], plannedModules: CORE, actualFiles: ran([Z, 'definite']) }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'planned', tag: '计划要改' }, { path: Z, name: 'z.ts', certainty: 'definite', tag: '实际改过 · 不在计划里' }] }], 1],
    /* 清单外，可能改过 (ruling 12: x's row is there too). Named mutation: 不在计划里 still needs a planned module (base
       :836's `planned.size > 0`, “a plan without modules says nothing”): z reads 可能改过; red at the files toEqual. */
    ['清单外，可能改过', { plannedFiles: [X], actualFiles: ran([Z, 'possible']) }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'planned', tag: '计划要改' }, { path: Z, name: 'z.ts', certainty: 'possible', tag: '可能改过 · 不在计划里' }] }], 1],
    /* 两条记录. Named mutation: a listed file takes the certainty of its first executed record (an `executed.find`
       instead of base :815-:822's “one definite makes it 实际改过”): x reads possible, 计划要改 · 可能改过; red at the files toEqual. */
    ['两条记录', { plannedFiles: [X], actualFiles: ran([X, 'possible', 'r1'], [X, 'definite', 'r2']) }, [{ crumb: '核心', files: [
      { path: X, name: 'x.ts', certainty: 'definite', tag: '计划要改 · 实际改过' }] }], 1],
    /* 不归模块. Named mutation: a listed file in no catalog module is grouped under the prototype's
       当前架构里还没有（计划新建） (prototype:3379; spec §3.6 and Q23 keep 未归入模块); red at the files toEqual. */
    ['不归模块', { plannedFiles: [W] }, [{ crumb: '未归入模块', files: [{ path: W, name: 'w.ts', certainty: 'planned', tag: '计划要改' }] }], 1],
    /* 没写清单 (E3-6 unchanged). Named mutation: the planned-module row is dropped for every Task, a list or not (the
       loop at base :805 removed): only z is left; red at the files toEqual. At the base the files sentence is green and
       the plannedFileCount sentence red (the field does not exist yet). */
    ['没写清单', { plannedFiles: [], plannedModules: CORE, actualFiles: ran([Z, 'definite']) }, [{ crumb: '核心', files: [
      { path: '', name: '核心', certainty: 'planned', tag: '计划要改' }, { path: Z, name: 'z.ts', certainty: 'definite', tag: '实际改过' }] }], 0],
  ])('E38-R10 %s', (_, task, files, count) => {
    const detail = detailOf(task, 'running');
    expect(detail.files).toEqual(files);
    /* Named mutation (count): plannedFileCount counts the rows at certainty planned, not the list (计划且改过 reads 1,
       计划且可能改过 and 两条记录 read 0, 没写清单 reads 1 for the module row); red here. */
    expect(detail.plannedFileCount).toBe(count);
  });
});
