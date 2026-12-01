/**
 * The TaskMap board-check scene for stopping a run and releasing a module gate. `TaskMap.scene.json` is the
 * static scene: T13 is running `scene-run-1`, its line has an available cancel control, and
 * `graph/detail` answers so a selected Task keeps its detail. Stopping the run draws 停止请求中.
 * 取消传播 waits for 重新入队与失败类别 to finish with the same module. Two pages opened
 * before release can show the stale revision refusal on the second page.
 * Open it with
 *   --scene tests/web/scenes/TaskMap.scene.mjs --query '?goal=g1'
 * The JSON alone still opens the page and the confirm card; without this wrapper the answer
 * stays `running` and the 停止请求中 state cannot be reached.
 */
import { readFileSync } from 'node:fs';

const HELPER = (await import('../helpers/task-map-scene.ts')).scene;
const HAVE = JSON.parse(readFileSync(new URL('./TaskMap.scene.json', import.meta.url), 'utf8'));
const RUN = 'scene-run-1';
const READ = HAVE.routes['executions/read'];
// Open either ended goal to see the same finished task with one or zero unconfirmed requests.
const pendingByGoal = new Map([['scene-delivered', 1], ['scene-delivered-clear', 0]]);
function endedGoalReply(route, goalId) {
  const goalRef = { ...HAVE.routes['goals/read'].value.goal.ref, goalId };
  if (route === 'main/read') return { status: 'ready', value: {
    goalId, pendingSourceRequests: pendingByGoal.get(goalId), requests: [], cards: [], notices: [], next: null,
  } };
  if (route === 'goals/read' || route === 'goals/display') {
    const answer = structuredClone(HAVE.routes[route]);
    Object.assign(answer.value.goal, { ref: goalRef, objective: '交付检查报告' });
    if (route === 'goals/display') answer.value.display.phase = 'COMPLETED';
    return answer;
  }
  if (route === 'tasks/query') {
    const graph = HAVE.routes[route].value;
    const first = graph.tasks[0];
    const task = { ...first, ref: { ...first.ref, goalId } };
    return { status: 'ready', value: { ...graph, tasks: [task], plan: { ...graph.plan, goalRef,
      stages: graph.plan.stages.slice(0, 1), tasks: [task.definition], executionDag: { dependsOn: [] } } } };
  }
  if (route === 'graph/hover') return { status: 'ready', value: {
    ...HAVE.routes[route].value, goalRef, tasks: [], groups: [],
  } };
}
let cancelled = false;
const waiting = { projectId: 'ple34b', goalId: 'g1', taskId: 'T16' };
const module = { ref: { projectId: waiting.projectId, moduleId: 'execution-lifecycle' }, name: '执行生命周期', paths: [] };
let gate = {
  ref: { aggregateType: 'ModuleOverlapGate', ...waiting, moduleId: module.ref.moduleId },
  revision: 2, workspaceId: 'scene', waiting, moduleId: module.ref.moduleId,
  running: [{ task: { ...waiting, taskId: 'T13' }, run: { aggregateType: 'Run', projectId: waiting.projectId,
    goalId: waiting.goalId, runId: RUN }, startCursor: 'c0000000001' }],
  noteRequest: null, release: null,
};

/* D42-2: one page of two anchors (one unclaimed, one picked up) for the
   selected Task's 关系; the Task itself is the first one a test selects. */
const anchor = (id, cause, changed, picked) => ({
  anchor: {
    ref: { aggregateType: 'SessionAnomalyAnchor', projectId: 'ple34b', goalId: 'g1', runId: id },
    revision: 1, schemaVersion: 1, workspaceId: 'scene',
    task: { projectId: 'ple34b', goalId: 'g1', taskId: 'T15' },
    planRef: { aggregateType: 'PlanRevision', projectId: 'ple34b', planId: 'ple34b-scene-plan' },
    lineHead: { projectId: 'ple34b', sessionId: 'T15' }, sessionRef: { projectId: 'ple34b', sessionId: 'T15' },
    role: { projectId: 'ple34b', roleId: 'executor' }, runRef: { aggregateType: 'Run', projectId: 'ple34b', goalId: 'g1', runId: id },
    attemptRef: { attemptId: id + '-attempt' }, cause,
    archiveRequestId: 'scene-archive', archiveRequestReceipt: {},
    archivedBy: { kind: 'human', id: 'scene' }, recordedAt: '2026-10-04T13:50:00+08:00',
    changedFiles: changed, resultVerification: 'not_checked',
  },
  line: { key: { projectId: 'ple34b', sessionId: 'T15' }, duty: 'executor',
    name: { source: 'running_task', primary: '执行者 · 启动核对', extraCount: 0, tasks: [], complete: true },
    status: { own: 'idle' } },
  problem: null, pickedUpBy: picked,
});
const KNOWN = { source: 'kernel', status: 'known', confirmed: ['src/scene-anchor.txt'], possible: [],
  omitted: 0, baseCommit: null, runBaselineKnown: false, reason: null };
