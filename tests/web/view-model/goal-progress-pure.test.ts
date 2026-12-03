import { describe, expect, it } from 'vitest';
import { taskProgressOf } from '../../../src/web/view-model/goals.js';

/** Polish 121-178 package 1: the Goal bar's n/m counts the Tasks the task map draws. A cancelled or superseded Task is
 * not on the map, so it is in neither number; a deferred one is on the map and not satisfied. A pure row (A5). */
const task = (taskId: string, effectivePhase: string, disposition = 'active') =>
  ({ ref: { taskId }, definition: { taskId }, disposition, effectivePhase, eligibility: { eligible: false } });

describe('the Goal bar’s progress', () => {
  it('leaves cancelled and superseded Tasks out of both numbers', () => {
    const graph = { tasks: [task('t1', 'satisfied'), task('t2', 'running'), task('t3', 'satisfied', 'cancelled'),
      task('t4', 'pending', 'superseded'), task('t5', 'ready', 'deferred')] };
    expect(taskProgressOf(graph)).toEqual({ done: 1, total: 3 });
  });
});
