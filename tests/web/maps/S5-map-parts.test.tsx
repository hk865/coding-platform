/**
 * The map components (shared components §12) and the node detail (§11) drawn from the maps' layout: the rows'
 * squares and labels, a click, a double click and a right click on a row or a comb square, the drag, the search's
 * Enter and Esc, and a detail's paths. Expected words and classes are the boards' (Main.dc.html:1421-1849,
 * 1963-2028, 6793 axFileItem); the layout numbers are S2A-thumb's (Main's tpThumb on the same tree).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MapSearch, MapSearchResults } from '../../../src/web/components/MapSearch/index.js';
import { MapThumb, usePanZoom } from '../../../src/web/components/MapThumb/index.js';
import { NodeDetail, detailFileOf } from '../../../src/web/components/NodeDetail/index.js';
import { taskSquare } from '../../../src/web/maps/squares.js';
import { thumbLayout, thumbOffset } from '../../../src/web/maps/thumb.js';
import { finishTree } from '../../../src/web/maps/tree.js';

const source = {
  id: 'G', name: '可靠性改造', kind: 'goal', kids: [
    { id: 'S1', name: '阶段 1', kind: 'stage', kids: [{ id: 'T1', name: '任务 1', kind: 'task', st: 'running', kids: [] }, { id: 'T2', name: '任务 2', kind: 'task', st: 'pending', kids: [] }] },
    { id: 'S2', name: '阶段 2', kind: 'stage', kids: Array.from({ length: 30 }, (_, i) => ({ id: 'U' + i, name: '任务 U' + i, kind: 'task', st: 'satisfied', kids: [] })) },
  ],
};

function Thumb({ on, open = {} }: { on: Parameters<typeof MapThumb>[0]['on']; open?: Record<string, boolean> }) {
  const [pan, setPan] = useState({ x: 0, y: 0, at: null as string | null });
  const tree = finishTree(source, 'task');
  const layout = thumbLayout({
    map: 'task', view: 'tree', userOpen: open, viewW: 300, viewH: 400,
    rows: { tree, root: tree.root, sel: null, hits: [], rel: new Set(), fold: {}, unit: '项', isOpen: (n) => open[n.id] === true,
      tip: (n) => n.name, label: (n) => ({ a: n.sat + '/' + n.leaves, b: '' }), sqOf: (n, mode) => taskSquare(n, mode, 'running') },
  });
  const at = thumbOffset(layout, pan, null, { w: 300, h: 100 });
  const drag = usePanZoom({ pans: layout.pans, canPan: at.canPan, at, size: layout, onPan: (x, y) => setPan({ x, y, at: null }) });
  return <MapThumb rows={layout.flat.rows} treeClass="tree g-tree" view={at} pan={drag} on={on} />;
}

describe('MapThumb', () => {
  it('draws the groups on combs and hands a row click, a square\'s 双击 and 右键 to the page (catches lost handlers)', async () => {
    const on = { pick: vi.fn(), pin: vi.fn(), tab: vi.fn(), hover: vi.fn() };
    const user = userEvent.setup();
    const { container } = render(<Thumb on={on} />);
    expect([...container.querySelectorAll('.tr-name')].map((n) => n.textContent)).toEqual(['可靠性改造', '阶段 1', '阶段 2']);
    expect(container.querySelectorAll('.comb .cc')).toHaveLength(32);
    await user.click(screen.getByRole('button', { name: '阶段 1' }));
    expect(on.pick.mock.calls[0]![0]).toMatchObject({ id: 'S1', kind: 'branch' });
    await user.dblClick(screen.getByRole('button', { name: '任务 1' }));
    expect(on.pin).toHaveBeenCalledWith('T1');
    await user.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: '任务 2' }) });
    expect(on.tab).toHaveBeenCalledWith('T2', '任务 2');
    await user.hover(screen.getByRole('button', { name: '任务 2' }));
    expect(on.hover).toHaveBeenLastCalledWith('T2');
  });

  it('a drag of 5px or more moves the tree within its limits; a smaller one does not (catches a click turned into a drag)', () => {
    const noop = { pick: () => {}, pin: () => {}, tab: () => {}, hover: () => {} };
    const { container } = render(<Thumb on={noop} open={{ S2: true }} />);
    const view = container.querySelector('.tp-view')!;
    const tree = container.querySelector<HTMLElement>('.tree')!;
    expect(view.className).toBe('tp-view is-task is-pan can-pan');
    fireEvent.pointerDown(view, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(view, { pointerId: 1, buttons: 1, clientX: 102, clientY: 98 });
    expect(tree.style.top).toBe('0px');
    fireEvent.pointerMove(view, { pointerId: 1, buttons: 1, clientX: 100, clientY: 90 });
    expect(tree.style.top).toBe('-10px');
    /* the tree stops at the viewport's foot: 100 − 106 (the three rows: root 34, two comb rows 36) − 16 */
    fireEvent.pointerMove(view, { pointerId: 1, buttons: 1, clientX: 100, clientY: 0 });
    expect(tree.style.top).toBe('-22px');
    fireEvent.pointerUp(view, { pointerId: 1 });
    fireEvent.pointerMove(view, { pointerId: 1, buttons: 1, clientX: 100, clientY: 95 });
    expect(tree.style.top).toBe('-22px');
  });
});

