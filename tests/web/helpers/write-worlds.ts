/**
 * Real Host worlds for the write-flow tests of the new pages (`tests/web/pages/*-host.test.tsx`). Each is the world
 * a deleted `tests/ui` row opened (its helper at 9af8b97c is named on each), kept without the old-page helpers:
 * built through public routes only, the model answered by script, nothing read from storage. Every opener closes its
 * world when the build fails.
 */
import type { VersionPin } from '../../../src/contracts/core/identity.js';
import type { GoalRef } from '../../../src/contracts/ledger.js';
import type { PlanRevisionDraft } from '../../../src/contracts/plan.js';
import type { QueryJobRef } from '../../../src/contracts/query-job.js';
import type { DecisionCardV1, DecisionQueueReadV1 } from '../../../src/core/work-graph/model/decision-contracts.js';
import { LOCAL_WORKBENCH_ROLE } from '../../../src/app/runtime-configuration.js';
import { AG2B_WORK_TASK_ID, ag2bPlanDraft, graphWrite, plain } from '../../helpers/AG2b-collaboration-fixture.js';
import { moveKernelAside } from '../../helpers/A2-restart-fixture.js';
import { g8Check, g8NewGoal, g8PlanCall, g8PlanForm, openG8Project } from '../../helpers/G8-world.js';
import { G8B_ROLE } from '../../helpers/G8B-world.js';
import { heartbeatUntil } from '../../helpers/IV-host-fixture.js';
import { crashedUnknownKernel } from '../../helpers/S2C-K-scenario-support.js';
import { ensureProjectPointers, openS6AHostWorld, type S6AHostWorld } from '../../helpers/S6A-host-fixture.js';
import { s6aCardsWorkspace, type S6ACardsWorkspace } from '../../helpers/S6A-cards-fixture.js';
import {
  answeredRound, followUp, initializeProject, newRequest, secretaryAnswer, submitRound, waitForRound, type S6AIdea,
} from '../../helpers/S6A-history-fixture.js';
import {
  S6A_GOAL_1, S6A_SCOPE, S6A_WORK_ROLE, openS6ARequestWorld, type S6ARequestWorld, type S6ASession,
} from '../../helpers/S6A-request-fixture.js';
import { governS6B } from '../../helpers/S6B1-fixture.js';
import { ready } from '../../helpers/S7A-fixture.js';
import { claimWithSecretaryProfile, prepareAttempt, start } from '../../helpers/request-claim-steps.js';
import { openHostScenario, performs, waitFor as readUntil, type HostScenario } from '../../scenarios/harness.js';
import { createFileReplies, editThenText, readCall, redrivePolicy, textReply } from '../../scenarios/support/common.js';

async function guarded<T>(world: { close(): Promise<void> }, build: () => Promise<T>): Promise<T> {
  try {
    return await build();
  } catch (error) {
    await world.close().catch(() => undefined);
    throw error;
  }
}

/* ------------------------------------------------ PA W1/W2 (E3P-world.ts) */

export const PA_IDEAS: readonly S6AIdea[] = [
  { title: 'PA idea 1', detail: 'PA detail 1' },
  { title: 'PA idea 2', detail: 'PA detail 2' },
];

export type PAWorld = { world: S6AHostWorld; secretary: S6ASession; round: QueryJobRef; requestRoot: QueryJobRef };
export type PACandidate = { ref: Record<string, unknown>; revision: number };
export type PAW2 = PAWorld & { v2: PACandidate; v2Round: QueryJobRef };

type CandidateRead = { head: (PACandidate & { ref: { proposalId: string } }) | null; status: string | null };

/** W1: both pointers, one secretary; goal 1's request `PA question` answered with the two `PA_IDEAS`. */
export async function openPAW1(): Promise<PAWorld> {
  const world = await openS6AHostWorld({ backend: 'memory', extraHostOptions: { requestDriver: 'on' } });
  return await guarded(world, async () => {
    await initializeProject(world);
    const secretary = await world.createSecretary('pa-secretary');
    const first = await answeredRound(world, { session: secretary,
      answer: secretaryAnswer({ body: 'PA body', ideas: PA_IDEAS }), submit: newRequest('pa-ask', secretary, 'PA question') });
    await world.settleDetached();
    return { world, secretary, round: first.round, requestRoot: first.requestRoot };
  });
}

