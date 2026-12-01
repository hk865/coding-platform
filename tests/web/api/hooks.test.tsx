/**
 * The read hooks' cache keys (lead ruling 12-01): an `orNull` read takes `not_found` as the value `null` (boot
 * `readLineFacts`: a Goal without a graph), a plain read of the same route and input takes it as a failure.
 */
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, onTestFinished } from 'vitest';
import { ApiProvider, useCoreQueries, useCoreQuery } from '../../../src/web/api/hooks.js';
import { sceneHost } from '../helpers/scene-host.js';

const SCOPE = { projectId: 'p1', workspaceId: 'w1' };
const INPUT = { goalRef: { aggregateType: 'Goal', projectId: 'p1', goalId: 'g2' } };

describe('read hooks', () => {
  it('an orNull read and a plain read of one route and input keep their own answers (catches one cache key for both: a missing graph read as a failure, or a failure as no graph)', async () => {
    const runtime = sceneHost({ reply: () => ({ status: 'rejected', code: 'not_found', reason: '' }) }).runtime();
    onTestFinished(() => { runtime.hub.stop(); runtime.queryClient.clear(); });
    const wrapper = ({ children }: { children: ReactNode }) => <ApiProvider runtime={runtime}>{children}</ApiProvider>;
    const { result } = renderHook(() => ({
      orNull: useCoreQueries('tasks/query', [{ scope: SCOPE, input: INPUT }], { orNull: true })[0]!,
      plain: useCoreQuery(SCOPE, 'tasks/query', INPUT),
    }), { wrapper });
    await waitFor(() => expect(result.current.plain.isError).toBe(true));
    expect(result.current.orNull.isSuccess).toBe(true);
    expect(result.current.orNull.data).toBeNull();
    expect(result.current.plain.error?.code).toBe('not_found');
  });
});
