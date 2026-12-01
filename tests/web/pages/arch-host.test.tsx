/**
 * The architecture page on a real Host (fe2e2; fe2cut §3 rows 12, 14 and 24): the page in jsdom, every request sent to
 * an in-process Host (`tests/web/helpers/real-page.ts`). The commit rows follow the old E3A-10 / E3A-10b (KLS2C's git
 * world, `git show 9af8b97c:tests/ui/E3A-10-commit.test.ts`); the reopen row follows E3A-7 (W3 on SQLite with the E3A
 * catalog, `E3A-7-restart.test.ts`).
 */
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { asRecord } from '../../../src/web/view-model/values.js';
import { cleanupRestart } from '../../helpers/A2-restart-fixture.js';
import { ARCH, observationState, openCommitWorld, seedArchWorld } from '../helpers/arch-world.js';
import { openW3 } from '../helpers/E3N-world.js';
import { openOnHost } from '../helpers/real-page.js';

afterEach(cleanupRestart);

const SLOW = { timeout: 30_000 };
const BAR = '提交架构图和注记';

describe('the architecture page on a real Host', () => {
  it('E3A-10 commits the two adopted knowledge files from the caption with the prefill sent as null; the Host commits and the bar goes', async () => {
    const opened = await openCommitWorld();
    const page = openOnHost(opened.target, '/architecture');
    try {
      const { user } = page;
      const bar = await screen.findByRole('button', { name: BAR }, SLOW);
      expect(bar.closest('.ov-wk')).toHaveTextContent('架构图和注记有 2 处改动还没提交');
      await user.click(bar);
      const box = screen.getByRole('alertdialog', { name: BAR });
      /* The branch is the Host's own git answer, not a literal of the page. */
      expect(box).toHaveTextContent(`只提交 .workbench/ 里的 2 个文件，提交到当前分支 ${opened.branch}，不碰代码。`);
      expect(within(box).getByLabelText('提交说明')).toHaveValue('更新架构图和注记（2 个文件）');
      await user.click(within(box).getByRole('button', { name: '提交' }));
      await waitFor(() => expect(page.callsTo('knowledge/commit').map((call) => asRecord(call.reply)['status'])).toEqual(['ready']), SLOW);
      /* 具名改坏: 把预填的说明原样发出去（应发 null，由 Host 定说明）；本行红。 */
      expect(page.callsTo('knowledge/commit')[0]!.input).toMatchObject({ message: null });
      await waitFor(() => expect(screen.queryByRole('button', { name: BAR })).toBeNull(), SLOW);
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(opened.world.git(['status', '--porcelain', '--', '.workbench']).trim()).toBe('');
    } finally {
      page.close();
      await opened.world.close();
    }
  }, 300_000);

  it('E3A-10b/#14 a second click on the bar while the commit is in flight neither reopens the box nor sends twice', async () => {
    const opened = await openCommitWorld();
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const page = openOnHost(opened.target, '/architecture', { before: (route) => (route === 'knowledge/commit' ? held : Promise.resolve()) });
    try {
      const { user } = page;
      const bar = await screen.findByRole('button', { name: BAR }, SLOW);
      await user.click(bar);
      await user.click(within(screen.getByRole('alertdialog', { name: BAR })).getByRole('button', { name: '提交' }));
      /* The commit is held before it reaches the Host: the bar is still drawn and a second click must not reopen the box. */
      const again = screen.queryByRole('button', { name: BAR });
      if (again !== null) await user.click(again);
      expect(screen.queryAllByRole('alertdialog').length).toBeLessThanOrEqual(1);
      const box = screen.queryByRole('alertdialog', { name: BAR });
      if (box !== null) await user.click(within(box).getByRole('button', { name: '提交' }));
      release();
      await waitFor(() => expect(page.callsTo('knowledge/commit').map((call) => asRecord(call.reply)['status'])).toEqual(['ready']), SLOW);
      await waitFor(() => expect(screen.queryByRole('button', { name: BAR })).toBeNull(), SLOW);
      /* 具名改坏: 在途时再点又开一个框、再发一次提交；Host 第二次会回“没有可提交的改动”，这里数到 2。 */
      expect(page.callsTo('knowledge/commit')).toHaveLength(1);
    } finally {
      release();
      page.close();
      await opened.world.close();
    }
  }, 300_000);

  it('E3A-7/#12 after a clean Host reopen the same node, catalog revision and observation ref come back on the page', async () => {
    const opened = await openW3();
    try {
      await seedArchWorld(opened.world);
      const goalId = opened.world.goals.first.goalId;
      const openAtNode = async (): Promise<{ detail: string; catalog: unknown; sessionsReads: number }> => {
        const page = openOnHost(opened.world, `/architecture?goal=${goalId}&node=${encodeURIComponent(ARCH.moduleId)}`);
        try {
          const detail = await screen.findByRole('region', { name: '节点详情' }, SLOW);
          await waitFor(() => expect(detail.querySelector('.d-title')).toHaveTextContent(ARCH.moduleName), SLOW);
          await waitFor(() => expect(page.callsTo('notes/list').length).toBeGreaterThan(0), SLOW);
          const read = asRecord(asRecord(page.callsTo('architecture/read').at(-1)?.reply)['value']);
          return { detail: detail.textContent ?? '', catalog: asRecord(asRecord(read['catalog'])['ref'])['revision'],
            sessionsReads: page.callsTo('sessions/read').length };
        } finally {
          page.close();
        }
      };
      const before = await openAtNode();
      const observedBefore = asRecord((await observationState(opened.world))['current'])['persistedRef'];
      await opened.world.reopen();
      const after = await openAtNode();
      const observedAfter = asRecord((await observationState(opened.world))['current'])['persistedRef'];
      expect(before.detail).toContain(ARCH.moduleName);
      /* 具名改坏: 重开后按别的目标或别的节点打开；详情红。 */
      expect(after.detail).toBe(before.detail);
      /* 具名改坏: 重开后 architecture/read 读到另一份 catalog，或观测快照引用漂移；这两行红。 */
      expect(typeof before.catalog).toBe('number');
      expect(after.catalog).toEqual(before.catalog);
      expect(observedAfter).toEqual(observedBefore);
      expect([before.sessionsReads, after.sessionsReads]).toEqual([0, 0]);
    } finally {
      await opened.world.close();
    }
  }, 300_000);
});