/** One complete plan through the real `submit_plan_round` tool (the 6C sample's shape). */
function planCall(callId: string, summary: string, workTitle: string) {
  const plan = {
    stages: [],
    tasks: [
      { taskId: 'pa-work', title: workTitle, requirementLevel: 'required', taskKind: 'work', disposition: 'active',
        scope: { kind: 'goal' }, executionIntent: 'request_execution' },
      { taskId: 'pa-gate', title: 'PA gate', requirementLevel: 'required', taskKind: 'gate', disposition: 'active',
        scope: { kind: 'goal' } },
    ],
    assignments: [{ taskId: 'pa-work', role: S6A_WORK_ROLE.templateId, instruction: 'PA instruction' }],
    obligations: [{ obligationId: 'pa-obligation', title: 'PA delivery', requirementLevel: 'required',
      taskIds: ['pa-work', 'pa-gate'], verificationRequirements: [{ requirementId: 'pa-check', requirementLevel: 'required',
        kind: 'static', description: 'PA static check' }] }],
    taskHierarchy: { parentOf: [] }, executionDag: { dependsOn: [] }, taskRelations: [], inputRequirements: [],
  };
  return { kind: 'calls' as const, calls: [{ callId, name: 'submit_plan_round', args: { answerKind: 'plan', summary, plan } }] };
}

async function candidateOf(world: S6AHostWorld, requestRoot: QueryJobRef): Promise<CandidateRead> {
  return ready<CandidateRead>(await world.post('plans/request-candidate', plain(S6A_SCOPE, {
    goalRef: S6A_GOAL_1, requestRef: requestRoot })), 'plans/request-candidate');
}

/** W2: W1, idea 2 selected; candidate v1 (`PA version one`) adopted; a follow-up leaves the live candidate v2. */
export async function openPAW2(): Promise<PAW2> {
  const w1 = await openPAW1();
  const { world, secretary, requestRoot } = w1;
  return await guarded(world, async () => {
    await world.scripted.script(secretary, [planCall('pa-plan-1', 'PA version one', 'PA work')]);
    const selected = await world.selectIdea({ commandId: 'pa-select', round: w1.round, index: 1 });
    if (selected.status !== 'queued') throw new Error(`PA W2: the selection was refused: ${JSON.stringify(selected)}`);
    await waitForRound(world, requestRoot, selected.followupRound, 'ended');
    const v1 = (await readUntil(() => candidateOf(world, requestRoot), (read) => read.head !== null, 'PA candidate v1')).head!;
    const goal = ready<{ goal: { revision: number } }>(await world.post('goals/read', plain(S6A_SCOPE, S6A_GOAL_1)), 'goals/read');
    const applied = await world.post('plans/apply', graphWrite(S6A_SCOPE, {
      proposalRef: v1.ref, expectedProposalRevision: v1.revision, decisionRefs: [],
    }, 'pa-apply-v1', [{ ref: S6A_GOAL_1, revision: goal.goal.revision }]));
    if ((applied.body as { status?: string }).status !== 'committed') {
      throw new Error(`PA W2: plans/apply v1 was not committed: ${JSON.stringify(applied.body)}`);
    }
    /* `plans/versions` lists by `acceptedAt`, newest first: v2's adoption must come later on the world clock. */
    world.clock.advance(1000);
    await world.scripted.script(secretary, [planCall('pa-plan-2', 'PA version two', 'PA work v2')]);
    const again = await submitRound(world, followUp('pa-again', requestRoot, 'PA change it'));
    await waitForRound(world, requestRoot, again.round, 'ended');
    const v2 = (await readUntil(() => candidateOf(world, requestRoot),
      (read) => read.head !== null && read.head.ref.proposalId !== v1.ref.proposalId, 'PA candidate v2')).head!;
    await world.settleDetached();
    return { ...w1, v2: { ref: v2.ref, revision: v2.revision }, v2Round: again.round };
  });
}

