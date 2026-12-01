/**
 * Real-Host worlds for the Chain and Member write flows (fe2e2), restored from the deleted `tests/ui/helpers/E3C-world.ts`
 * and `E3M-world.ts` (`git show 9af8b97c:tests/ui/helpers/…`) without their old-page parts. Every state comes from a
 * public route or the public Workflow; the S7C world (`openS7C1World`) is the line/execution world.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SessionRef } from '../../../src/contracts/core/identity.js';
import type { RunRef } from '../../../src/contracts/dispatch.js';
import type { GoalRef } from '../../../src/contracts/ledger.js';
import type { TaskRow } from '../../../src/contracts/task-graph.js';
import { asRecord, asText } from '../../../src/web/view-model/values.js';
import { advanceUntil, submitControl } from '../../helpers/A2-restart-fixture.js';
import {
  AG2B_SCOPE, AG2B_WORK_TASK_ID, ag2bChecksConfiguration, ag2bPlanDraft, graphWrite, plain,
} from '../../helpers/AG2b-collaboration-fixture.js';
import { s6aCardsWorkspace } from '../../helpers/S6A-cards-fixture.js';
import { S6A_SCOPE, type S6ARequestWorld } from '../../helpers/S6A-request-fixture.js';
import { createS6BLine } from '../../helpers/S6B1-fixture.js';
import { valueOf } from '../../helpers/S6B3-fixture.js';
import { sessionOf } from '../../helpers/S7A-fixture.js';
import { S7C1_CREATE_ROLE, type S7C1World } from '../../helpers/S7C-member-fixture.js';
import { checkRevisionOf, openHostScenario, type HostScenario } from '../../scenarios/harness.js';
import { NO_REDRIVE, editThenText, readCall, selectedRun } from '../../scenarios/support/common.js';

/** E3C §1.2's two checks: `chain-lint` always passes, `chain-unit` fails until its file exists. */
function registerChainChecks(s7c: S7C1World): void {
  const host = s7c.world;
  const base = ag2bChecksConfiguration({ actor: host.ag2b.actor, revision: checkRevisionOf(2) });
  const one = base.checks[0]!;
  host.platform.registerCheckConfiguration({ configuration: { ...base, checks: [
    { ...one, checkId: 'chain-lint', command: 'node -e "process.exit(0)"' },
    { ...one, checkId: 'chain-unit', command: 'test -f chain-unit.pass' },
  ] } });
}

/** One check round on `taskId`'s Run through the public Workflow, up to and through `finalize_checks`. */
async function runChecksRound(s7c: S7C1World, goal: GoalRef, line: SessionRef, taskId: string, flowId: string): Promise<void> {
  const finalize = await advanceUntil(s7c.world.ag2b, { schemaVersion: 1, goalRef: goal, flowId, sessionHint: line,
    kind: 'select_work', taskId }, 'finalize_checks');
  valueOf((await s7c.world.post('workflow/advance', plain(S6A_SCOPE, finalize))).body, 'ready', 'finalize_checks');
}

/** E3C §1.2: one failing check round on `s7c-m1`'s ended Run, so the Task is failed and a person may requeue it. */
export async function failChainTask(s7c: S7C1World): Promise<void> {
  registerChainChecks(s7c);
  await runChecksRound(s7c, s7c.goal, s7c.lines.module.ref, 's7c-m1', 'e3c-round-1');
}

/** `tasks/query`'s row of `taskId` under `goal` (a public read). */
export async function taskRowOf(world: S6ARequestWorld, goal: GoalRef, taskId: string): Promise<TaskRow> {
  const graph = valueOf<{ tasks: TaskRow[] }>((await world.post('tasks/query', plain(S6A_SCOPE, { goalRef: goal }))).body,
    'ready', `the task graph of ${goal.goalId}`);
  const row = graph.tasks.find((entry) => entry.ref.taskId === taskId);
  if (row === undefined) throw new Error(`fe2e2: ${taskId} is not in ${goal.goalId}'s graph`);
  return row;
}

export async function goalRevisionOf(world: S6ARequestWorld, goal: GoalRef): Promise<number> {
  return valueOf<{ goal: { revision: number } }>((await world.post('goals/read', plain(S6A_SCOPE, goal))).body,
    'ready', `the Goal ${goal.goalId}`).goal.revision;
}

/** E3C-24's title of the second Goal's task. */
export const CHAIN_B_TITLE = 'Chain B task';

/**
 * E3C §1.2 跨目标世界: the S6A world's second Goal gets one task `Chain B task` (public `plans/propose`/`apply`), an
 * executor line responsible for it, a Run through `workflow/advance` and a failing check round, so the task is failed.
 */
