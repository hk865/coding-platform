import { describe, expect, it } from 'vitest';
import { finishTree, type MapSource } from '../../../src/web/maps/tree.js';
import { taskSquare, archSquare, doneShare } from '../../../src/web/maps/squares.js';
import { archRestLine, taskRestLine } from '../../../src/web/maps/rest-line.js';
import { cardBox, posMap, relPath, type NodePos } from '../../../src/web/maps/positions.js';
import { thumbBar, thumbCardAt, thumbHitSquare, thumbLayout, thumbOffset, thumbViewport } from '../../../src/web/maps/thumb.js';
import type { MapRowOptions } from '../../../src/web/maps/rows.js';

/* The right panel's thumbnail: when the tree re-lays out, falls back to 当前工作, pans, and where the card
   goes. Expected values were computed by Main.dc.html's tpThumb on the same tree and panel sizes; positions,
   connectors and the short lines are also hand-checked (kit.css §12: indent 22, square 14, pitch 18). */

const STATES = ['satisfied', 'satisfied', 'running', 'pending', 'claimable', 'decide', 'failed', 'blocked', 'future', 'verifying', 'waiting', 'cancelled', 'deferred'];
function bigTask(): MapSource {
  let c = 0;
  const tasks = (s: number, b: number) => [0, 1, 2, 3, 4, 5].map(() => {
    c += 1;
    return { id: 'T' + c, name: '任务 ' + c + (c % 4 === 0 ? ' long name for width' : ''), kind: 'task', kids: [],
      st: s === 0 || (s === 3 && b < 2) ? 'satisfied' : STATES[c % STATES.length]! };
  });
  return { id: 'G', name: '可靠性改造', kind: 'goal', kids: [0, 1, 2, 3].map((s) => ({ id: 'S' + s, name: '阶段 ' + s, kind: 'stage',
    kids: [0, 1, 2].map((b) => ({ id: 'S' + s + 'B' + b, name: '批 ' + s + '.' + b, kind: 'batch', kids: tasks(s, b) })) })) };
}
function rowsOf(open: Record<string, boolean>, sel: string | null): MapRowOptions {
  const tree = finishTree(bigTask(), 'task');
  return { tree, root: tree.root, sel, hits: [], rel: new Set(), fold: {}, unit: '项', isOpen: (n) => open[n.id] === true,
    tip: (n) => n.name + '·' + n.st, label: (n) => ({ a: n.sat + '/' + n.leaves, b: n.kind === 'stage' ? n.touched + ' 改' : '' }),
    sqOf: (n, mode) => taskSquare(n, mode, 'running') };
}
function thumb(viewH: number, open: Record<string, boolean>, sel: string | null) {
  const rows = rowsOf(open, sel);
  const layout = thumbLayout({ map: 'task', view: 'tree', rows, userOpen: open, viewW: 300, viewH });
  const vp = thumbViewport(null, { viewW: 300, viewH, hasDetail: false });
  const at = thumbOffset(layout, { x: 0, y: -30, at: null }, sel, vp);
  return { rows, layout, vp, at, bar: thumbBar(layout, at, sel, open, rows.tree) };
}
const short = (r: ReturnType<typeof thumb>['layout']['flat']['rows'][number]): string => r.id + ' ' + r.sq.replace('sq ', '')
  + (r.kind === 'branch' ? ' [' + r.comb.map((k) => k.sq.replace('sq ', '') + (k.cls.includes('tp-more') ? '+' : '')).join(' ') + '] ' + r.lb + ' | ' + r.a : '');