/* ------------------------------------------------ E3G W1 (E3G-world.ts): two Goals' Plans change the same two files */

export const E3G_OVERLAP = ['src/ui/views.ts', 'src/app/core-routes.ts'] as const;
export type E3GWorld = { world: S6ARequestWorld; ws: S6ACardsWorkspace };

async function adoptOverlapPlan(ws: S6ACardsWorkspace, goal: GoalRef, label: string, taskId: string): Promise<void> {
  const read = (await ws.post('goals/read', plain(S6A_SCOPE, goal))) as { value: { goal: { revision: number } } };
  const draft: PlanRevisionDraft = {
    ...ag2bPlanDraft([taskId]), planId: `e3g-plan-${label}`, goalId: goal.goalId,
    tasks: ag2bPlanDraft([taskId]).tasks.map((task) => task.taskKind === 'work' ? { ...task, plannedFiles: [...E3G_OVERLAP] } : task),
    assignments: [{ taskId, role: S6A_WORK_ROLE.templateId, instruction: `E3G ${label}` }],
  };
  const proposed = (await ws.post('plans/propose', graphWrite(S6A_SCOPE, {
    goalRef: goal, basedOn: null, draft, reason: { text: `E3G ${label}`, sources: [] },
  }, `e3g-plan-${label}-propose`, [{ ref: goal, revision: read.value.goal.revision }]))) as
    { status?: string; value?: { ref: unknown; revision: number } };
  if (proposed.status !== 'committed' || proposed.value === undefined) throw new Error(`E3G: ${label} not proposed: ${JSON.stringify(proposed)}`);
  const applied = await ws.post('plans/apply', graphWrite(S6A_SCOPE, {
    proposalRef: proposed.value.ref, expectedProposalRevision: proposed.value.revision, decisionRefs: [],
  }, `e3g-plan-${label}-apply`));
  if ((applied as { status?: string }).status !== 'committed') throw new Error(`E3G: ${label} not adopted: ${JSON.stringify(applied)}`);
}

/** The S6A catalog maps modules to directory prefixes; declare the two files so the architecture map draws them. */
async function declareOverlapFiles(ws: S6ACardsWorkspace): Promise<void> {
  const read = await ws.post('architecture/read', plain(S6A_SCOPE, { selection: { kind: 'current' } })) as
    { value: { baseline: { ref: unknown; contentDigest: string }; catalog: { ref: unknown } } };
  const registration = await ws.post('workspaces/registration', plain(S6A_SCOPE, { ...S6A_SCOPE })) as
    { value: { project: { ref: unknown; revision: number }; workspace: { ref: unknown; revision: number } } };
  const revised = await ws.post('architecture/revise', graphWrite(S6A_SCOPE, {
    expected: { catalogRef: read.value.catalog.ref, baseline: { ref: read.value.baseline.ref, digest: read.value.baseline.contentDigest } },
    ops: [{ op: 'add_path', moduleId: 's6a-ui', path: E3G_OVERLAP[0] }, { op: 'add_path', moduleId: 's6a-core', path: E3G_OVERLAP[1] }],
    responsibilityMoves: [], reason: 'E3G: declare the two files both plans change',
  }, 'e3g-overlap-catalog', [
    { ref: registration.value.project.ref, revision: registration.value.project.revision },
    { ref: registration.value.workspace.ref, revision: registration.value.workspace.revision },
  ]));
  if ((revised as { status?: string }).status !== 'committed') throw new Error(`E3G: catalog not revised: ${JSON.stringify(revised)}`);
}