describe('MapSearch', () => {
  it('Enter goes to the first hit; Esc clears the words first; 清除查找 only with a search (catches ruling 12\'s Esc)', async () => {
    const user = userEvent.setup();
    const onEnter = vi.fn();
    const onClear = vi.fn();
    function Box() {
      const [q, setQ] = useState('');
      return <MapSearch placeholder="查找任务" value={q} note={q ? '2 个' : null} onChange={setQ} onEnter={onEnter} clearable={q !== ''} onClear={onClear} />;
    }
    render(<Box />);
    expect(screen.queryByRole('button', { name: '清除查找' })).toBeNull();
    const input = screen.getByRole('searchbox', { name: '查找任务' });
    await user.type(input, '任务{Enter}');
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2 个')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '清除查找' }));
    expect(onClear).toHaveBeenCalled();
    await user.type(input, '{Escape}');
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(input).not.toHaveFocus();
  });

  it('lists at most the rows it is given and says how many more stay lit (catches a lost qmore)', async () => {
    const onGo = vi.fn();
    render(<MapSearchResults rows={[{ key: 'T1', sq: 'sq z8 s-running', name: '任务 1', path: '阶段 1', onGo }]} more="其余 3 个在图里保持高亮" />);
    await userEvent.click(screen.getByRole('button', { name: /任务 1/ }));
    expect(onGo).toHaveBeenCalled();
    expect(screen.getByText('其余 3 个在图里保持高亮')).toBeInTheDocument();
  });
});

describe('NodeDetail', () => {
  it('a file opens, a folder opens 文件, a planned path stays text, a changed file offers 看 Diff (catches axFileItem\'s three kinds)', async () => {
    const open = { file: vi.fn(), dir: vi.fn(), diff: vi.fn() };
    const listing = { files: new Set(['src/a.ts']), dirs: new Set(['src']) };
    const onClose = vi.fn();
    render(<NodeDetail sq="sq s-running" name="任务 1" tx="tx-running" word="执行中" why="：等检查" agent="—" sem="—" pinned={false} pins={[]}
      crumbs={[{ name: '可靠性改造', current: false, onGo: () => {} }, { name: '任务 1', current: true, onGo: () => {} }]}
      rel={[{ k: '文件', items: [], lines: [], text: null, files: [detailFileOf('src/a.ts', listing, true, open), detailFileOf('src', listing, false, open), detailFileOf('src/new.ts', listing, false, open)] }]}
      acts={[{ label: '在对话里问', onGo: () => {} }]} onClose={onClose} />);
    expect(screen.getByRole('region', { name: '节点详情' })).toHaveTextContent('执行中：等检查');
    await userEvent.click(screen.getByRole('button', { name: 'src/a.ts' }));
    expect(open.file).toHaveBeenCalledWith('src/a.ts');
    await userEvent.click(screen.getByRole('button', { name: 'src' }));
    expect(open.dir).toHaveBeenCalledWith('src');
    expect(screen.getByTitle('src/new.ts（仓库里还没有这个文件）').tagName).toBe('SPAN');
    await userEvent.click(screen.getByRole('button', { name: '看 Diff' }));
    expect(open.diff).toHaveBeenCalledWith('src/a.ts');
    await userEvent.click(screen.getByRole('button', { name: '关闭详情' }));
    expect(onClose).toHaveBeenCalled();
  });
});