describe('thumbLayout', () => {
  it('a tree that fits stays at its origin; groups on a comb say they hold more (catches tp-more and the fit rule)', () => {
    const t = thumb(760, {}, null);
    expect([t.layout.mode, t.layout.width, t.layout.height]).toEqual(['tree', 245, 178]);
    expect(t.layout.flat.rows.map(short)).toEqual(['G s-running [] tr-lb | 36/72',
      'S0 s-satisfied [s-satisfied+ s-satisfied+ s-satisfied+] tr-lb tp-more | 18/18', 'S1 s-done-1 [s-failed+ s-running+ s-decide+] tr-lb tp-more | 2/18',
      'S2 s-done-1 [s-running+ s-decide+ s-running+] tr-lb tp-more | 4/18', 'S3 s-done-2 [s-satisfied+ s-satisfied+ s-decide+] tr-lb tp-more | 12/18']);
    expect(t.at).toEqual({ x: 0, y: 0, canPan: false, cls: 'tp-view is-task is-pan' });
    /* polish 121-178 package 3: how to read the tree is the legend's; the line shows only for 回到起点 */
    expect(t.bar).toMatchObject({ show: false, cls: 'tp-hint', canBack: false, text: '' });
    expect(thumbBar(t.layout, { x: 0, y: -10, canPan: false }, null, {}, t.rows.tree).canBack).toBe(true);
    /* S1B0 is S1's first comb square: centre (1 + 1) × 22 + 9 = 53, top 70 + 11 + 4 + 2 = 87, square 14; anchored from 8px left of it */
    expect(thumbCardAt(t.layout, 'S1B0', t.at)).toEqual({ box: { x: 38, y: 87, w: 22, h: 14 }, hint: '点一下展开 · 双击固定 · 右键新标签打开' });
  });

  it('a taller tree keeps the pan; the card anchors at the row moved by the pan (catches the limits and the card anchor)', () => {
    const t = thumb(400, { S1: true, S2: true, S3: true }, 'T40');
    expect([t.layout.mode, t.layout.width, t.layout.height]).toEqual(['tree', 253, 484]);
    expect(t.at).toEqual({ x: 0, y: -30, canPan: true, cls: 'tp-view is-task is-pan can-pan' });
    expect(t.bar).toMatchObject({ show: true, canBack: true, text: '' });
    /* S2's open row: under G 34, S0 36, open S1 30 and its three batches 3 × 36, so at 208, 30 high; the pan is 30 up */
    expect(thumbCardAt(t.layout, 'S2', t.at)).toEqual({ box: { x: 22, y: 178, w: 18, h: 30 }, hint: null });
    /* a selection below the visible part (S3B2 at 448) is scrolled into view, once */
    expect(thumbOffset(t.layout, null, 'T70', t.vp).y).toBe(-100);
    expect(thumbOffset(t.layout, { x: 0, y: 0, at: 'T70' }, 'T70', t.vp).y).toBe(0);
  });

  it('more than one and a half panels: only the paths to the selection and the urgent work (catches the 当前工作 fallback)', () => {
    const t = thumb(240, { S1: true, S2: true, S3: true }, 'T30');
    expect([t.layout.mode, t.layout.shown, t.layout.total, t.layout.width, t.layout.height]).toEqual(['focus', 2, 21, 404, 226]);
    expect(t.layout.flat.rows.map(short)).toEqual(['G s-running [s-satisfied s-decide s-decide] tr-lb | 另 3 个阶段 · 需要你决定 2 · 失败 2 · 受阻 2',
      'S1 s-done-1 [s-failed] tr-lb | 另 1 个批次 · 失败 1 · 受阻 1', 'S1B1 s-done-1 [s-deferred s-satisfied s-satisfied s-running s-notyet] tr-lb | 另 5 个任务',
      'T30 s-claimable', 'S1B2 s-pending [s-blocked s-future s-verifying s-waiting] tr-lb | 另 4 个任务 · 受阻 1', 'T31 s-decide', 'T32 s-failed']);
    expect(t.at).toEqual({ x: 0, y: -2, canPan: true, cls: 'tp-view is-task is-pan can-pan' });
    /* the root's rest squares are compact: pitch 12, square 8 */
    expect(t.layout.pos.get('S2')).toMatchObject({ row: false, cx: 40, left: 36, top: 23, bottom: 31 });
    /* the 484px tree falls back once it is more than 1.5 panels tall */
    expect([thumb(322, { S1: true, S2: true, S3: true }, null).layout.mode, thumb(323, { S1: true, S2: true, S3: true }, null).layout.mode]).toEqual(['focus', 'tree']);
    expect(t.bar).toEqual({ show: true, cls: 'tp-note', isNote: true, canBack: true, text: '树放不下：只画到选中的和最紧要的 2 个任务，其余在小格子里',
      tip: '共 21 个任务在进行或要处理；分支上的小格子是其余的节点，悬停看名字和状态；整棵树在大窗格里看' });
  });

  it('the architecture map passes through: no pan (its card anchors at the row as laid out), no hollow hit squares', () => {
    const rows = rowsOf({}, null);
    const layout = thumbLayout({ map: 'arch', view: 'tree', rows, userOpen: {} });
    expect([layout.mode, layout.pans]).toEqual(['off', false]);
    expect(thumbCardAt(layout, 'S1', { x: 5, y: 7 })).toEqual({ box: { x: 22, y: 70, w: 18, h: 36 }, hint: null });
    expect(thumbHitSquare(layout, rows.tree, 'T29')).toBeNull();
    expect(thumbHitSquare(thumb(760, {}, null).layout, rows.tree, 'T29')).toBe('sq z8 s-notyet');
  });

  it('the viewport is the measured box with the same detail, else the panel less the detail', () => {
    expect(thumbViewport({ w: 310, h: 500, det: true }, { hasDetail: true })).toEqual({ w: 310, h: 500 });
    expect(thumbViewport({ w: 310, h: 500, det: true }, { hasDetail: false })).toEqual({ w: 448, h: 760 });
    expect(thumbViewport(null, { viewH: 300, hasDetail: true })).toEqual({ w: 448, h: 160 });
  });
});