/** W1: the two seeded Goals, a secretary and a work line, one adopted Plan per Goal listing `E3G_OVERLAP`: one conflict card. */
export async function openE3GW1(): Promise<E3GWorld> {
  const world = await openS6ARequestWorld({ backend: 'memory' });
  return await guarded(world, async () => {
    await world.createSecretary('e3g-secretary');
    await world.createWorkSession('e3g-work');
    const ws = s6aCardsWorkspace(world, S6A_SCOPE);
    await governS6B(world, ws, world.goals);
    await declareOverlapFiles(ws);
    await adoptOverlapPlan(ws, world.goals.first, 'one', 'e3g-one-work');
    await adoptOverlapPlan(ws, world.goals.second, 'two', 'e3g-two-work');
    await world.settleDetached();
    return { world, ws };
  });
}

/** The conflict card's pins as `goals/conflicts` gives them. */
export async function e3gCardPins(world: S6ARequestWorld): Promise<VersionPin[]> {
  const body = (await world.post('goals/conflicts', plain(S6A_SCOPE, { workspace: S6A_SCOPE }))).body as
    { value?: { cards?: Array<{ source?: { pins?: VersionPin[] } }> } };
  const pins = body.value?.cards?.[0]?.source?.pins;
  if (!Array.isArray(pins) || pins.length === 0) throw new Error(`E3G: no conflict card pins: ${JSON.stringify(body)}`);
  return pins;
}

/* ------------------------------------------------ E3D stop worlds (E3D-world.ts): one Host scenario per stop reason */

async function expectCause(h: HostScenario, code: string): Promise<void> {
  const display = await h.goalDisplay();
  const codes = [display.cause, ...display.causes].map((cause) => (cause as { code?: string } | null)?.code);
  if (!codes.includes(code)) throw new Error(`E3D: the Goal does not show ${code}: ${JSON.stringify(display)}`);
}

async function scenarioOf(open: () => Promise<HostScenario>, code: string): Promise<HostScenario> {
  const h = await open();
  return await guarded({ close: () => h.dispose() }, async () => { await expectCause(h, code); return h; });
}

/** C8 cap: every Run creates its own file and the registered check always fails; cap 3 stops after Run 4. */
export async function openCapWorld(): Promise<HostScenario> {
  return await scenarioOf(async () => {
    const h = await openHostScenario({ check: 'fail', script: { replies: [1, 2, 3, 4].flatMap((n) =>
      createFileReplies(`e3d-cap-run-${n}`, `src/e3d-cap-run-${n}.txt`, `E3D cap: Run ${n} tries another fix\n`)) } });
    await h.advance(h.select('e3d-cap', AG2B_WORK_TASK_ID), { invariants: false });
    return h;
  }, 'auto_rework_cap_reached');
}

/** The AG2b grant allows sixteen tool calls per Run; seventeen reads end the Run budget exhausted. */
export async function openBudgetWorld(): Promise<HostScenario> {
  return await scenarioOf(async () => {
    const h = await openHostScenario({ script: { replies: Array.from({ length: 17 }, (_, i) => readCall(`e3d-budget-${i + 1}`)) } });
    await h.advance(h.select('e3d-budget', AG2B_WORK_TASK_ID), { invariants: false });
    return h;
  }, 'budget_exhausted');
}

/** S2C-K: a Run held in its Turn, the Kernel store moved aside, a crash restart: the Run reads outcome_unknown. */
export async function openUnknownWorld(): Promise<HostScenario> {
  return await scenarioOf(async () => {
    const h = await openHostScenario({ automation: redrivePolicy(true), script: { replies: [
      readCall('e3d-unknown'), textReply('E3D unknown: the missing-Kernel Turn is never answered')] } });
    await crashedUnknownKernel(h, 'e3d-unknown-run1', 'missing', () => moveKernelAside(h.database));
    return h;
  }, 'unknown_outcome');
}

/** SMK3b: `t1` ended its Run with its check not started; a restart with the start-up position `ask` interrupts the Goal. */
export async function openInterruptedWorld(): Promise<HostScenario> {
  return await scenarioOf(async () => {
    const h = await openHostScenario({ workIds: ['t1', 't2'], script: { replies: [...editThenText('e3d-interrupted'),
      textReply('E3D interrupted: the person starts the work again')] } });
    const driven = await h.advance(h.select('e3d-interrupted', 't1'), { stopBefore: performs('run_check'), invariants: false });
    if (driven.state !== 'stopped') throw new Error(`E3D: t1 did not stop before its check: ${JSON.stringify(driven.reason)}`);
    await h.restart({ invariants: false });
    return h;
  }, 'interrupted_pending_resume');
}

