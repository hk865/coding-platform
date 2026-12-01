/**
 * The Goals page's conflict world on a real Host (fe2e2), restored from the deleted `tests/ui/helpers/E3G-world.ts`
 * (`git show 9af8b97c:tests/ui/helpers/E3G-world.ts`, its W1) without the old-page parts: the two seeded Goals each adopt
 * one Plan whose work task lists the same two catalog files, so `goals/conflicts` projects one card. Every state goes
 * through a public route.
 */
import type { GoalRef } from '../../../src/contracts/ledger.js';
import type { PlanRevisionDraft } from '../../../src/contracts/plan.js';
import { ag2bPlanDraft, graphWrite, plain } from '../../helpers/AG2b-collaboration-fixture.js';
import { s6aCardsWorkspace, type S6ACardsWorkspace } from '../../helpers/S6A-cards-fixture.js';
import { S6A_SCOPE, S6A_WORK_ROLE, openS6ARequestWorld, type S6ARequestWorld } from '../../helpers/S6A-request-fixture.js';
import { governS6B } from '../../helpers/S6B1-fixture.js';

/** The two overlapping paths, both in `s6aInitialCatalog`'s module paths. */
export const GOALS_OVERLAP = ['src/ui/views.ts', 'src/app/core-routes.ts'] as const;

/** Unwraps a route answer of the wanted status, else fails naming what was being done. */
function valueOf<T>(answer: unknown, status: string, what: string): T {
  const body = answer as { status?: string; value?: T };
  if (body.status !== status || body.value === undefined) throw new Error(`fe2e2 Goals: ${what}: ${JSON.stringify(answer)}`);
  return body.value;
}

/** One Goal's Plan through `plans/propose` + `plans/apply`, its one work task listing `GOALS_OVERLAP`. */
async function adoptOverlapPlan(ws: S6ACardsWorkspace, goal: GoalRef, label: string, taskId: string): Promise<void> {
  const read = valueOf<{ goal: { revision: number } }>(await ws.post('goals/read', plain(S6A_SCOPE, goal)), 'ready', `read ${goal.goalId}`);
  const draft: PlanRevisionDraft = {
    ...ag2bPlanDraft([taskId]), planId: `e3g-plan-${label}`, goalId: goal.goalId,
    tasks: ag2bPlanDraft([taskId]).tasks.map((task) => task.taskKind === 'work' ? { ...task, plannedFiles: [...GOALS_OVERLAP] } : task),
    assignments: [{ taskId, role: S6A_WORK_ROLE.templateId, instruction: `E3G ${label}` }],
  };
  const proposed = valueOf<{ ref: unknown; revision: number }>(await ws.post('plans/propose', graphWrite(S6A_SCOPE, {
    goalRef: goal, basedOn: null, draft, reason: { text: `E3G ${label}`, sources: [] },
  }, `e3g-plan-${label}-propose`, [{ ref: goal, revision: read.goal.revision }])), 'committed', `propose ${label}`);
  valueOf(await ws.post('plans/apply', graphWrite(S6A_SCOPE, {
    proposalRef: proposed.ref, expectedProposalRevision: proposed.revision, decisionRefs: [],
  }, `e3g-plan-${label}-apply`)), 'committed', `apply ${label}`);
}

/** The catalog maps modules to directory prefixes; the two shared paths are declared as files before the Plans use them. */
async function declareOverlapFiles(ws: S6ACardsWorkspace): Promise<void> {
  const value = valueOf<{ baseline: { ref: unknown; contentDigest: string }; catalog: { ref: unknown } }>(
    await ws.post('architecture/read', plain(S6A_SCOPE, { selection: { kind: 'current' } })), 'ready', 'architecture/read');
  const pinned = valueOf<{ project: { ref: unknown; revision: number }; workspace: { ref: unknown; revision: number } }>(
    await ws.post('workspaces/registration', plain(S6A_SCOPE, { ...S6A_SCOPE })), 'ready', 'workspaces/registration');
  valueOf(await ws.post('architecture/revise', graphWrite(S6A_SCOPE, {
    expected: { catalogRef: value.catalog.ref, baseline: { ref: value.baseline.ref, digest: value.baseline.contentDigest } },
    ops: [{ op: 'add_path', moduleId: 's6a-ui', path: GOALS_OVERLAP[0] }, { op: 'add_path', moduleId: 's6a-core', path: GOALS_OVERLAP[1] }],
    responsibilityMoves: [], reason: 'E3G: declare the two files both plans change',
  }, 'e3g-overlap-catalog', [
    { ref: pinned.project.ref, revision: pinned.project.revision }, { ref: pinned.workspace.ref, revision: pinned.workspace.revision },
  ])), 'committed', 'architecture/revise');
}

/** E3G W1: the two seeded Goals with one overlapping adopted Plan each (`withPlans: false` is W0, no Plan, no card). */
export async function openGoalsWorld(options: { withPlans?: boolean } = {}): Promise<S6ARequestWorld> {
  const world = await openS6ARequestWorld({ backend: 'memory' });
  try {
    await world.createSecretary('e3g-secretary');
    await world.createWorkSession('e3g-work');
    if (options.withPlans === false) return world;
    const ws = s6aCardsWorkspace(world, S6A_SCOPE);
    await governS6B(world, ws, world.goals);
    await declareOverlapFiles(ws);
    await adoptOverlapPlan(ws, world.goals.first, 'one', 'e3g-one-work');
    await adoptOverlapPlan(ws, world.goals.second, 'two', 'e3g-two-work');
    await world.settleDetached();
    return world;
  } catch (error) {
    await world.close().catch(() => undefined);
    throw error;
  }
}
