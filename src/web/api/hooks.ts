/**
 * The React side of the api layer (foundation §3.8): the provider, the read hooks (each read is one cached
 * query; freshness comes from the change hub) and the write hooks (a success reads that project again).
 * Pages never call `fetch` or the client directly outside these hooks and their `queries.ts`/`actions.ts`.
 */
import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from 'react';
import {
  hashKey, QueryClientProvider, useMutation, useQuery, type UseMutationResult, type UseQueryResult,
} from '@tanstack/react-query';
import type { BootstrapResponse, CoreRouteSuffix, CoreScope } from '../../contracts/host-http.js';
import type { StreamStatus } from './change-hub.js';
import {
  acceptedReply, committedValue, readyValue, type GraphWriteRequest, type HostClient, type RouteError,
  type SettingsRouteSuffix,
} from './client.js';
import type { Touch } from './invalidation.js';
import { qk, type WorkbenchPageName } from './query-keys.js';
import type { ApiRuntime } from './runtime.js';

const ApiContext = createContext<ApiRuntime | null>(null);

export function ApiProvider({ runtime, children }: { runtime: ApiRuntime; children: ReactNode }) {
  return createElement(ApiContext.Provider, { value: runtime },
    createElement(QueryClientProvider, { client: runtime.queryClient }, children));
}

export function useApi(): ApiRuntime {
  const runtime = useContext(ApiContext);
  if (runtime === null) throw new Error('useApi needs an ApiProvider above it');
  return runtime;
}

export function useBootstrap(): UseQueryResult<BootstrapResponse, RouteError> {
  const { client } = useApi();
  return useQuery({ queryKey: qk.bootstrap(), queryFn: ({ signal }) => client.bootstrap(signal) });
}

/** A scope that is still `null` (nothing chosen yet) keeps the read off. `final: true` marks a read that never
 * changes once answered (an ended Run's steps); `refetchInterval` is the live Run's 5 s poll (§3.4 rule 10). */
export function useCoreQuery<T>(scope: CoreScope | null, route: CoreRouteSuffix, input: unknown,
  options: { enabled?: boolean; final?: boolean; refetchInterval?: number | false } = {},
): UseQueryResult<T, RouteError> {
  const { client } = useApi();
  return useQuery({
    queryKey: qk.core(scope ?? { projectId: '', workspaceId: '' }, route, input),
    queryFn: async ({ signal }) => readyValue<T>(await client.post(route, scope as CoreScope, input, signal), route),
    enabled: scope !== null && (options.enabled ?? true),
    meta: { final: options.final === true },
    refetchInterval: options.refetchInterval ?? false,
  });
}

export function useSettingsQuery<T>(route: SettingsRouteSuffix = 'snapshot', input: unknown = {}): UseQueryResult<T, RouteError> {
  const { client } = useApi();
  return useQuery({
    queryKey: qk.settings(route, input),
    queryFn: async ({ signal }) => readyValue<T>(await client.settings(route, input, signal), route),
  });
}

/** The client a composite read gets: every call notes its project and route, so the hub can tell which
 * notices make this page read stale (foundation §3.5). */
function recordingClient(client: HostClient, touch: Touch): HostClient {
  return {
    post(route, scope, input, signal) {
      touch.projects.add(scope.projectId); touch.routes.add(route);
      return client.post(route, scope, input, signal);
    },
    write(route, scope, request, signal) {
      touch.projects.add(scope.projectId); touch.routes.add(route);
      return client.write(route, scope, request, signal);
    },
    settings(route, input, signal) { touch.routes.add(`settings/${route}`); return client.settings(route, input, signal); },
    bootstrap(signal) { touch.routes.add('bootstrap'); return client.bootstrap(signal); },
  };
}

export function usePageQuery<T>(page: WorkbenchPageName, params: Readonly<Record<string, string | null>>,
  read: (client: HostClient, signal: AbortSignal) => Promise<T>): UseQueryResult<T, RouteError> {
  const { client, hub } = useApi();
  const queryKey = qk.page(page, params);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const touch: Touch = { projects: new Set(), routes: new Set() };
      const value = await read(recordingClient(client, touch), signal);
      hub.touches.set(hashKey(queryKey), touch);
      return value;
    },
  });
}

type GraphWriteVars = { scope: CoreScope; input: unknown; expected: GraphWriteRequest['meta']['expected']; requestId?: string };

/** A graph write: success is `committed` unless `accept` names other statuses. Retrying the same click passes
 * its first `requestId` again. */
export function useGraphWrite<TValue>(route: CoreRouteSuffix, options: { accept?: readonly string[] } = {}):
  UseMutationResult<TValue, RouteError, GraphWriteVars> {
  const { client, hub } = useApi();
  return useMutation({
    mutationFn: async ({ scope, input, expected, requestId }: GraphWriteVars) => {
      const reply = await client.write(route, scope, {
        input, meta: { requestId: requestId ?? `${route}-${globalThis.crypto.randomUUID()}`, expected },
      });
      return (options.accept === undefined ? committedValue(reply, route) : acceptedReply(reply, route, options.accept).value) as TValue;
    },
    onSuccess: (_value, { scope }) => hub.refetchProject(scope.projectId),
  });
}

/** A plain write; `accept` lists its success statuses (foundation §1.2). */
export function usePlainWrite<TValue>(route: CoreRouteSuffix, accept: readonly string[]):
  UseMutationResult<TValue, RouteError, { scope: CoreScope; input: unknown }> {
  const { client, hub } = useApi();
  return useMutation({
    mutationFn: async ({ scope, input }: { scope: CoreScope; input: unknown }) =>
      acceptedReply(await client.post(route, scope, input), route, accept).value as TValue,
    onSuccess: (_value, { scope }) => hub.refetchProject(scope.projectId),
  });
}

/** A settings write answers `ready`; the settings and bootstrap reads are read again after it. */
export function useSettingsWrite<TValue>(route: SettingsRouteSuffix): UseMutationResult<TValue, RouteError, unknown> {
  const { client, queryClient } = useApi();
  return useMutation({
    mutationFn: async (input: unknown) => readyValue<TValue>(await client.settings(route, input), route),
    onSuccess: () => queryClient.invalidateQueries(
      { predicate: query => query.queryKey[0] === 'settings' || query.queryKey[0] === 'bootstrap' },
      { cancelRefetch: false }),
  });
}

export function useStreamStatus(): StreamStatus {
  const { hub } = useApi();
  return useSyncExternalStore(hub.subscribe, hub.status);
}

/** The failure of a read the page still shows older data for (E3-3 ruling 5), or `null`. */
export function useRereadError(): unknown {
  const { queryClient } = useApi();
  const cache = queryClient.getQueryCache();
  return useSyncExternalStore(
    listener => cache.subscribe(listener),
    () => cache.getAll().find(query => query.getObserversCount() > 0 && query.state.error !== null
      && query.state.data !== undefined)?.state.error ?? null,
  );
}
