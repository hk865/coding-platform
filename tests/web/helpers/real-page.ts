/**
 * A new page on a real in-process Host (foundation §7.2; the old `tests/ui` `forwardPage` way): `openOnHost` renders a
 * path with the real route table, sends the api runtime's requests to the target's current origin (read on every call,
 * so a reopened Host's address is used), and records every core and settings call with what the page sent and what the
 * Host answered: "what did this click send, and did the real Host take it".
 *
 * The tests run as `tests/web/**\/*-host.test.tsx` in the `web-host` project (`tests/web/host-environment.ts`): jsdom
 * with Node's module transform, so a test imports a Host world directly.
 */
import { cleanup } from '@testing-library/react';
import { onTestFinished } from 'vitest';
import { createApiRuntime } from '../../../src/web/api/runtime.js';
import { renderRoute } from './render.js';

export type HostTarget = { readonly base: string; readonly token: string };
/** `input` is a call's input (a graph write's `request.input`, a settings call's whole body); `meta` a graph write's. */
export type RealCall = {
  route: string; input: Record<string, unknown>; meta: { requestId?: string; expected?: Array<{ ref: unknown; revision: number }> };
  body: Record<string, unknown>; reply: unknown;
};
export type HostPage = ReturnType<typeof openOnHost>;

const CORE = '/api/real/core/';
const SETTINGS = '/api/real/settings/';

/**
 * Opens `path` on the Host at `target`. `close` (the world's) runs when the test ends, after the page's runtime has
 * stopped (hooks run last-registered first); `before` runs ahead of each core and settings call, for example to hold a
 * write in flight until the test releases it.
 */
export function openOnHost(target: HostTarget, path: string,
  options: { close?: () => Promise<void>; before?: (route: string) => Promise<void> } = {}) {
  const calls: RealCall[] = [];
  const recording: typeof fetch = async (input, init) => {
    const url = new URL(String(input), 'http://real.host');
    const route = url.pathname.startsWith(CORE) ? url.pathname.slice(CORE.length)
      : url.pathname.startsWith(SETTINGS) ? 'settings/' + url.pathname.slice(SETTINGS.length) : null;
    if (route !== null && options.before !== undefined) await options.before(route);
    const answer = await fetch(new URL(url.pathname + url.search, new URL(target.base).origin), init);
    if (route === null || route === 'changes' || route === 'bootstrap') return answer;
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
    const request = (body['request'] ?? {}) as Partial<Pick<RealCall, 'input' | 'meta'>>;
    const sent = route.startsWith('settings/') ? body : (body['input'] ?? request.input ?? {}) as RealCall['input'];
    calls.push({ route, input: sent, meta: request.meta ?? {}, body, reply: await answer.clone().json().catch(() => null) });
    return answer;
  };
  if (options.close !== undefined) onTestFinished(options.close);
  const runtime = createApiRuntime({ token: target.token, base: 'http://real.host', fetch: recording });
  return {
    ...renderRoute(path, runtime), calls,
    callsTo: (route: string): RealCall[] => calls.filter((call) => call.route === route),
    /** What the Host answered: `committed`, `queued`, `ready`, `rejected`, … */
    status: (call: RealCall | undefined): unknown => (call?.reply as { status?: unknown } | null)?.status,
    /** Unmounts the page and stops its stream before the test ends (a second page in one test, or a world closed first). */
    close() { cleanup(); runtime.hub.stop(); runtime.queryClient.clear(); },
  };
}

/** `?goal=` plus a line's `lineProject`/`lineSession`, the Member and Chain address. */
export function lineSearch(goalId: string | null, line: { projectId: string; sessionId: string } | null): string {
  const params = new URLSearchParams();
  if (goalId !== null) params.set('goal', goalId);
  if (line !== null) { params.set('lineProject', line.projectId); params.set('lineSession', line.sessionId); }
  const text = params.toString();
  return text === '' ? '' : '?' + text;
}
