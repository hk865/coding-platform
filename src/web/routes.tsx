/**
 * The workbench route table (ruling 3), generated from the one page table `WORKBENCH_PAGES`. `/` and any
 * unknown segment go to `main`, keeping the query and the anchor. Until a page is rebuilt its route renders
 * `LegacyPage`: one line and a link to the frozen board the Host still serves (ruling 21).
 */
import { Navigate, Outlet, useLocation, type RouteObject } from 'react-router';
import { WORKBENCH_PAGES, WORKBENCH_PATH, type WorkbenchPage } from '../contracts/host-http.js';
import { ConnectionNote } from './components/status/ConnectionNote.js';
import { HostGate } from './components/status/HostGate.js';

/** The page names of the address table in `docs/refactor/design/frontend-2026-11/README.md`. */
const PAGE_TITLES: Record<WorkbenchPage['page'], string> = {
  Main: '主对话', TaskMap: '任务图', Plan: '计划', Decide: '需要你决定', Done: '交付',
  Member: '成员', Chain: '执行链', Goals: '目标', ArchOverview: '架构图', Settings: '设置',
};

function ToMain() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/main', search, hash }} replace />;
}

/** A page not rebuilt yet: the old board keeps the query (`goal`, `lineProject`…) and the anchor. */
export function LegacyPage({ page }: { page: WorkbenchPage }) {
  const { search, hash } = useLocation();
  const title = PAGE_TITLES[page.page];
  return (
    <main data-page={page.page}>
      <ConnectionNote />
      <p>{title}页还没有搬到新界面，先用旧画板。</p>
      <a href={`${WORKBENCH_PATH}${page.legacyFile}${search}${hash}`}>打开旧的{title}页</a>
    </main>
  );
}

export const routes: RouteObject[] = [
  { index: true, element: <ToMain /> },
  ...WORKBENCH_PAGES.map((page): RouteObject => ({ path: page.route, element: <LegacyPage page={page} /> })),
  { path: '*', element: <ToMain /> },
];

/** The app's routes: every page behind the Host gate (no token, bootstrap loading or failed). */
export const appRoutes: RouteObject[] = [{ element: <HostGate><Outlet /></HostGate>, children: routes }];
