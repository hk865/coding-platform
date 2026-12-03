/**
 * The small parts (shared components §15): the class rules the boards built in their scripts, now props; menus,
 * switches and tabs; the search field's Esc (lead ruling 12); the full-page link. Expected class lists and paths are
 * the boards' (Main:253-300, Main:1396-1440, Main:4015-4027, Main:1048-1058).
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Button, buttonClass } from '../../../src/web/components/Button/index.js';
import { FullPageLink } from '../../../src/web/components/FullPageLink/index.js';
import { Icon, ICONS } from '../../../src/web/components/Icon/index.js';
import { Menu, MenuItem } from '../../../src/web/components/Menu/index.js';
import { SearchField } from '../../../src/web/components/SearchField/index.js';
import { Seg } from '../../../src/web/components/Seg/index.js';
import { StateDot, StateSquare, StateWord } from '../../../src/web/components/StateSquare/index.js';
import { Tabs } from '../../../src/web/components/Tabs/index.js';

describe('Button and Icon', () => {
  it('builds the boards\' class lists from props (catches a missing size, kind or is-off)', () => {
    expect(buttonClass({ kind: 'icon', size: 'sm' })).toBe('btn btn-icon btn-sm');
    expect(buttonClass({ size: 'sm', kind: 'line' })).toBe('btn btn-sm btn-line');
    expect(buttonClass({ size: 'sm', kind: 'primary', busy: true })).toBe('btn btn-sm btn-primary is-off');
    expect(buttonClass({ size: 'sm', className: 'first' })).toBe('btn btn-sm first');
    expect(buttonClass({ kind: 'text', className: 'plink' })).toBe('btn-text plink');
  });

  it('a busy button says so and ignores a click; an icon button draws its icon at its own size (catches a write sent twice)', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { container } = render(<><Button size="sm" busy onClick={onClick}>重试</Button><Button kind="icon" size="xs" icon="close" aria-label="清除查找" onClick={onClick} /></>);
    const retry = screen.getByRole('button', { name: '重试' });
    expect(retry).toHaveAttribute('aria-disabled', 'true');
    retry.click();
    expect(onClick).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '清除查找' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(container.querySelector('svg')).toHaveClass('ico xs');
    expect(container.querySelector('svg path')).toHaveAttribute('d', 'm4.5 4.5 7 7M11.5 4.5l-7 7');
  });

  it('the icon table has the boards\' 35 shapes less ↗ and the second right-panel icon (polish 121-178), the left strip\'s 7, the panes\' 11 (layout 121-176) and 3 after Lucide, decorative, at 16 units (catches a lost or renamed icon)', () => {
    expect(Object.keys(ICONS)).toHaveLength(54);
    expect(Object.keys(ICONS)).not.toContain('external');
    const { container } = render(<Icon name="help" size="xs" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect([...svg.querySelectorAll('circle, path')].map((shape) => shape.getAttribute('r') ?? shape.getAttribute('d')))
      .toEqual(['5.25', 'M6.47 6.43a1.58 1.58 0 0 1 3.06.53c0 1.05-1.58 1.58-1.58 1.58M8 10.63h.01']);
  });

  it('state squares, dots and words take the kit classes (catches a size class on the 12px square)', () => {
    const { container } = render(<><StateSquare state="notyet" size={10} /><StateSquare state="running" /><StateDot state="idle" /><StateWord tx="failed">失败</StateWord></>);
    expect([...container.children].map((element) => element.className)).toEqual(['sq z10 s-notyet', 'sq s-running', 'dot s-idle', 'tx-failed']);
  });
});

function Density() {
  const [open, setOpen] = useState(false);
  const [dens, setDens] = useState('标准');
  return (
    <Menu label="显示档位" open={open} onOpenChange={setOpen} trigger={{ size: 'sm', title: '选择对话里显示多少过程', children: dens }}>
      <span className="menu-note">对话里显示多少过程</span>
      {['简洁', '标准', '详细'].map((level) => (
        <MenuItem key={level} checked={level === dens} disabled={level === '详细'} onSelect={() => { setDens(level); setOpen(false); }}>{level}</MenuItem>
      ))}
    </Menu>
  );
}

describe('Menu, Seg, Tabs', () => {
  it('the menu opens from its button, a row picks and closes it, a disabled row does nothing, Esc closes it back to the button', async () => {
    const user = userEvent.setup();
    render(<Density />);
    const trigger = screen.getByRole('button', { name: '标准' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(screen.getByRole('menu', { name: '显示档位' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: '标准' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: '详细' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitemradio', { name: '简洁' }));
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(screen.getByRole('button', { name: '简洁' }));
    await user.click(screen.getByRole('menuitemradio', { name: '详细' }));
    expect(screen.getByRole('menuitemradio', { name: '详细' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: '简洁' })).toHaveFocus();
  });

  it('Seg presses the chosen option and Tabs selects the shown tab (catches the is-on class or the aria state lost)', async () => {
    const user = userEvent.setup();
    const onView = vi.fn();
    const onPane = vi.fn();
    render(<>
      <Seg label="视图" value="tree" options={[{ value: 'tree', label: '树' }, { value: 'outline', label: '大纲' }]} onChange={onView} />
      <Tabs label="对话视图" value="chat" options={[{ value: 'chat', label: '对话' }, { value: 'trace', label: '轨迹' }]} onChange={onPane} />
    </>);
    expect(screen.getByRole('button', { name: '树' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '树' })).toHaveClass('seg-btn is-on');
    await user.click(screen.getByRole('button', { name: '大纲' }));
    expect(onView).toHaveBeenCalledWith('outline');
    expect(screen.getByRole('tab', { name: '对话' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: '轨迹' }));
    expect(onPane).toHaveBeenCalledWith('trace');
  });
});

function MapSearch({ onEnter }: { onEnter(): void }) {
  const [q, setQ] = useState('');
  return <SearchField placeholder="查找任务或文件" value={q} note={q ? '2 个结果' : null} onChange={setQ} onKeyDown={(event) => { if (event.key === 'Enter') onEnter(); }} />;
}

describe('SearchField and FullPageLink', () => {
  it('ruling 12: the first Esc clears the words (and the note), the second leaves the field; Enter is the page\'s (catches one Esc doing both)', async () => {
    const user = userEvent.setup();
    const onEnter = vi.fn();
    render(<MapSearch onEnter={onEnter} />);
    const field = screen.getByRole('searchbox', { name: '查找任务或文件' });
    await user.type(field, 'spec{Enter}');
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2 个结果')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(field).toHaveValue('');
    expect(screen.queryByText('2 个结果')).toBeNull();
    expect(field).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(field).not.toHaveFocus();
  });

  it('the full-page link says 整页查看 with the external icon and goes through the router (catches a hard-coded .dc.html address)', () => {
    const router = createMemoryRouter([{ path: '*', element: <FullPageLink to="/member?goal=g1" title="这条工作线的整页" /> }]);
    render(<RouterProvider router={router} />);
    const link = screen.getByRole('link', { name: '整页查看' });
    expect(link).toHaveAttribute('href', '/member?goal=g1');
    expect(link).toHaveClass('btn-text plink');
    expect(link.querySelector('svg')).toHaveClass('ico xs');
  });
});
