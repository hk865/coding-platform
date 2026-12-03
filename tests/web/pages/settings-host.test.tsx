/**
 * 设置 on a real Host (fe2cut §3 items 21 and 24): the page in jsdom, its settings writes answered by the Host worlds
 * the deleted rows opened (KLS-1b's two projects; S-3's G8 project with a plan-brought check). Each test saves
 * through the page, checks the Host took it, and that a fresh page reads the saved value back. Expected values are
 * the deleted tests' own: E3ST-settings-host ①, E3ST-settings-page S-3.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as KLS1B from '../../helpers/KLS1B-two-projects.js';
import { openOnHost } from '../helpers/real-page.js';
import * as Worlds from '../helpers/write-worlds.js';

const LOAD = { timeout: 20_000 };
const SLOW = 240_000;
const block = async (name: string) => within((await screen.findByText(name, { selector: '.blk-name' }, LOAD)).closest('.blk') as HTMLElement);
const radio = (group: string, name: RegExp) => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });

describe('设置 on a real Host', () => {
  it('①: 启动时自动续做 and 自动返工上限 save together, an over-10 value stays here, and a fresh page reads them back', async () => {
    const world = await KLS1B.openKLS1BTwoProjects({ backend: 'memory' });
    const page = openOnHost(world, '/settings', { close: () => world.dispose() });
    const auto = await block('启动时自动续做');
    const limit = () => auto.getByRole('textbox', { name: '自动返工上限' });
    expect(limit()).toHaveValue('3');
    await page.user.click(radio('启动时自动续做', /^自动/));
    await page.user.clear(limit());
    await page.user.type(limit(), '11');
    await page.user.click(auto.getByRole('button', { name: '保存' }));
    expect(auto.getByText('自动返工上限要 0 到 10 的整数')).toBeInTheDocument();
    expect(page.callsTo('settings/automation/save')).toEqual([]);
    await page.user.clear(limit());
    await page.user.type(limit(), '5');
    await page.user.click(auto.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(page.callsTo('settings/automation/save')).toHaveLength(1), LOAD);
    const [save] = page.callsTo('settings/automation/save');
    /* 具名改坏: the pair is saved as two writes, or the limit as text; the one input fails. */
    expect(save!.input).toEqual({ autoReworkLimit: 5, resumeOnStartup: 'auto' });
    expect(page.status(save)).toBe('ready');
    expect(await auto.findByText(/^已保存 .* 马上生效$/, {}, LOAD)).toBeInTheDocument();

    page.unmount();
    openOnHost(world, '/settings');
    const again = await block('启动时自动续做');
    await waitFor(() => expect(radio('启动时自动续做', /^自动/)).toHaveClass('is-on'), LOAD);
    expect(again.getByRole('textbox', { name: '自动返工上限' })).toHaveValue('5');
  }, SLOW);

  it('S-3 (item 21): a plan-brought check is withdrawn after its inline 撤回, once; a whole-list approval puts it back on the list', async () => {
    const lib = Worlds;
    const { project, approveAll } = await lib.openSettingsChecksWorld();
    const path = '/settings?from=Main&goal=' + encodeURIComponent(project.seedGoal.goalId);
    const page = openOnHost(project.world, path, { close: () => project.close() });
    const checks = await block('检查和已撤回');
    const planRow = () => checks.queryAllByText(/计划带来的/).map((sub) => sub.closest('.rl') as HTMLElement)
      .find((row) => row !== null && !row.classList.contains('rl-withdrawn')) ?? null;
    await waitFor(() => expect(planRow()).not.toBeNull(), LOAD);
    const row = () => within(planRow()!);
    expect(row().getByText(/2 个任务/)).toBeInTheDocument();
    /* polish.md R6: the row is named by its check id, its command in mono under it (was: the command as the name) */
    expect(row().getByText(lib.SETTINGS_PLAN_CHECK)).toHaveClass('rl-name');
    await page.user.click(row().getByRole('button', { name: '撤回' }));
    expect(row().getByText('撤回以后，这条检查不再跑；要用得重新加')).toBeInTheDocument();
    await page.user.click(row().getByRole('button', { name: '取消' }));
    expect(page.callsTo('settings/checks/withdraw')).toEqual([]);
    await page.user.click(row().getByRole('button', { name: '撤回' }));
    await page.user.click(row().getAllByRole('button', { name: '撤回' })[1]!);
    await waitFor(() => expect(page.callsTo('settings/checks/withdraw')).toHaveLength(1), LOAD);
    const [withdraw] = page.callsTo('settings/checks/withdraw');
    /* 具名改坏: the inline confirm is skipped or the id is the command's; the input or the zero count fails. */
    expect(withdraw!.input).toEqual({ scope: project.scope, checkId: lib.SETTINGS_PLAN_CHECK });
    expect(page.status(withdraw)).toBe('ready');
    await waitFor(() => expect(planRow()).toBeNull(), LOAD);
    await page.user.click(checks.getByRole('button', { name: /^已撤回 \d+ 条$/ }));
    const gone = checks.getAllByText(/计划带来的/).map((sub) => sub.closest('.rl') as HTMLElement)[0]!;
    expect(gone.textContent).toMatch(/\d{2}-\d{2} \d{2}:\d{2}/);

    /* the whole-list approval of the seed answer brings it back: the page goes by the check list */
    await approveAll();
    page.unmount();
    openOnHost(project.world, path);
    const after = await block('检查和已撤回');
    await waitFor(() => expect(after.getAllByText(/已批准清单/)).toHaveLength(2), LOAD);
    expect(after.queryByText(/计划带来的/)).toBeNull();
  }, SLOW);
});