export async function seedCrossGoalLine(s7c: S7C1World): Promise<{ goal: GoalRef; line: SessionRef; run: RunRef }> {
  const host = s7c.world;
  const main = s6aCardsWorkspace(host, S6A_SCOPE);
  const goal = host.goals.second;
  const taskId = 'chain-b';
  const draft = ag2bPlanDraft([taskId]);
  const proposal = valueOf<{ ref: unknown; revision: number }>((await host.post('plans/propose', graphWrite(S6A_SCOPE, {
    goalRef: goal, basedOn: null, reason: { text: 'E3C cross-goal plan', sources: [] },
    draft: { ...draft, planId: 'e3c-plan-b', goalId: goal.goalId,
      tasks: draft.tasks.map((task) => task.taskId === taskId ? { ...task, title: CHAIN_B_TITLE } : task),
      assignments: [{ taskId, role: S7C1_CREATE_ROLE.templateId, instruction: 'E3C chain-b' }] },
  }, 'e3c-plan-b-propose', [{ ref: goal, revision: await goalRevisionOf(host, goal) }]))).body, 'committed', 'the B Plan proposal');
  valueOf((await host.post('plans/apply', graphWrite(S6A_SCOPE, {
    proposalRef: proposal.ref, expectedProposalRevision: proposal.revision, decisionRefs: [],
  }, 'e3c-plan-b-apply'))).body, 'committed', 'the B Plan adoption');
  const task = { projectId: goal.projectId, goalId: goal.goalId, taskId };
  const line = await sessionOf(host, await createS6BLine(main, { label: 'e3c-b', role: S7C1_CREATE_ROLE, tasks: [task] }));
  await host.scripted.script(line, [{ kind: 'text', text: 'E3C chain-b answer' }]);
  registerChainChecks(s7c);
  await runChecksRound(s7c, goal, line.ref, taskId, 'e3c-b-round-1');
  const row = await taskRowOf(host, goal, taskId);
  if (row.execution === null) throw new Error('fe2e2: the B task has no Run');
  return { goal, line: line.ref, run: row.execution };
}

/** The seeded executor line of `ag2b-work`, read from `lines/list`. */
export async function workLineOf(h: HostScenario): Promise<SessionRef> {
  const list = asRecord(asRecord(await h.answer('lines/list', plain(AG2B_SCOPE, { workspace: AG2B_SCOPE })))['value']);
  const rows = Array.isArray(list['rows']) ? list['rows'] : [];
  const row = rows.map(asRecord).find((entry) => (Array.isArray(entry['responsibleNow']) ? entry['responsibleNow'] : [])
    .some((brief) => asText(asRecord(asRecord(brief)['task'])['taskId']) === AG2B_WORK_TASK_ID));
  if (row === undefined) throw new Error(`fe2e2: no line is responsible for ${AG2B_WORK_TASK_ID}: ${JSON.stringify(list)}`);
  return row['key'] as SessionRef;
}

/**
 * E3M W4 (A7-control.test.ts:243-268): a real Host scenario whose first model request pauses the Run; the pause lands
 * at the safe point and the Workflow waits, so the line is paused with 继续 open. `src/e3m-change.ts` (three lines) is
 * written into the git workspace before any page opens.
 */
export async function openPausedRun(): Promise<{ h: HostScenario; line: SessionRef; run: RunRef }> {
  let h: HostScenario | undefined;
  const scenario = await openHostScenario({ automation: NO_REDRIVE, gitWorkspace: true, script: {
    replies: [readCall('e3m-w4'), ...editThenText('e3m-w4')],
    duringReply: async (index) => {
      if (index !== 0 || h === undefined) return;
      await submitControl(h.host, await selectedRun(h), 'pause', 'operator pause', 'e3m-w4-pause');
    } } });
  h = scenario;
  const first = await scenario.advance(scenario.select('e3m-w4', AG2B_WORK_TASK_ID));
  if (first.state !== 'waiting') throw new Error(`fe2e2 W4: the paused Run did not wait: ${first.state}`);
  await mkdir(join(scenario.root, 'src'), { recursive: true });
  await writeFile(join(scenario.root, 'src/e3m-change.ts'), 'export const e3mOne = 1;\nexport const e3mTwo = 2;\nexport const e3mThree = 3;\n');
  return { h: scenario, line: await workLineOf(scenario), run: await selectedRun(scenario) };
}

/** A scenario's live Host as a page target (read on every call). */
export const scenarioTarget = (h: HostScenario) => ({ get base() { return h.host.base; }, get token() { return h.host.token; } });