describe('positions and connectors', () => {
  const t = thumb(760, {}, null);
  const pos = posMap(t.layout.flat, false);

  it('a row\'s square sits in its indent; a comb square on its tick (catches the geometry)', () => {
    expect(pos.get('S1')).toMatchObject({ row: true, cx: 33, left: 26, top: 74, bottom: 88, at: { x: 22, top: 70, bottom: 106 } });
    expect(pos.get('S1B1')).toMatchObject({ row: false, cx: 71, left: 64, top: 87, bottom: 101, at: { x: 56, top: 87, bottom: 101 } });
  });

  it('the connector curves below the squares in the tree and left of them in the outline; the card anchors at the square', () => {
    const a = { cx: 30, left: 23, top: 40, bottom: 54, at: { x: 19, top: 30, bottom: 60 }, row: false, rowTop: 30, rowBottom: 60 } as NodePos;
    const b = { cx: 120, left: 113, top: 200, bottom: 214, at: { x: 109, top: 190, bottom: 220 }, row: false, rowTop: 190, rowBottom: 220 } as NodePos;
    expect(relPath(a, b, false)).toEqual({ d: 'M30 56 C30 104 120 264 120 217', head: 'M116.5 222 L120 217 L123.5 222' });
    expect(relPath(a, b, true)).toEqual({ d: 'M20 47 C-4.8 47 85.2 207 109 207', head: 'M104 203.5 L109 207 L104 210.5' });
    /* from the anchor x to the square's right edge (centre 120 + 7), the anchor's height; a pan moves it */
    expect(cardBox(b)).toEqual({ x: 109, y: 190, w: 18, h: 30 });
    expect(cardBox(b, { x: 5, y: -30 })).toEqual({ x: 114, y: 160, w: 18, h: 30 });
  });
});

describe('squares and rest lines', () => {
  const node = (kids: MapSource[], kind = 'stage') => finishTree({ id: 'g', name: 'g', kind, kids }, 'task').root;
  const tk = (id: string, st: string): MapSource => ({ id, name: id, kind: 'task', st, kids: [] });

  it('a group\'s square is its share of 已满足; all cancelled reads 已取消 (Done\'s branch), all intents 未来意图', () => {
    expect([node([tk('a', 'satisfied'), tk('b', 'running')]), node([tk('a', 'satisfied'), tk('b', 'running'), tk('c', 'pending')]),
      node([tk('a', 'cancelled'), tk('b', 'cancelled')]), node([tk('a', 'future'), tk('b', 'cancelled')]), node([tk('a', 'pending')])].map(doneShare))
      .toEqual(['s-done-2', 's-done-1', 's-cancelled', 's-future', 's-pending']);
    const g = node([tk('a', 'decide')], 'goal');
    expect([taskSquare(g, 'root', 'paused'), taskSquare(g, 'collapsed', 'x'), archSquare(g, 'collapsed'), archSquare(g, 'expanded')])
      .toEqual(['s-paused', 's-decide', 's-decide', 's-pending']);
  });

  it('the rest line counts what the squares hold and keeps the attention words when it must shorten', () => {
    const big = finishTree(bigTask(), 'task').root.kids.slice(1);
    expect(taskRestLine(big, true)).toBe('另 3 个阶段，54 个任务 · 需要你决定 3 · 失败 4 · 受阻 4');
    expect(taskRestLine(big, true, 120)).toBe('另 3 个阶段 · 需要你决定 3 · 失败 4 · 受阻 4');
    expect(taskRestLine([tk('a', 'decide'), tk('b', 'running')].map((s) => finishTree(s, 'task').root), true)).toBe('另 2 个任务 · 需要你决定 1');
    const file = (id: string, st: string): MapSource => ({ id, name: id, kind: 'file', st, kids: [] });
    const arch = finishTree({ id: 'S', name: 'S', kind: 'system', kids: [
      { id: 'm', name: 'm', kind: 'module', kids: [file('m/a', 'running'), file('m/b', 'none')] },
      { id: 'n', name: 'n', kind: 'module', kids: [file('n/a', 'none')] }] }, 'file').root;
    expect(archRestLine(arch.kids, true)).toBe('另 2 个模块，3 个文件');
    expect(archRestLine(arch.kids, true, 50)).toBe('另 2 个模块');
    expect(archRestLine(arch.kids.slice(1), false)).toBe('1 个模块，1 个文件，本目标未改动');
    expect(archRestLine(arch.kids[0]!.kids, true)).toBe('另 2 个文件');
  });
});
