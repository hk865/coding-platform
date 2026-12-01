/**
 * The page frame (shared components §1; lead ruling 15): theme, panel and the two dividers, kept in this browser.
 * Expected values are the old board tests' (E3G-5 G40–G42, E3N-7 I03–I05) and the boards' divider rules
 * (Main:6910-6945: 232/480 at 1440px, rail 180–360, panel up to the width less the rail less 360).
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell, usePanel, useTheme } from '../../../src/web/components/AppShell/index.js';

function HeadButtons() {
  const theme = useTheme();
  const panel = usePanel();
  return (
    <>
      <button type="button" aria-label={theme.label} onClick={theme.toggle}>主题</button>
      <button type="button" aria-label="显示或隐藏右栏" onClick={panel.toggle}>右栏</button>
      <button type="button" onClick={panel.toggleMax}>放大</button>
      <button type="button" onClick={panel.show}>打开右栏</button>
    </>
  );
}

const shell = (variant: 'split' | 'plain', rail = true) => render(
  <AppShell variant={variant} rail={rail ? <span>左栏</span> : undefined} centre={<HeadButtons />} panel={<span>右栏内容</span>}
    panelLabel="辅助区" className={rail ? undefined : 'gx'} />,
);
const root = (container: HTMLElement) => container.firstElementChild as HTMLElement;
const divider = (name: string) => screen.getByRole('separator', { name });

beforeEach(() => {
  window.localStorage.clear();
});

describe('AppShell', () => {
  it('G40: the theme button adds t-light and flips its label, and the next page opens light too (catches a theme kept per page)', async () => {
    const user = userEvent.setup();
    const first = shell('split');
    expect(root(first.container)).not.toHaveClass('t-light');
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    expect(root(first.container)).toHaveClass('t-light');
    expect(screen.getByRole('button', { name: '切换到深色' })).toBeInTheDocument();
    first.unmount();
    expect(root(shell('plain').container)).toHaveClass('kit app t-light');
  });

  it('G41: the panel button toggles no-panel and the choice stays for the next page; hiding ends 放大 (catches a class-less toggle)', async () => {
    const user = userEvent.setup();
    const first = shell('split');
    await user.click(screen.getByRole('button', { name: '放大' }));
    expect(root(first.container)).toHaveClass('panel-max');
    await user.click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    expect(root(first.container)).toHaveClass('no-panel');
    expect(root(first.container)).not.toHaveClass('panel-max');
    first.unmount();
    expect(root(shell('split').container)).toHaveClass('no-panel');
  });

  it('show() opens a hidden panel, as the boards\' `panel: true` did, and leaves a shown one open (catches a show that toggles)', async () => {
    const user = userEvent.setup();
    const { container } = shell('split');
    await user.click(screen.getByRole('button', { name: '显示或隐藏右栏' }));
    await user.click(screen.getByRole('button', { name: '打开右栏' }));
    expect(root(container)).not.toHaveClass('no-panel');
    await user.click(screen.getByRole('button', { name: '打开右栏' }));
    expect(root(container)).not.toHaveClass('no-panel');
  });

  it('I03/I04: → on the rail divider adds 16, Shift+→ 64, a double click goes back to 232 (catches a wrong step or reset)', async () => {
    const user = userEvent.setup();
    const { container } = shell('split');
    const rail = divider('调整左栏宽度');
    expect(rail).toHaveAttribute('aria-valuenow', '232');
    expect(rail).toHaveAttribute('aria-valuemax', '360');
    act(() => rail.focus());
    await user.keyboard('{ArrowRight}');
    expect(rail).toHaveAttribute('aria-valuenow', '248');
    expect(root(container).style.getPropertyValue('--rail-w')).toBe('248px');
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(rail).toHaveAttribute('aria-valuenow', '312');
    await user.dblClick(rail);
    expect(rail).toHaveAttribute('aria-valuenow', '232');
    expect(root(container).style.getPropertyValue('--rail-w')).toBe('initial');
  });

  it('I05: dragging the rail divider 20px right adds 20 and marks the drag only while it lasts (catches a reversed direction)', async () => {
    const user = userEvent.setup();
    const { container } = shell('split');
    const rail = divider('调整左栏宽度');
    await user.pointer({ keys: '[MouseLeft>]', target: rail, coords: { clientX: 300 } });
    expect(rail).toHaveClass('is-drag');
    expect(root(container)).toHaveClass('is-dragging');
    await user.pointer({ target: rail, coords: { clientX: 320 } });
    await user.pointer({ keys: '[/MouseLeft]', target: rail, coords: { clientX: 320 } });
    expect(rail).toHaveAttribute('aria-valuenow', '252');
    expect(rail).not.toHaveClass('is-drag');
    expect(root(container)).not.toHaveClass('is-dragging');
  });

  it('the panel divider moves with the arrow: ← widens the panel 480 → 496, End takes all but the rail and 360, Home goes back (catches the Goals-copy direction)', async () => {
    const user = userEvent.setup();
    shell('split');
    const panel = divider('调整右栏宽度');
    expect(panel).toHaveAttribute('aria-valuemax', '848');
    act(() => panel.focus());
    await user.keyboard('{ArrowLeft}');
    expect(panel).toHaveAttribute('aria-valuenow', '496');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(panel).toHaveAttribute('aria-valuenow', '464');
    await user.keyboard('{End}');
    expect(panel).toHaveAttribute('aria-valuenow', '848');
    await user.keyboard('{Home}');
    expect(panel).toHaveAttribute('aria-valuenow', '480');
  });

  it('a width set on one page is the width on the next, and a wider rail leaves the panel less room (catches widths kept per page)', async () => {
    const user = userEvent.setup();
    const first = shell('split');
    act(() => divider('调整左栏宽度').focus());
    await user.keyboard('{End}');
    first.unmount();
    shell('split');
    expect(divider('调整左栏宽度')).toHaveAttribute('aria-valuenow', '360');
    expect(divider('调整右栏宽度')).toHaveAttribute('aria-valuemax', '720');
  });

  it('without a rail (Goals) there is one divider and the panel may take all but 360; plain shells (Member, Chain) have none', () => {
    const goals = shell('split', false);
    expect(root(goals.container)).toHaveClass('kit gx is-split');
    expect(root(goals.container)).not.toHaveClass('app');
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    expect(divider('调整右栏宽度')).toHaveAttribute('aria-valuemax', '1080');
    goals.unmount();
    shell('plain');
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.getByRole('navigation', { name: '项目、目标与工作线' })).toHaveTextContent('左栏');
    expect(screen.getByRole('complementary', { name: '辅助区' })).toHaveTextContent('右栏内容');
  });

  it('ruling 15: a browser that refuses storage still switches the theme for this page (catches an unwrapped localStorage call)', async () => {
    const refuse = () => { throw new DOMException('refused', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    const user = userEvent.setup();
    const { container } = shell('split');
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    expect(root(container)).toHaveClass('t-light');
    vi.restoreAllMocks();
  });
});
