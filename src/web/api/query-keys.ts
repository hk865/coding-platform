/**
 * The cache keys of every Host read (foundation §3.5). The first element is the family `invalidation.ts`
 * reads; a core read keeps its `projectId` second so a project's notices find it. `input` is part of the key
 * (TanStack hashes it as stable JSON), so the same input is the same cached read.
 */
import type { CoreRouteSuffix, CoreScope, WorkbenchPage } from '../../contracts/host-http.js';
import type { SettingsRouteSuffix } from './client.js';

export type WorkbenchPageName = WorkbenchPage['page'];

export const qk = {
  bootstrap: () => ['bootstrap'] as const,
  settings: (route: SettingsRouteSuffix, input: unknown) => ['settings', route, input] as const,
  /** One read of one core route. */
  core: (scope: CoreScope, route: CoreRouteSuffix, input: unknown) =>
    ['core', scope.projectId, scope.workspaceId, route, input] as const,
  /** One composite read of a page (several routes in one query function). */
  page: (page: WorkbenchPageName, params: Readonly<Record<string, string | null>>) => ['page', page, params] as const,
};
