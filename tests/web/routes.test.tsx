/**
 * Foundation scaffold (frontend-2026-11 ruling 3; foundation §8.1): `/` and an unknown address go to `main`, keeping
 * the query and the anchor. Every page route loads its new page (`src/web/pages/rebuilt.ts`); each page's own tests
 * are in tests/web/pages/.
 */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from './helpers/render.js';
import { sceneHost } from './helpers/scene-host.js';

/** The app as the browser runs it (behind the Host gate), on a Host that only answers bootstrap. */
function open(entry: string) {
  const host = sceneHost({ reply: route => route === 'bootstrap' ? { workspaces: [], review: null, changesHead: null } : undefined });
  return renderRoute(entry, host.runtime()).router;
}

describe('workbench routes', () => {
  it('the entry goes to main and keeps the query', async () => {
    const router = open('/?goal=g-2#live');
    expect(await screen.findByText('秘书（主对话）', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(router.state.location).toMatchObject({ pathname: '/main', search: '?goal=g-2', hash: '#live' });
  });

  it('an unknown address goes to main', async () => {
    const router = open('/TaskMap?goal=g-3');
    await screen.findByText('秘书（主对话）');
    expect(router.state.location).toMatchObject({ pathname: '/main', search: '?goal=g-3' });
  });
});
