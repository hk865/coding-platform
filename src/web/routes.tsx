/**
 * The workbench route table (ruling 3), generated from the one page table `WORKBENCH_PAGES`. `/` and any
 * unknown segment go to `main`, keeping the query and the anchor. Every route loads its new page from
 * `REBUILT_PAGES` on first visit (all ten pages are rebuilt; the old boards stay where the Host serves them, ruling 21).
 */
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { Navigate, Outlet, useLocation, type RouteObject } from 'react-router';
import { WORKBENCH_PAGES, type WorkbenchPage } from '../contracts/host-http.js';
import { HostGate } from './components/status/HostGate.js';
import { PageLoading } from './components/status/PageStates.js';
import { REBUILT_PAGES } from './pages/rebuilt.js';

/** One `lazy` per route, made once, so a page's chunk loads on its first visit only. */
const LAZY_PAGES = new Map<WorkbenchPage['route'], LazyExoticComponent<ComponentType>>(
  WORKBENCH_PAGES.map((page) => [page.route, lazy(REBUILT_PAGES[page.route])]),
);

function ToMain() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/main', search, hash }} replace />;
}

export const routes: RouteObject[] = [
  { index: true, element: <ToMain /> },
  ...WORKBENCH_PAGES.map((page): RouteObject => {
    const Page = LAZY_PAGES.get(page.route)!;
    return { path: page.route, element: <Suspense fallback={<PageLoading />}><Page /></Suspense> };
  }),
  { path: '*', element: <ToMain /> },
];

/** The app's routes: every page behind the Host gate (no token, bootstrap loading or failed). */
export const appRoutes: RouteObject[] = [{ element: <HostGate><Outlet /></HostGate>, children: routes }];
