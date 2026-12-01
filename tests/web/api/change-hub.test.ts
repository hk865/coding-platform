/**
 * The change hub and the query cache (lead rulings 6 and 7, foundation §3.4–§3.7). Expected values follow the
 * old refresh loop's tests (E33-3 notices during a read collapse into one later read, E33-4 a stream end keeps
 * the data, marks the page and reconnects in 2 s, E33-5 a failed read is read again in 2 s) and the new rules
 * (project and kinds filter, immutable reads, 429 slow reread, hidden tab). Timers are fake; the stream is a
 * hand-driven `ConnectStream`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryObserver, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { createChangeHub, type PageVisibility } from '../../../src/web/api/change-hub.js';
import { RouteError } from '../../../src/web/api/client.js';
import type { ConnectStream, StreamEnd, StreamHandlers } from '../../../src/web/api/change-stream.js';
import { queryAffected } from '../../../src/web/api/invalidation.js';
import { createQueryClient } from '../../../src/web/api/query-client.js';
import { qk } from '../../../src/web/api/query-keys.js';
import { createTokenSource } from '../../../src/web/api/token.js';

const p1 = { projectId: 'p1', workspaceId: 'w1' };
const p2 = { projectId: 'p2', workspaceId: 'w2' };
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
type Conn = { lastEventId: string | null; signal: AbortSignal; handlers: StreamHandlers; end(how: StreamEnd): void };

function setup(visibility?: PageVisibility) {
  const queryClient = createQueryClient();
  const conns: Conn[] = [];
  const autoEnd: { next: StreamEnd | null } = { next: null };
  const connect: ConnectStream = (lastEventId, signal, handlers) => new Promise<StreamEnd>(resolve => {
    conns.push({ lastEventId, signal, handlers, end: resolve });
    signal.addEventListener('abort', () => resolve('closed'));
    if (autoEnd.next !== null) resolve(autoEnd.next);
  });
  const token = createTokenSource('t1', async () => '<meta name="platform-token" content="t2">');
  const hub = createChangeHub({ queryClient, connect, token, ...(visibility === undefined ? {} : { visibility }) });
  return { queryClient, conns, autoEnd, hub, token };
}

/** An observed (active) read counting its calls; `answer` gets the call number. */
function observe(client: QueryClient, queryKey: QueryKey, answer: (n: number) => unknown = n => n, meta?: Record<string, unknown>) {
  const reads = { count: 0 };
  const observer = new QueryObserver(client, {
    queryKey, ...(meta === undefined ? {} : { meta }),
    queryFn: async () => { reads.count += 1; return await answer(reads.count); },
  });
  observer.subscribe(() => undefined);
  return reads;
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('change hub', () => {
  it('opens one stream from the bootstrap cursor however often it is started (catches two streams under StrictMode)', async () => {
    const { hub, conns, queryClient } = setup();
    const reads = observe(queryClient, qk.core(p1, 'goals/read', {}));
    await tick();
    hub.start('h0000000001');
    hub.start('h0000000001');
    expect(conns.map(conn => conn.lastEventId)).toEqual(['h0000000001']);
    expect(hub.status().state).toBe('connecting');
    conns[0]!.handlers.onOpen();
    await tick();
    expect(hub.status()).toEqual({ state: 'open', tooMany: false });
    expect(reads.count).toBe(2);
  });

  it('E33-4: an end marks the stream down, reconnects 2 s later from the last id, and the reopen reads all (catches a lost cursor or no reread)', async () => {
    const { hub, conns, queryClient } = setup();
    const reads = observe(queryClient, qk.core(p1, 'goals/read', {}));
    hub.start(null);
    conns[0]!.handlers.onOpen();
    conns[0]!.handlers.onFrame({ name: 'change', id: 'h0000000002', data: { projectId: 'p1', kinds: ['goals'] } });
    await tick();
    conns[0]!.end('closed');
    await tick(1_999);
    expect(hub.status()).toEqual({ state: 'down', tooMany: false });
    expect(queryClient.getQueryData(qk.core(p1, 'goals/read', {}))).toBe(reads.count);
    expect(conns).toHaveLength(1);
    await tick(1);
    expect(conns[1]!.lastEventId).toBe('h0000000002');
    const before = reads.count;
    conns[1]!.handlers.onOpen();
    await tick();
    expect(hub.status().state).toBe('open');
    expect(reads.count).toBe(before + 1);
  });

  it('E33-3: notices during a read collapse into exactly one later read, and a notice during a read is never lost (catches cancelRefetch churn)', async () => {
    const { hub, conns, queryClient } = setup();
    const release: Array<() => void> = [];
    const reads = observe(queryClient, qk.core(p1, 'goals/read', {}), n => new Promise(resolve => release.push(() => resolve(n))));
    await tick();
    hub.refetchProject('p1'); // arrives while the first read is out
    release.shift()!();
    await tick();
    expect(reads.count).toBe(2);
    hub.start(null);
    conns[0]!.handlers.onFrame({ name: 'change', id: null, data: { projectId: 'p1', kinds: ['tasks'] } });
    conns[0]!.handlers.onFrame({ name: 'change', id: null, data: { projectId: 'p1', kinds: ['goals'] } });
    while (release.length > 0) { release.shift()!(); await tick(); }
    expect(reads.count).toBe(3);
  });

  it('filters by project and kinds; handle kinds reach only their routes; reset, a changed token and unreadable data read all (catches whole-page rereads)', async () => {
    const { hub, conns, queryClient, token } = setup();
    const reads = {
      goals1: observe(queryClient, qk.core(p1, 'goals/read', {})),
      arch1: observe(queryClient, qk.core(p1, 'architecture/read', {})),
      goals2: observe(queryClient, qk.core(p2, 'goals/read', {})),
      driver1: observe(queryClient, qk.core(p1, 'workflow/driver-read', {})),
      messages1: observe(queryClient, qk.core(p1, 'messages/read', {})),
      bootstrap: observe(queryClient, qk.bootstrap()),
    };
    hub.start(null);
    await tick();
    const counts = () => Object.fromEntries(Object.entries(reads).map(([name, read]) => [name, read.count]));
    const after = async (data: unknown, name = 'change') => {
      const before = counts();
      conns[0]!.handlers.onFrame({ name, id: null, data });
      await tick();
      return Object.keys(reads).filter(key => counts()[key] !== before[key]);
    };
    expect(await after({ projectId: 'p2', kinds: ['goals'] })).toEqual(['goals2']);
    expect(await after({ projectId: 'p1', kinds: ['messages'] })).toEqual(['goals1', 'messages1']);
    expect(await after({ projectId: 'p1', kinds: ['driver'], goalId: 'g' })).toEqual(['driver1']);
    expect(await after({ projectId: 'p1', kinds: ['project'] })).toEqual(['goals1', 'arch1', 'bootstrap']);
    expect(await after({ cursor: null, reason: 'cursor_too_old' }, 'reset')).toEqual(Object.keys(reads));
    expect(await after('not a notice')).toEqual(Object.keys(reads));
    const before = counts();
    await token.refresh();
    await tick();
    expect(Object.keys(reads).filter(key => counts()[key] !== before[key])).toEqual(Object.keys(reads));
  });

  it('ruling 7: an answered message body or final read is never read again; an unanswered body follows messages notices (catches the long-line reread storm)', async () => {
    const { hub, conns, queryClient } = setup();
    const body = observe(queryClient, qk.core(p1, 'messages/body', { id: 'm1' }));
    const steps = observe(queryClient, qk.core(p1, 'executions/steps', { runId: 'r1' }), n => n, { final: true });
    const missing = observe(queryClient, qk.core(p1, 'messages/body', { id: 'm2' }), () => { throw new Error('not_ready'); });
    await tick();
    hub.start(null);
    conns[0]!.handlers.onOpen();
    await tick();
    conns[0]!.handlers.onFrame({ name: 'change', id: null, data: { projectId: 'p1', kinds: ['messages', 'executions'] } });
    await tick();
    expect([body.count, steps.count]).toEqual([1, 1]);
    expect(missing.count).toBe(3);
  });

  it('a 429 keeps reconnecting every 2 s and reads all every 15 s until a stream opens (catches the frozen page)', async () => {
    const { hub, conns, autoEnd, queryClient } = setup();
    const reads = observe(queryClient, qk.core(p1, 'goals/read', {}));
    await tick();
    autoEnd.next = 'too_many_pages';
    hub.start(null);
    await tick();
    expect(hub.status()).toEqual({ state: 'down', tooMany: true });
    await tick(14_999);
    expect(reads.count).toBe(1);
    expect(conns).toHaveLength(8);
    await tick(1);
    expect(reads.count).toBe(2);
    autoEnd.next = null;
    await tick(2_000);
    conns.at(-1)!.handlers.onOpen();
    await tick(30_000);
    expect(hub.status()).toEqual({ state: 'open', tooMany: false });
    expect(reads.count).toBe(3);
  });

  it('a hidden tab closes the stream and stops reconnecting; showing it reconnects and reads all (catches background streams holding Host slots)', async () => {
    let hidden = false;
    let changed: () => void = () => undefined;
    const { hub, conns, queryClient } = setup({ hidden: () => hidden, listen: listener => { changed = listener; return () => undefined; } });
    const reads = observe(queryClient, qk.core(p1, 'goals/read', {}));
    hub.start('h0000000003');
    conns[0]!.handlers.onOpen();
    await tick();
    hidden = true;
    changed();
    await tick(10_000);
    expect(conns[0]!.signal.aborted).toBe(true);
    expect(conns).toHaveLength(1);
    expect(hub.status().state).toBe('idle');
    hidden = false;
    changed();
    expect(conns[1]!.lastEventId).toBe('h0000000003');
    const before = reads.count;
    conns[1]!.handlers.onOpen();
    await tick();
    expect(reads.count).toBe(before + 1);
  });
});

describe('query cache', () => {
  it('E33-5: a failed first read and a failed reread over data are read again 2 s later, one timer per read (catches a page stuck on its error)', async () => {
    const queryClient = createQueryClient();
    let fail = true;
    const reads = observe(queryClient, ['core', 'p1', 'w1', 'goals/read', {}], n => { if (fail) throw new Error('unavailable'); return n; });
    await tick();
    expect(queryClient.getQueryState(['core', 'p1', 'w1', 'goals/read', {}])?.status).toBe('error');
    fail = false;
    await tick(2_000);
    expect(queryClient.getQueryData(['core', 'p1', 'w1', 'goals/read', {}])).toBe(2);
    fail = true;
    await queryClient.refetchQueries();
    await queryClient.refetchQueries();
    expect(queryClient.getQueryData(['core', 'p1', 'w1', 'goals/read', {}])).toBe(2);
    fail = false;
    await tick(2_000);
    expect(reads.count).toBe(5);
    expect(queryClient.getQueryData(['core', 'p1', 'w1', 'goals/read', {}])).toBe(5);
  });

  it('F1b ②: a first read refused for good (not_found, forbidden) waits for 重试; refused over data it is read again in 2 s (catches a page asking for a missing file every 2 s, or shown data frozen on a refusal)', async () => {
    const queryClient = createQueryClient();
    for (const code of ['not_found', 'forbidden']) {
      const key = qk.core(p1, 'goals/read', { code });
      let refuse = true;
      const reads = observe(queryClient, key, n => { if (refuse) throw new RouteError('goals/read', code, ''); return n; });
      await tick(2_000);
      expect(reads.count).toBe(1);
      refuse = false;
      await queryClient.refetchQueries({ queryKey: key });
      expect(queryClient.getQueryData(key)).toBe(2);
      refuse = true;
      await queryClient.refetchQueries({ queryKey: key });
      await tick(2_000);
      expect(reads.count).toBe(4);
    }
  });

  it('a composite page read is stale only for the projects and routes it read; before its first answer, for any notice', () => {
    const query = { queryKey: qk.page('Main', { goal: 'g' }), queryHash: 'h', state: { data: 1 } };
    const dirty = (projectId: string, kinds: Array<'messages' | 'architecture'>) => ({ all: false, projects: new Map([[projectId, new Set(kinds)]]) });
    const touches = new Map([['h', { projects: new Set(['p1']), routes: new Set(['architecture/read']) }]]);
    expect(queryAffected(query, dirty('p1', ['messages']), touches)).toBe(false);
    expect(queryAffected(query, dirty('p1', ['architecture']), touches)).toBe(true);
    expect(queryAffected(query, dirty('p2', ['architecture']), touches)).toBe(false);
    expect(queryAffected(query, dirty('p2', ['messages']), new Map())).toBe(true);
  });
});
