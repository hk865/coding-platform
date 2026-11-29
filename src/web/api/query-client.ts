/**
 * The query cache defaults (foundation §3.7). Freshness comes only from the change stream (`staleTime:
 * Infinity`, no focus or reconnect refetch). A failed read is read again 2 s later while a page still shows it
 * (E3-3 ruling 5, lead ruling 6: a first read and a reread alike), one timer per query; the page shows the
 * error at once, with "重试" when it has no data yet (E3-2 ruling 6), so TanStack's own retry stays off.
 */
import { QueryCache, QueryClient } from '@tanstack/react-query';

const READ_RETRY_MS = 2_000;

export function createQueryClient(): QueryClient {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const queryCache = new QueryCache({
    onError(_error, query) {
      if (timers.has(query.queryHash)) return;
      timers.set(query.queryHash, setTimeout(() => {
        timers.delete(query.queryHash);
        if (query.getObserversCount() > 0) void client.refetchQueries({ queryKey: query.queryKey, exact: true });
      }, READ_RETRY_MS));
    },
  });
  const client: QueryClient = new QueryClient({
    queryCache,
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        gcTime: 5 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: true,
      },
      mutations: { retry: false },
    },
  });
  return client;
}
