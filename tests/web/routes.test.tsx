/**
 * Foundation scaffold (frontend-2026-11 ruling 3, ruling 21; foundation §8.1): every page address of the README
 * table opens its route, and until the page is rebuilt the route links to the frozen board with the query and
 * the anchor kept; `/` and an unknown address go to `main`. Expected addresses are copied from the README table.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from './helpers/render.js';
import { sceneHost } from './helpers/scene-host.js';

const ADDRESS_TABLE: Array<[route: string, title: string, board: string]> = [
  ['main', '主对话', 'Main.dc.html'],
  ['tasks', '任务图', 'TaskMap.dc.html'],
  ['plan', '计划', 'Plan.dc.html'],
  ['decide', '需要你决定', 'Decide.dc.html'],
  ['done', '交付', 'Done.dc.html'],
  ['member', '成员', 'Member.dc.html'],
  ['chain', '执行链', 'Chain.dc.html'],
  ['goals', '目标', 'Goals.dc.html'],
  ['architecture', '架构图', 'ArchOverview.dc.html'],
  ['settings', '设置', 'Settings.dc.html'],
];

/** The app as the browser runs it (behind the Host gate), on a Host that only answers bootstrap. */
function open(entry: string) {
  const host = sceneHost({ reply: route => route === 'bootstrap' ? { workspaces: [], review: null, changesHead: null } : undefined });
  return renderRoute(entry, host.runtime()).router;
}

describe('workbench routes before any page is rebuilt', () => {
  it.each(ADDRESS_TABLE)('/%s links to the old %s board with the query and anchor', async (route, title, board) => {
    open(`/${route}?goal=g-1&lineProject=p-1#delivery`);
    const link = await screen.findByRole('link', { name: `打开旧的${title}页` });
    expect(link).toHaveAttribute('href', `/workbench/${board}?goal=g-1&lineProject=p-1#delivery`);
  });

  it('the entry goes to main and keeps the query', async () => {
    const router = open('/?goal=g-2#live');
    expect(await screen.findByRole('link', { name: '打开旧的主对话页' }))
      .toHaveAttribute('href', '/workbench/Main.dc.html?goal=g-2#live');
    expect(router.state.location).toMatchObject({ pathname: '/main', search: '?goal=g-2', hash: '#live' });
  });

  it('an unknown address goes to main', async () => {
    const router = open('/TaskMap?goal=g-3');
    await screen.findByRole('link', { name: '打开旧的主对话页' });
    expect(router.state.location).toMatchObject({ pathname: '/main', search: '?goal=g-3' });
  });
});
