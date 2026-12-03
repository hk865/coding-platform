/**
 * Member spec Q13 (lead 12-01): a line's record keeps the real instants' order, not the shown 'MM-DD HH:mm' text —
 * across a new year the text sorts January before December. Catches a sort on the shown stamp coming back.
 */
import { describe, expect, it } from 'vitest';
import { lvRecordOf } from '../../../src/web/view-model/main.js';
import { idNamesFrom } from '../../../src/web/view-model/text.js';

const query = (runId: string, startedAt: string, generation: number) =>
  ({ kind: 'query', queryRunRef: { runId }, startedAt, generation, phase: 'answered', outcome: null });
const line = { title: '执行者', taskRef: null, attempt: { ordinal: 1 }, key: { projectId: 'p', sessionId: 's' } };

describe('Q13 record order', () => {
  it('orders two records across a new year by time, whatever the shown stamps say', () => {
    const record = lvRecordOf({
      executions: [query('january', '2027-01-02T12:00:00.000Z', 1), query('december', '2026-12-30T12:00:00.000Z', 2)] as never,
      messages: [], messageViews: [], bodies: {}, copies: [], line: line as never, runStepsByRun: new Map(),
      names: idNamesFrom({ goals: [], lines: [], projects: [], tasks: [] }),
    });
    expect(record.entries.map((entry) => entry.id)).toEqual(['december', 'january']);
    expect(record.entries[1]!.start.slice(0, 2)).toBe('01');
  });
});
