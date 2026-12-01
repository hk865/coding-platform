/** The Goals board-check scene (7D2 batch 16b): both Goals read `goals/display`,
 * so the first is NEEDS_DECISION with its stopped Task and the second is RUNNING
 * and reads its driver's wait basis.
 *   --scene tests/web/scenes/Goals.scene.mjs */
import { readFileSync } from 'node:fs';
const HAVE = JSON.parse(readFileSync(new URL('./Goals.scene.json', import.meta.url), 'utf8'));
const RUNNING = { phase: 'RUNNING', row: 'GOAL-27', cause: null, causes: [], runStops: null };

/** A completed delivery and the two pieces of work confirmed after it, in workspace order. */
export function followUpGoals(base) {
  const source = { ...base, ref: { ...base.ref, goalId: 'scene-delivered' },
    ordinal: 4, order: 4, objective: '交付检查报告', display: { phase: 'COMPLETED' }, followsCompletedGoal: null };
  return [source, ...['补充报告示例', '整理检查说明'].map((objective, i) => ({
    ...source, ref: { ...base.ref, goalId: 'scene-follow-up-' + (i + 1) }, ordinal: 5 + i, order: 5 + i,
    objective, display: { phase: 'PLANNING' }, activePlanRevision: null,
    followsCompletedGoal: source.ref, autonomy: i === 0 ? 'after_plan_confirmation' : 'every_step',
  }))];
}

export function adviserQueueReply(projectId, goals = []) {
  return { status: 'ready', value: {
    ref: { aggregateType: 'GoalAdviserQueue', projectId }, projectRef: { projectId }, revision: 1,
    entries: goals.map((goal) => ({ goalRef: goal.ref, enqueuedAt: goal.since, screening: null })),
  } };
}
const goals = HAVE.routes['goals/list'].value.goals;
goals.push(...followUpGoals(goals[0]));
export const scene = {
  now: HAVE.now,
  routes: HAVE.routes,
  reply(route, input) {
    if (route === 'goals/read') {
      const goal = goals.find((row) => row.ref.goalId === input.goalId);
      if (goal) return { status: 'ready', value: { goal } };
    }
    if (route !== 'goals/display') return HAVE.routes[route];
    const answer = structuredClone(HAVE.routes['goals/display']);
    if (input?.goalRef?.goalId === 'scene-goal-2') {
      answer.value.goal.ref.goalId = 'scene-goal-2';
      answer.value.display = RUNNING;
    }
    return answer;
  },
};
