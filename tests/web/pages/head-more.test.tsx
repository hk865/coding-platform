/**
 * The … menu of the centre's head (polish 121-178 rule 4, review WI-1 and the MISSED head item): a narrow centre hides
 * the page's secondary controls and offers them as rows of …; 返回工作台 and the right panel's button stay outside. The
 * hiding itself is a container query, checked in Chromium (`tests/e2e/frame.e2e.test.ts`); here each kind of row does
 * what its control does. Words are the controls' own.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { scene as MAIN } from '../scenes/Main.scene.mjs';
import { scene as PLAN } from '../scenes/Plan.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';
import { openDecide } from './decide-scene.js';

const open = (scene: Scene, path: string) => {
  const host = sceneHost(scene);
  return { host, ...renderRoute(path, host.runtime()) };
};
const more = async (user: { click(el: Element): Promise<void> }) => {
  await user.click(await screen.findByRole('button', { name: '更多' }));
  return within(screen.getByRole('menu', { name: '更多' }));
};

describe('the head’s … menu', () => {
  it('Main: 自治档位 and 显示档位 are rows; 详细 changes the level and closes the menu, 每一步都等你确认 writes the setting', async () => {
    const { user, host } = open(MAIN, '/main?goal=scene-goal');
    const menu = await more(user);
    expect(menu.getAllByRole('menuitemradio').map((row) => row.textContent))
      .toEqual(['方案确认后自动', '每一步都等你确认', '简洁', '标准', '详细', '完全展开']);
    await user.click(menu.getByRole('menuitemradio', { name: '详细' }));
    expect(screen.queryByRole('menu', { name: '更多' })).toBeNull();
    expect(screen.getByRole('button', { name: '详细' })).toHaveAttribute('aria-haspopup', 'menu');
    await user.click((await more(user)).getByRole('menuitemradio', { name: '每一步都等你确认' }));
    await waitFor(() => expect(host.calls.filter((call) => call.route === 'goals/settings/set')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('menu', { name: '更多' })).toBeNull());
  });

  it('Plan: 对话 and 轨迹 are rows; 轨迹 turns the conversation to its trace', async () => {
    const { user } = open(PLAN, '/plan?goal=scene-goal');
    await user.click((await more(user)).getByRole('menuitemradio', { name: '轨迹' }));
    expect(screen.getByRole('tab', { name: '轨迹' })).toHaveAttribute('aria-selected', 'true');
  });

  it('Decide: 清除筛选 and the two tabs are rows, 返回工作台 and the panel button are not; 清除筛选 shows every Goal', async () => {
    const { user, router } = await openDecide('/decide?goal=ag2b-goal');
    const menu = await more(user);
    expect([...screen.getByRole('menu', { name: '更多' }).querySelectorAll('[role^=menuitem]')].map((row) => row.textContent))
      .toEqual(['清除筛选', '待处理', '已处理']);
    await user.click(menu.getByRole('menuitem', { name: '清除筛选' }));
    await waitFor(() => expect(document.querySelector('.head-sub')?.textContent).toBe('全部目标'));
    expect(new URLSearchParams(router.state.location.search).get('all')).toBe('1');
  });
});
