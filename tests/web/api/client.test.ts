/**
 * The Host client (foundation §2.3–§2.4): three outcomes, the token only in a header, one small token reread
 * on 403. Expected values come from the old client's rules (`src/ui/host-client.ts`, E3-2 rulings 1, 4, 5, 7)
 * and the spec's 403 rule; each case names the breakage it catches.
 */
import { describe, expect, it } from 'vitest';
import { acceptedReply, committedValue, HostUnreachableError, readyValue, RouteError } from '../../../src/web/api/client.js';
import { writeTextOf } from '../../../src/web/api/error-text.js';
import { createApiRuntime } from '../../../src/web/api/runtime.js';
import { sceneHost } from '../helpers/scene-host.js';

const scope = { projectId: 'p1', workspaceId: 'w1' };
const rejection = { status: 'rejected', code: 'busy', reason: 'at cap', current: { revision: 3 }, detail: { kind: 'cap' } };
const scene = {
  reply: (route: string) => route === 'goals/read' ? { status: 'ready', value: 1 } : route === 'goals/pause' ? rejection : undefined,
};

describe('HostClient', () => {
  it('returns the reply and sends the token only as the header (catches a token in the URL or a missing header)', async () => {
    const host = sceneHost(scene);
    const sent: Array<{ url: string; token: string | null }> = [];
    const runtime = createApiRuntime({
      token: host.token, base: 'http://scene.test',
      fetch: async (input, init) => {
        sent.push({ url: String(input), token: new Headers(init?.headers).get('x-platform-token') });
        return await host.fetch(input, init);
      },
    });
    await expect(runtime.client.post('goals/read', scope, { goalId: 'g' })).resolves.toEqual({ status: 'ready', value: 1 });
    expect(sent).toEqual([{ url: 'http://scene.test/api/real/core/goals/read', token: 'scene-token' }]);
    expect(host.calls).toEqual([{ route: 'goals/read', input: { goalId: 'g' }, body: { scope, input: { goalId: 'g' } } }]);
  });

  it('a refusal is a RouteError with code, HTTP status and the raw body kept (catches losing current/detail)', async () => {
    const error = await sceneHost(scene).runtime().client.post('goals/pause' as never, scope, {}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RouteError);
    expect(error).toMatchObject({ route: 'goals/pause', code: 'busy', reason: 'at cap', httpStatus: 200, rejection });
    const missing = await sceneHost(scene).runtime().client.post('goals/list', scope, {}).catch((caught: unknown) => caught);
    expect(missing).toMatchObject({ code: 'not_found', httpStatus: 404 });
  });

  it('no answer is HostUnreachableError, not a RouteError, so the write text stays generic (catches "outcome unknown" read as a refusal)', async () => {
    const down = await createApiRuntime({ token: 't', fetch: async () => { throw new TypeError('fetch failed'); } })
      .client.post('goals/read', scope, {}).catch((caught: unknown) => caught);
    expect(down).toBeInstanceOf(HostUnreachableError);
    expect(down).not.toBeInstanceOf(RouteError);
    expect(writeTextOf(down)).toBe('写入失败。');
  });

  it('a 403 rereads the small /workbench/ page once and resends with the new token; an unchanged token keeps the 403 (catches board refetches and retry loops)', async () => {
    const host = sceneHost(scene, 'new-token');
    const runtime = host.runtime({ token: 'old-token' });
    const changed: string[] = [];
    runtime.token.onChange(token => changed.push(token));
    const both = await Promise.all([runtime.client.post('goals/read', scope, {}), runtime.client.post('goals/read', scope, {})]);
    expect(both).toEqual([{ status: 'ready', value: 1 }, { status: 'ready', value: 1 }]);
    expect(host.pageReads.count).toBe(1);
    expect(changed).toEqual(['new-token']);

    /* the page still serves the token the API refuses (a scope 403): nothing new to resend with */
    const serve = sceneHost(scene, 'api-token').fetch;
    let reads = 0;
    const refused = await createApiRuntime({
      token: 'page-token', base: 'http://scene.test',
      fetch: async (input, init) => {
        if (!String(input).endsWith('/workbench/')) return await serve(input, init);
        reads += 1;
        return new Response('<meta name="platform-token" content="page-token">');
      },
    }).client.post('goals/read', scope, {}).catch((caught: unknown) => caught);
    expect(refused).toMatchObject({ code: 'forbidden', httpStatus: 403 });
    expect(reads).toBe(1);
  });

  it('reply checks accept only their statuses (catches a rejection read as success)', () => {
    expect(readyValue({ status: 'ready', value: 2 }, 'r')).toBe(2);
    expect(() => readyValue({ status: 'not_ready', reason: 'wait' }, 'r')).toThrow('r failed: not_ready: wait');
    expect(committedValue({ status: 'committed', value: 3 }, 'w')).toBe(3);
    expect(() => committedValue({ status: 'ready', value: 3 }, 'w')).toThrow(RouteError);
    expect(acceptedReply({ status: 'queued', value: 4 }, 'w', ['queued', 'released']).value).toBe(4);
  });
});