/** D27's start: the cap world whose stopped Task the person deferred through `plans/propose` + `plans/apply`. */
export async function openDeferredWorld(): Promise<HostScenario> {
  const h = await openCapWorld();
  return await guarded({ close: () => h.dispose() }, async () => {
    const goalRef = { aggregateType: 'Goal' as const, projectId: S6A_SCOPE.projectId, goalId: 'ag2b-goal' };
    const plan = (await h.answer('tasks/query', plain(S6A_SCOPE, { goalRef })) as { value: { plan: Record<string, unknown> } }).value.plan;
    const { ref, revision, goalRef: planGoal, acceptedAt, effectiveCompletionPolicy, effectiveArchitectureBaseline, ...draft } = plan;
    void revision; void planGoal; void acceptedAt; void effectiveCompletionPolicy; void effectiveArchitectureBaseline;
    const goal = await h.answer('goals/read', plain(S6A_SCOPE, goalRef)) as { value: { goal: { revision: number } } };
    const proposed = await h.answer('plans/propose', graphWrite(S6A_SCOPE, { goalRef, basedOn: ref,
      draft: { ...draft, planId: 'e3d-deferred', goalId: goalRef.goalId, planRevision: (plan['planRevision'] as number) + 1,
        tasks: (draft['tasks'] as Array<Record<string, unknown>>).map((task) => task['taskId'] === AG2B_WORK_TASK_ID
          ? { ...task, disposition: 'deferred' } : task) },
      reason: { text: 'E3D: defer the stopped Task', sources: [], affectedTaskIds: [AG2B_WORK_TASK_ID] },
    }, 'e3d-deferred-propose', [{ ref: goalRef, revision: goal.value.goal.revision }])) as
      { status?: string; value?: { ref: unknown; revision: number } };
    if (proposed.status !== 'committed' || proposed.value === undefined) throw new Error(`E3D: deferral not proposed: ${JSON.stringify(proposed)}`);
    const applied = await h.answer('plans/apply', graphWrite(S6A_SCOPE, { proposalRef: proposed.value.ref,
      expectedProposalRevision: proposed.value.revision, decisionRefs: [] }, 'e3d-deferred-apply')) as { status?: string };
    if (applied.status !== 'committed') throw new Error(`E3D: deferral not adopted: ${JSON.stringify(applied)}`);
    await expectCause(h, 'required_task_deferred');
    return h;
  });
}

/** The waiting card naming `taskId` that a public `decisions/queue` read shows. */
export async function taskCardOf(h: HostScenario, taskId: string): Promise<DecisionCardV1> {
  const read = await h.answer('decisions/queue', { scope: S6A_SCOPE, input: { workspace: S6A_SCOPE,
    sections: ['waiting_answer'], page: { limit: 100 } } }) as { value?: { waitingAnswer?: DecisionCardV1[] } };
  const card = read.value?.waitingAnswer?.find((entry) => entry.taskRef?.taskId === taskId);
  if (card === undefined) throw new Error(`E3D: no waiting card names ${taskId}: ${JSON.stringify(read)}`);
  return card;
}

/** The Goal's adopted Plan as `tasks/query` gives it. */
export async function activePlan(h: HostScenario): Promise<{ planId: string; planRevision: number;
  tasks: Array<Record<string, unknown>>; obligations: Array<{ taskIds: string[] }> }> {
  const read = await h.answer('tasks/query', plain(S6A_SCOPE, { goalRef: { aggregateType: 'Goal', projectId: S6A_SCOPE.projectId,
    goalId: 'ag2b-goal' } })) as { value: { plan: Awaited<ReturnType<typeof activePlan>> } };
  return read.value.plan;
}

/* ------------------------------------------------ D44a (E3D-world.ts): a candidate tied to an answered request */

export const E3D_OLD_ANSWER = '旧答复';