const ANOMALIES = { status: 'ready', value: { section: 'anomalies', items: [
  anchor('scene-anchor-1', 'archive_interrupted', KNOWN, null),
  anchor('scene-anchor-2', 'retired_archive', { ...KNOWN, status: 'unavailable', confirmed: [], source: 'unknown' },
    { aggregateType: 'Run', projectId: 'ple34b', goalId: 'g1', runId: 'scene-run-2' }),
], nextCursor: null, sourceCursor: 'c0000000001' } };
const ROUNDS = { status: 'ready', value: { chain: { rounds: [
  { ordinal: 1, roundRef: { aggregateType: 'VerificationRound', projectId: 'ple34b', workspaceId: 'scene', goalId: 'g1', taskId: 'T15', runId: 's15-check', roundId: 's15-check' },
    revision: 1, status: 'finalized', displayStatus: 'incomplete', outcome: 'INCONCLUSIVE',
    counts: { total: 2, pass: 0, fail: 0, inconclusive: 2, pending: 0, executing: 0, interrupted: 0 }, failingCheckIds: [] },
  { ordinal: 2, roundRef: { aggregateType: 'VerificationRound', projectId: 'ple34b', workspaceId: 'scene', goalId: 'g1', taskId: 'T15', runId: 's15-check', roundId: 's15-check' },
    revision: 1, status: 'open', displayStatus: 'running', outcome: null,
    counts: { total: 2, pass: 0, fail: 0, inconclusive: 1, pending: 1, executing: 0, interrupted: 0 }, failingCheckIds: [] },
] } } };

export const scene = {
  now: HAVE.now,
  routes: HAVE.routes,
  reply(route, input) {
    const goalId = input?.goalRef?.goalId ?? input?.goalId;
    if (pendingByGoal.has(goalId)) {
      const answer = endedGoalReply(route, goalId);
      if (answer) return answer;
    }
    if (route === 'goals/overlap-gates') return { status: 'ready', value: { gates: [gate], nextCursor: null } };
    if (route === 'goals/overlap-release') {
      if (input.revision !== gate.revision) return { status: 'rejected', code: 'revision_conflict', reason: 'gate changed' };
      gate = { ...gate, revision: gate.revision + 1, release: { by: { kind: 'human', id: 'scene' },
        at: HAVE.now, commandId: input.commandId, reason: input.reason, revision: input.revision } };
      return { status: 'released', gate };
    }
    if (route === 'architecture/read') return { status: 'ready', value: { catalog: { catalog: { modules: [module] } } } };
    if (route === 'controls/submit') {
      cancelled = true;
      return HAVE.routes['controls/submit'];
    }
    if (route === 'graph/detail' && input.section === 'anomalies') {
      const items = ANOMALIES.value.items.filter(({ anchor }) => anchor.task.taskId === input.node.ref.taskId);
      return { status: 'ready', value: { ...ANOMALIES.value, items } };
    }
    if (route === 'verification/round') return ROUNDS;
    if (route === 'graph/detail') {
      const answer = HELPER.reply(route, input);
      if (input && input.section) answer.value.section = input.section;
      const task = answer.value.task;
      if (input.section === 'summary' && ['T13', 'T16'].includes(task?.task.taskId)) {
        task.module = module.ref;
        task.plannedModules = [module.ref];
      }
      return answer;
    }
    if (route === 'executions/read') {
      const runId = input && input.runId ? input.runId : RUN;
      if (!cancelled || runId !== RUN) return READ;
      const answer = structuredClone(READ);
      answer.value.run.controlState = { desiredState: 'cancelled' };
      return answer;
    }
    return HAVE.routes[route];
  },
};
