/**
 * The head pieces (shared components §3) and the page addresses they link to. Expected words from the boards
 * (Main:272-299, Chain:182-203, TaskMap:93, ArchOverview:123, Settings:107), E3G-5-shell G40 (theme), E3ST S-1
 * (返回工作台 keeps the query) and lead ruling 3 (an old `from` value is read by the address table).
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../../../src/web/components/AppShell/index.js';
import { ConvTabs } from '../../../src/web/components/ConvTabs/index.js';
import { DensityMenu } from '../../../src/web/components/DensityMenu/index.js';
import { settingsBackHrefOf } from '../../../src/web/hrefs.js';
import { PageBar } from '../../../src/web/components/PageBar/index.js';
import { PanelToggle } from '../../../src/web/components/PanelToggle/index.js';
import { ThemeToggle } from '../../../src/web/components/ThemeToggle/index.js';

const HINTS = { '简洁': '每次尝试一行', '标准': '每段过程一行', '详细': '过程和检查展开', '完全展开': '每个步骤一行' } as const;

describe('head pieces', () => {
  it('DensityMenu: choosing 详细 reports it and closes the menu (catches a menu left open or the wrong level)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DensityMenu value="标准" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: '标准' }));
    const menu = screen.getByRole('menu', { name: '显示档位' });
    expect(menu).toHaveTextContent('对话里显示多少过程');
    expect(screen.getByRole('menuitemradio', { name: '标准' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: '详细' }));
    expect(onChange).toHaveBeenCalledWith('详细');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('DensityMenu with Chain’s hints: every level says what it shows and keeps its tick’s place', async () => {
    const user = userEvent.setup();
    render(<DensityMenu value="简洁" onChange={() => {}} hints={HINTS} />);
    await user.click(screen.getByRole('button', { name: '简洁' }));
    const rows = screen.getAllByRole('menuitemradio');
    expect(rows.map((row) => row.querySelector('.mi-hint')?.textContent)).toEqual(['每次尝试一行', '每段过程一行', '过程和检查展开', '每个步骤一行']);
    expect(rows.map((row) => row.querySelector('.ck')?.getAttribute('class'))).toEqual(['ico xs ck', 'ico xs ck off', 'ico xs ck off', 'ico xs ck off']);
  });

  it('ConvTabs: 轨迹 asks for the trace', async () => {
    const onChange = vi.fn();
    render(<ConvTabs label="对话视图" value="chat" onChange={onChange} />);
    await userEvent.setup().click(screen.getByRole('tab', { name: '轨迹' }));
    expect(onChange).toHaveBeenCalledWith('trace');
  });

  it('G40: the theme button switches the theme and its own name (catches a label that does not follow the theme)', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    const dark = screen.getByRole('button', { name: '切换到深色' });
    act(() => { dark.blur(); dark.focus(); });
    expect(screen.getByRole('tooltip')).toHaveTextContent('切换到深色');
    await user.click(screen.getByRole('button', { name: '切换到深色' }));
  });

  it('PanelToggle hides the right panel of its frame', async () => {
    render(<AppShell centre={<PanelToggle />} panel={null} panelLabel="辅助区" />);
    await userEvent.setup().click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    expect(screen.getByRole('main').parentElement).toHaveClass('no-panel');
    await userEvent.setup().click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
  });

  it.each([
    ['tm', 'tm-bar', '回到工作台主画面'],
    ['ov', 'ov-bar', null],
    ['st', 'head', '回到点进来之前的页面（Esc）'],
  ] as const)('PageBar %s: 返回工作台 goes back with its page’s title', (variant, bar, title) => {
    const router = createMemoryRouter([{ path: '*', element: <PageBar variant={variant} back="/main?goal=g1" title="任务图" sub="目标 1 · 场景目标" /> }]);
    render(<RouterProvider router={router} />);
    const back = screen.getByRole('link', { name: '返回工作台' });
    expect(back).toHaveAttribute('href', '/main?goal=g1');
    expect(back.getAttribute('title')).toBe(title);
    expect(back.closest('header')).toHaveClass(bar);
    expect(back.closest('header')).toHaveTextContent('返回工作台任务图目标 1 · 场景目标');
  });

  it('S-1, ruling 3: the settings page returns to the page it came from with its query; an old board name reads as its route', () => {
    expect(settingsBackHrefOf('?goal=g1&from=Chain')).toBe('/chain?goal=g1');
    expect(settingsBackHrefOf('?goal=g1&lineProject=p&lineSession=s&from=member')).toBe('/member?goal=g1&lineProject=p&lineSession=s');
    expect(settingsBackHrefOf('?from=goals')).toBe('/main');
  });
});
