/**
 * The one table of the pages, keyed by route: every route of `WORKBENCH_PAGES` has its new page (the type makes a
 * missing one a compile error). Each entry loads the page's own bundle chunk on first visit; `routes.tsx` wraps them
 * in `lazy` behind the Host gate. Plain data (no JSX).
 */
import type { ComponentType } from 'react';
import type { WorkbenchPage } from '../../contracts/host-http.js';

type PageChunk = () => Promise<{ default: ComponentType }>;

export const REBUILT_PAGES: Record<WorkbenchPage['route'], PageChunk> = {
  main: async () => ({ default: (await import('./Main/MainPage.js')).MainPage }),
  tasks: async () => ({ default: (await import('./TaskMap/index.js')).TaskMapPage }),
  plan: async () => ({ default: (await import('./Plan/PlanPage.js')).PlanPage }),
  decide: async () => ({ default: (await import('./Decide/DecidePage.js')).DecidePage }),
  settings: async () => ({ default: (await import('./Settings/SettingsPage.js')).SettingsPage }),
  done: async () => ({ default: (await import('./Done/DonePage.js')).DonePage }),
  member: async () => ({ default: (await import('./Member/MemberPage.js')).MemberPage }),
  chain: async () => ({ default: (await import('./Chain/ChainPage.js')).ChainPage }),
  goals: async () => ({ default: (await import('./Goals/GoalsPage.js')).GoalsPage }),
  architecture: async () => ({ default: (await import('./ArchOverview/ArchOverviewPage.js')).ArchOverviewPage }),
};