/** The project's pointers, a request whose first round answered `旧答复`, then a candidate tied to it. */
export async function openOldAnswerWorld(): Promise<{ world: S6AHostWorld }> {
  const world = await openS6AHostWorld({ backend: 'memory' });
  return await guarded(world, async () => {
    await ensureProjectPointers(world);
    const ws = s6aCardsWorkspace(world, S6A_SCOPE);
    const secretary = await world.createSecretary('e3d-old-secretary');
    const request = await ws.submit({ label: 'e3d-old', goalId: world.goals.first.goalId, recipient: secretary.ref });
    await world.scripted.script(secretary, [{ kind: 'text', text: secretaryAnswer({ body: E3D_OLD_ANSWER }) }]);
    await claimWithSecretaryProfile(world, request.round, secretary, 'e3d-old-claim');
    await start(world, await prepareAttempt(world, request.round, 'e3d-old-prepare'), 'e3d-old-start');
    await world.waitForRequest(request.requestRoot, (view) => view.rounds.some((entry) =>
      entry.ref.queryJobId === request.round.queryJobId && entry.answer === E3D_OLD_ANSWER), 'e3d-old: answered');
    await ws.proposeCandidate({ label: 'e3d-old', goal: world.goals.first, request });
    return { world };
  });
}

/** The waiting cards a public `decisions/queue` read shows. */
export async function waitingCards(world: { post(route: string, body: unknown): Promise<{ body: unknown }> }): Promise<DecisionCardV1[]> {
  const read = (await world.post('decisions/queue', plain(S6A_SCOPE, { workspace: S6A_SCOPE,
    sections: ['waiting_answer'], page: { limit: 100 } }))).body as { value: { waitingAnswer: DecisionCardV1[] } };
  return read.value.waitingAnswer;
}

/* ------------------------------------------------ Y3 (E3D-16-stop-card): a no_new_basis stop on two approved checks */

const codeOf = (card: { source: { key?: string } }): unknown => {
  try { return (JSON.parse(String(card.source.key ?? '')) as { code?: unknown }).code; } catch { return undefined; }
};

/** A G8 project whose executor changes nothing twice: the check `wd-bad` fails, the round stops on no_new_basis. */
export async function openWithdrawWorld(label = 'e3d-wd') {
  const task = label + '-work';
  const project = await openG8Project(label, [g8Check('wd-ok', 'all'), g8Check('wd-bad', 'all', 'false')], 25);
  return await guarded(project, async () => {
    const flow = await g8NewGoal(project, label, [g8PlanCall(`${label}-plan`, g8PlanForm(label, G8B_ROLE))]);
    const head = await project.candidate(flow.goal, flow.requestRoot);
    const applied = await project.apply(flow.goal, head, `${label}-apply`) as { status?: string };
    if (applied.status !== 'committed') throw new Error(`Y3: the plan was not adopted: ${JSON.stringify(applied)}`);
    const executor = await project.line(`${label}-executor`, LOCAL_WORKBENCH_ROLE);
    await project.world.scripted.script(executor, [{ kind: 'text', text: `${label} 第一次，什么都不改` },
      { kind: 'text', text: `${label} 第二次，还是什么都不改` }], project.scope);
    await project.read('workflow/driver-start', { advance: { schemaVersion: 1, goalRef: flow.goal,
      flowId: `${label}-driver`, sessionHint: null, kind: 'select_work', taskId: task }, queryProfileIds: [] });
    await heartbeatUntil(project.world, () => project.read<DecisionQueueReadV1>('decisions/queue', { workspace: project.scope,
      goalRef: flow.goal, sections: ['waiting_answer'], page: { limit: 100 } }), (queue) => queue.waitingAnswer.some((entry) =>
      entry.source.kind === 'goal_cause' && entry.taskRef?.taskId === task && codeOf(entry) === 'no_new_basis'), 600);
    return { project, goal: flow.goal, task };
  });
}

/* ------------------------------------------------ PA W5 and E3P W3 (E3P-world.ts, E3P-3-conflict) */

