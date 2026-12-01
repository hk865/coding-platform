/**
 * Real-Host worlds for the task map's detail writes (fe2e2), restored from the deleted old rows without their old-page
 * parts (`git show 9af8b97c:tests/ui/<file>`): P2-T34's secretary hold (P1's H3 world, only the one hold), GAPB-4's
 * same-module gate (S7C with its first Task held at a real model request) and E34-11's pinnable line (PL's two-stage
 * world with one satisfied Task). Every state comes from a public route or the published owner the old rows used.
 */
import type { TaskExecutionRecord } from '../../../src/core/work-graph/model/execution-read-contracts.js';
import type { ModuleOverlapGateV1 } from '../../../src/core/work-graph/persistence/module-overlap-gate-codecs.js';
import type { GoalRef } from '../../../src/contracts/ledger.js';
import { plain } from '../../helpers/AG2b-collaboration-fixture.js';
import { openP1World, type P1World } from '../../helpers/P1-round-fixture.js';
import { write } from '../../helpers/P1-reads.js';
import { adoptPLTwoStageSkeleton, openPLWorkflowWorld, satisfyPLTask, type PLWorkflowWorld } from '../../helpers/PL-workflow-fixture.js';
import { OPERATOR, S6A_SCOPE, S6A_WORK_ROLE } from '../../helpers/S6A-request-fixture.js';
import { createS6BLine } from '../../helpers/S6B1-fixture.js';
import { checkConfiguration, ready, sessionOf, setS7AAutonomy } from '../../helpers/S7A-fixture.js';
import { openS7C1World, type S7C1World } from '../../helpers/S7C-member-fixture.js';

/** P2-T34's world cut to one hold: P1's running world (`every_step`), the secretary's hold on `p1-tb`. */
export async function openHoldWorld(): Promise<P1World> {
  const p1 = await openP1World({ backend: 'memory', running: true, autonomy: 'every_step' });
  try {
    const [, s] = await p1.holdRounds([p1.lines.A, p1.lines.S], 'fe2e2-hold');
    const placed = await p1.world.platform.claimHolds.place(s.ctx, write({ taskRef: p1.task.tB, reason: 'P1 H3 secretary hold' }, 'fe2e2-hold'));
    if ((placed as { status?: string }).status !== 'committed') throw new Error(`fe2e2: the hold was not placed: ${JSON.stringify(placed)}`);
    return p1;
  } catch (error) {
    await p1.close().catch(() => undefined);
    throw error;
  }
}

/** GAPB-4's literals: the waiting Task and the module its gate is on. */
export const GATE = { task: 'Independent work s7c-m2', moduleId: 's6a-core' } as const;

/** GAPB-4: `s7c-m1` held at its model request (running), `s7c-m2` waiting behind one real gate on `s6a-core`. */
export async function openGateWorld(): Promise<{ w: S7C1World; gate: ModuleOverlapGateV1 }> {
  const w = await openS7C1World({ backend: 'memory', firstRun: 'held' });
  try {
    if (w.plan === null) throw new Error('fe2e2: the S7C world has no adopted Plan');
    const execution = ready<TaskExecutionRecord>(await w.world.post('executions/read', plain(S6A_SCOPE, w.run.runRef)), 'the running Run');
    const opened = await w.world.platform.overlapGates.openOverlapGate(w.world.systemContext(), {
      goalRef: w.goal, task: w.tasks[1]!, moduleId: GATE.moduleId,
      running: [{ task: w.tasks[0]!, run: w.run.runRef, startCursor: execution.run.startedSince }],
      planRevision: w.plan.planRevision, waitingAttempt: 'none',
    });
    if (opened.status !== 'opened') throw new Error(`fe2e2: the gate did not open: ${JSON.stringify(opened)}`);
    return { w, gate: opened.gate };
  } catch (error) {
    await w.close().catch(() => undefined);
    throw error;
  }
}

/** E34-11: PL's two-stage skeleton, autonomy after plan confirmation, one line that satisfied `e34-11-a` (it has activity). */
export async function openPinWorld(): Promise<{ world: PLWorkflowWorld; goal: GoalRef }> {
  const world = await openPLWorkflowWorld({ backend: 'memory', label: 'e34-11',
    extraHostOptions: { checks: checkConfiguration({ kind: 'human', id: OPERATOR.id }) } });
  try {
    await adoptPLTwoStageSkeleton(world.main, world.goal, { label: 'e34-11', stageOneTaskIds: ['e34-11-a'] });
    await setS7AAutonomy(world.world, world.goal, 'after_plan_confirmation');
    const line = await sessionOf(world.world, await createS6BLine(world.main, { label: 'e34-11-line', role: S6A_WORK_ROLE,
      tasks: [{ projectId: world.goal.projectId, goalId: world.goal.goalId, taskId: 'e34-11-a' }] }));
    await satisfyPLTask(world.world, world.goal, 'e34-11-a', line, 'e34-11');
    return { world, goal: world.goal };
  } catch (error) {
    await world.close().catch(() => undefined);
    throw error;
  }
}
