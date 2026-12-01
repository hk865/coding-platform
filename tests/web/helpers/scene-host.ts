/**
 * A fake Host answering from a scene (foundation §7.2): the same `scene.reply(route, input, body)` modules the
 * board screenshots use (`tests/web/scenes/*.scene.mjs`), turned into a `fetch` for `createApiRuntime`. Core
 * routes answer `scene.reply(route, input, body)`, settings routes `scene.reply('settings/' + route, body)`,
 * bootstrap `scene.reply('bootstrap')`; `undefined` is a 404. `/workbench/` serves the current token, the
 * change stream is a `FakeStream`, and every route call is recorded for "what did this click send".
 */
import { createApiRuntime, type ApiRuntime } from '../../../src/web/api/runtime.js';
import { createFakeStream, type FakeStream } from './change-stream.js';

export type Scene = { now?: string; reply(route: string, input?: unknown, body?: unknown): unknown };
export type RecordedCall = { route: string; input: unknown; body: unknown };

export type SceneHost = {
  /** The Host's current token; change it to play a Host restart. */
  token: string;
  readonly calls: RecordedCall[];
  readonly pageReads: { count: number };
  /** Every request path, in order. */
  readonly requests: string[];
  readonly stream: FakeStream;
  readonly fetch: typeof fetch;
  /** A runtime on this host, starting from `token` (default: the host's) and the given visibility. */
  runtime(options?: { token?: string | null; visibility?: Parameters<typeof createApiRuntime>[0]['visibility'] }): ApiRuntime;
};

const json = (status: number, value: unknown) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

export function sceneHost(scene: Scene, token = 'scene-token'): SceneHost {
  const stream = createFakeStream();
  const calls: RecordedCall[] = [];
  const pageReads = { count: 0 };
  const requests: string[] = [];
  const host: SceneHost = {
    token, calls, pageReads, requests, stream,
    fetch: async (input, init) => {
      const url = new URL(String(input), 'http://scene.test');
      const headers = new Headers(init?.headers);
      requests.push(url.pathname);
      if (url.pathname === '/workbench/') {
        pageReads.count += 1;
        return new Response(`<!doctype html><meta name="platform-token" content="${host.token}">`, { status: 200 });
      }
      if (headers.get('x-platform-token') !== host.token) {
        return json(403, { status: 'rejected', code: 'forbidden', reason: 'the local platform token is missing or stale' });
      }
      const route = url.pathname.replace(/^\/api\/real\/(core|settings)\//, '');
      if (url.pathname === '/api/real/core/changes') return stream.open(headers.get('last-event-id'), init?.signal ?? undefined);
      if (url.pathname === '/api/real/core/bootstrap') return answer(scene.reply('bootstrap'));
      const body: unknown = JSON.parse(String(init?.body ?? 'null'));
      const settings = url.pathname.startsWith('/api/real/settings/');
      const routeInput = settings ? body : (body as { input?: unknown; request?: unknown }).input
        ?? (body as { request?: unknown }).request;
      calls.push({ route: settings ? `settings/${route}` : route, input: routeInput, body });
      return answer(settings ? scene.reply(`settings/${route}`, body, body) : scene.reply(route, routeInput, body));
    },
    runtime(options = {}) {
      return createApiRuntime({
        token: options.token === undefined ? host.token : options.token,
        base: 'http://scene.test',
        fetch: host.fetch,
        ...(options.visibility === undefined ? {} : { visibility: options.visibility }),
      });
    },
  };
  const answer = (reply: unknown) => reply === undefined
    ? json(404, { status: 'rejected', code: 'not_found', reason: 'the scene has no answer' })
    : json(200, reply);
  return host;
}