export const PA_DRAFT_ANSWER = JSON.stringify({ schemaVersion: 2, kind: 'needs_decision', summary: 'PA body',
  questions: ['PA question one'], goalCardDrafts: [{ objective: 'PA goal card', completion: ['PA check one'],
    autonomy: 'every_step', screening: null }] });

/** W5: no Goal, no pointers; one secretary; a request without a Goal answered with one goal card draft. */
export async function openPAW5(): Promise<PAWorld> {
  const world = await openS6AHostWorld({ backend: 'memory', defaultGoals: false, extraHostOptions: { requestDriver: 'on' } });
  return await guarded(world, async () => {
    const secretary = await world.createSecretary('pa-secretary');
    await world.scripted.script(secretary, [{ kind: 'text', text: PA_DRAFT_ANSWER }]);
    const first = await submitRound(world, { commandId: 'pa-ask', goalId: null, text: 'PA question', continues: null,
      recipient: secretary });
    await waitForRound(world, first.requestRoot, first.round, 'ended');
    return { world, secretary, round: first.round, requestRoot: first.requestRoot };
  });
}

/** E3P W3: E3G W1 with the order reversed (goal 2 first), so goal 1 (`ag2b-goal`) is the later Goal of the conflict. */
export async function openPlanConflictWorld(): Promise<E3GWorld> {
  const opened = await openE3GW1();
  return await guarded(opened.world, async () => {
    const list = (await opened.world.post('goals/list', plain(S6A_SCOPE, { workspace: S6A_SCOPE }))).body as
      { value: { goals: Array<{ ref: unknown; revision: number }> } };
    const pins = list.value.goals.map((row) => ({ ref: row.ref, revision: row.revision })) as VersionPin[];
    const answer = (await opened.world.post('goals/reorder', graphWrite(S6A_SCOPE, {
      workspace: S6A_SCOPE, goalOrder: [opened.world.goals.second, opened.world.goals.first],
    }, 'e3p-reorder', [pins[1]!, pins[0]!]))).body as { status?: string };
    if (answer.status !== 'committed') throw new Error(`E3P W3: the reorder did not commit: ${JSON.stringify(answer)}`);
    return opened;
  });
}

/* ------------------------------------------------ Settings S-3 (E3ST-settings-page.test.ts) */

export const SETTINGS_SEED_CHECK = 'settings-check';
export const SETTINGS_PLAN_CHECK = 'settings-plan-check';

/**
 * S-3: a G8 project with two approved checks; the plan check is withdrawn through `settings/checks/withdraw`, then a
 * plan brings it back under the same id (`adoptWithChecks`). `approveAll` is the whole-list approval of the seed
 * answer, the way the old row approved it.
 */
export async function openSettingsChecksWorld() {
  const { adoptWithChecks } = await import('../../helpers/G8B-world.js');
  const project = await openG8Project('settings-ws', [g8Check(SETTINGS_SEED_CHECK, 'all'), g8Check(SETTINGS_PLAN_CHECK, 'all')]);
  return await guarded(project, async () => {
    const goal = (await s6aCardsWorkspace(project.world, project.scope).createGoal('st-s3-goal')).ref;
    const cleared = await project.world.settings('checks/withdraw', { scope: project.scope, checkId: SETTINGS_PLAN_CHECK });
    if (cleared.status !== 'ready') throw new Error(`S-3: the seed withdraw failed: ${JSON.stringify(cleared)}`);
    await adoptWithChecks(project.world, project.scope, goal, 'st-s3-plan',
      [g8Check(SETTINGS_PLAN_CHECK, ['st-s3-plan-work', 'st-s3-plan-gate'])]);
    const approveAll = async () => {
      const approved = await project.world.settings('checks/approve', { scope: project.scope, answerRef: project.seedAnswer,
        checks: [g8Check(SETTINGS_SEED_CHECK, 'all'), g8Check(SETTINGS_PLAN_CHECK, 'all')] });
      if (approved.status !== 'ready') throw new Error(`S-3: the whole-list approval failed: ${JSON.stringify(approved)}`);
    };
    return { project, approveAll };
  });
}
