import { describe, expect, it } from 'vitest';
import taskScene from '../../ui/scenes/TaskMap.scene.json' with { type: 'json' };
import { goalTaskTree } from '../../../src/web/view-model/goals.js';
import { finishTree, type MapNode, type MapSource } from '../../../src/web/maps/tree.js';
import { flatTree } from '../../../src/web/maps/flat-tree.js';
import { flatOutline } from '../../../src/web/maps/flat-outline.js';
import { focusOutline, focusTree } from '../../../src/web/maps/focus-tree.js';
import { archSquare, taskSquare } from '../../../src/web/maps/squares.js';
import { archRestLine } from '../../../src/web/maps/rest-line.js';
import type { MapRow, MapRowOptions } from '../../../src/web/maps/rows.js';

/* The rows of the four layouts. Expected values were computed by the old board functions (Main.dc.html's
   flatTree / flatOutline / focusTree / focusOutline, TaskMap.dc.html's for `page`) on the same inputs, and
   the short ones checked by hand against kit.css §12 row heights (root 34, comb 36, plain 30, line 28). */

type Case = { open?: string[]; sel?: string; hits?: string[]; fold?: Record<string, boolean>; variant?: 'page' };
function options(raw: MapSource, leaf: 'task' | 'file', c: Case): MapRowOptions {
  const tree = finishTree(raw, leaf);
  const open = new Set(c.open ?? []);
  return { tree, root: tree.root, sel: c.sel ?? null, hits: c.hits ?? [], rel: new Set(), fold: c.fold ?? {}, unit: '项', variant: c.variant ?? 'thumb',
    isOpen: (n) => open.has(n.id), tip: (n) => n.name + '·' + n.st,
    label: (n) => ({ a: n.sat + '/' + n.leaves, b: n.kind === 'stage' ? n.touched + ' 改' : '' }),
    sqOf: (n, mode) => (leaf === 'file' ? archSquare(n, mode) : taskSquare(n, mode, 'running')) };
}
/** id | type | square | comb squares or strip size | counts | reason */
const line = (r: MapRow): string => [r.id, r.type, r.sq.replace('sq ', ''),
  r.kind === 'branch' ? '[' + r.comb.map((k) => k.sq.replace('sq ', '')).join(' ') + ']' : r.strip.length > 0 ? '{' + r.strip.length + '}' : '',
  r.a, r.b, r.kind === 'branch' ? '' : r.why].join('|').replace(/\|+$/, '');

const STATES = ['satisfied', 'satisfied', 'running', 'pending', 'claimable', 'decide', 'failed', 'blocked', 'future', 'verifying', 'waiting', 'cancelled', 'deferred'];
/** goal → 4 stages → 3 batches → 6 tasks; stage 0 and two batches of stage 3 all 已满足 */
function bigTask(): MapSource {
  let c = 0;
  const tasks = (s: number, b: number) => [0, 1, 2, 3, 4, 5].map(() => {
    c += 1;
    const st = s === 0 || (s === 3 && b < 2) ? 'satisfied' : STATES[c % STATES.length]!;
    return { id: 'T' + c, name: '任务 ' + c + (c % 4 === 0 ? ' long name for width' : ''), kind: 'task', st, kids: [], ...(c % 5 === 0 ? { why: '理由 ' + c } : {}) };
  });
  return { id: 'G', name: '可靠性改造', kind: 'goal', kids: [0, 1, 2, 3].map((s) => ({ id: 'S' + s, name: '阶段 ' + s, kind: 'stage',
    kids: [0, 1, 2].map((b) => ({ id: 'S' + s + 'B' + b, name: '批 ' + s + '.' + b, kind: 'batch', kids: tasks(s, b) })) })) };
}
const goal = taskScene.routes['goals/read'].value.goal;
const sceneTree = goalTaskTree({ id: goal.ref.goalId, name: goal.objective },
  taskScene.routes['tasks/query'].value as unknown as Parameters<typeof goalTaskTree>[1])!;

describe('树 (thumbnail)', () => {
  it('the root is open and every stage folds onto a comb of its task squares (TaskMap scene; catches comb, share or hollow squares)', () => {
    const flat = flatTree(options(sceneTree, 'task', {}));
    expect(flat.rows.map(line)).toEqual([
      'g1|root|s-running|[]|15/41',
      'S1|comb|s-satisfied|[s-satisfied s-satisfied s-satisfied s-satisfied]|4/4|4 改',
      'S2|comb|s-satisfied|[s-satisfied s-satisfied s-satisfied s-satisfied s-satisfied s-satisfied s-satisfied]|7/7|7 改',
      'S3|comb|s-done-1|[s-satisfied s-running s-verifying s-decide s-claimable s-notyet s-notyet]|1/7|7 改',
      'S4|comb|s-done-1|[s-satisfied s-blocked s-decide s-notyet s-notyet s-future s-future]|1/7|7 改',
      'S5|comb|s-done-1|[s-satisfied s-satisfied s-running s-claimable s-notyet s-notyet s-future s-future]|2/8|8 改',
      'S6|comb|s-future|[s-future s-future s-deferred s-future s-deferred s-future s-future]|0/7|7 改',
      'GATE|ln|s-verifying',
    ]);
    expect(flat.height).toBe(34 + 6 * 36 + 28);
  });

  it('an opened stage lists its batches; the selection lights its path and dims the rest (catches marks, gutters, elbows)', () => {
    const flat = flatTree(options(bigTask(), 'task', { open: ['S1', 'S2', 'S2B1'], sel: 'T25', hits: ['T40'] }));
    expect(flat.rows.map((r) => r.id + ' ' + r.type + ' ' + r.top)).toEqual(['G root 0', 'S0 comb 34', 'S1 plain 70', 'S1B0 comb 100',
      'S1B1 comb 136', 'S1B2 comb 172', 'S2 plain 208', 'S2B0 comb 238', 'S2B1 comb 274', 'S2B2 comb 310', 'S3 comb 346']);
    const row = flat.rows.find((r) => r.id === 'S1B1')!;
    expect(row).toMatchObject({ cls: 'tr br comb on', gut: ['g v'], elb: 'e mid in', sqb: 'nc branch blit', canOpen: false, title: '批 1.1·running' });
    expect(row.kind === 'branch' && row.comb.map((k) => k.cls)).toEqual(['cc on is-sel', 'cc dim', 'cc dim', 'cc dim', 'cc dim', 'cc last dim']);
    /* more lit paths (Goals' shared files) light like a selection, without marking or dimming */
    const lit = flatTree({ ...options(bigTask(), 'task', { open: ['S1'] }), lit: ['T25'] }).rows.find((r) => r.id === 'S1B1')!;
    expect([lit.cls, lit.kind === 'branch' && lit.comb[0]!.cls]).toEqual(['tr br comb on', 'cc on']);
  });
});

describe('大纲', () => {
  it('runs of 已满足 and 未来意图 fold into one row each (TaskMap scene; catches the run rule or its words)', () => {
    const flat = flatOutline(options(sceneTree, 'task', { open: sceneTree.kids.map((k) => k.id) }));
    expect(flat.rows.filter((r) => r.kind === 'fold').map((r) => [r.id, r.sq, r.name, r.title, r.top])).toEqual([
      ['S1:sat', 'sq s-satisfied', '已满足 4 项', '展开这 4 项', 62], ['S2:sat', 'sq s-satisfied', '已满足 7 项', '展开这 7 项', 118],
      ['S4:idle', 'sq s-future', '未来意图 2 项', '展开这 2 项', 538], ['S5:sat', 'sq s-satisfied', '已满足 2 项', '展开这 2 项', 594],
      ['S5:idle', 'sq s-future', '未来意图 2 项', '展开这 2 项', 734], ['S6:idle', 'sq s-future', '未来意图 7 项', '展开这 7 项', 790]]);
    expect(flat.height).toBe(846);
  });

  it('a selected leaf stays out of its run and is marked; an opened run lists its leaves (catches keep or fold keys)', () => {
    const o = options(bigTask(), 'task', { open: ['S1', 'S1B0', 'S1B1', 'S3', 'S3B0'], sel: 'T21', hits: ['T22'] });
    expect(flatOutline(o).rows.find((r) => r.id === 'T21')).toMatchObject({ cls: 'tr ln leaf on is-sel', gut: ['g v', 'g v'], elb: 'e mid in', nb: 'nb is-sel' });
    const opened = flatOutline({ ...o, sel: null, hits: [], fold: { 'S3B0:sat': true } });
    expect(opened.rows.filter((r) => r.kind === 'fold').map((r) => r.id)).not.toContain('S3B0:sat');
    expect(opened.rows.filter((r) => r.id.startsWith('T') && r.depth === 3 && r.sq === 'sq s-satisfied').length).toBe(6);
    /* S1B1 holds two 已满足 (T26, T27): folded, unless one is a search hit; the 已满足 left over lead, the kept follow */
    expect(flatOutline({ ...o, sel: null, hits: [] }).rows.map((r) => r.id)).toContain('S1B1:sat');
    expect(flatOutline({ ...o, sel: null, hits: ['T26'] }).rows.map((r) => r.id).filter((id) => id.startsWith('S1B1') || id === 'T26' || id === 'T27'))
      .toEqual(['S1B1', 'T27', 'T26']);
  });
});

describe('the task-map page (variant page)', () => {
  it('a group of tasks opens into rows and done batches fold into one row (catches the page rules)', () => {
    const o = options(bigTask(), 'task', { open: ['S0', 'S1', 'S1B2'], sel: 'T33', variant: 'page' });
    const flat = flatTree(o);
    expect(flat.rows.map(line)).toEqual(['G|root|s-running|[]|36/72', 'S0|plain|s-satisfied|[]|18/18|18 改', 'S0:satg|ln|s-satisfied',
      'S1|plain|s-done-1|[]|2/18|18 改', 'S1B0|plain|s-failed|[]|0/6', 'S1B1|plain|s-running|[]|2/6', 'S1B2|plain|s-pending|[]|0/6',
      'T31|ln|s-decide', 'T32|ln|s-failed', 'T33|ln|s-blocked', 'T34|ln|s-future', 'T35|ln|s-verifying', 'T36|ln|s-waiting',
      'S2|comb|s-done-1|[s-running s-decide s-running]|4/18|18 改', 'S3|comb|s-done-2|[s-satisfied s-satisfied s-decide]|12/18|18 改']);
    expect(flat.rows.find((r) => r.id === 'S0:satg')).toMatchObject({ name: '已满足 3 批 · 18 项', title: '展开这 3 批', foldKey: 'S0:satg' });
    expect(flat.rows.find((r) => r.id === 'S1B2')).toMatchObject({ canOpen: true, title: null });
    /* only the page names the selected task's reason; opening the fold lists the done batches again */
    expect(flatTree({ ...o, sel: 'T35' }).rows.find((r) => r.id === 'T35')).toMatchObject({ why: '理由 35' });
    expect(flatTree({ ...o, fold: { 'S0:satg': true } }).rows.filter((r) => r.depth === 2 && r.id.startsWith('S0')).length).toBe(3);
    /* a done batch on the selection's path stays out of the fold */
    expect(flatTree({ ...o, sel: 'T3' }).rows.find((r) => r.id === 'S0:satg')).toMatchObject({ name: '已满足 2 批 · 12 项' });
  });
});

describe('当前工作 (architecture)', () => {
  const FST = ['none', 'none', 'running', 'satisfied', 'decide', 'none', 'failed', 'blocked', 'pending', 'none', 'satisfied'];
  let c = 0;
  const files = (dir: string, n: number): MapSource[] => Array.from({ length: n }, () => {
    c += 1; return { id: dir + '/f' + c + '.ts', name: 'f' + c + '.ts', kind: 'file', st: FST[c % FST.length]!, kids: [] };
  });
  const sub = (id: string, kind: string, kids: MapSource[]): MapSource => ({ id, name: id.split('/').pop()!, kind, kids });
  const arch: MapSource = { id: 'SYS', name: '系统', kind: 'system', kids: [
    sub('m0', 'module', [sub('m0/a', 'sub', files('m0/a', 5)), sub('m0/b', 'sub', files('m0/b', 4))]),
    sub('m1', 'module', [sub('m1/a', 'sub', files('m1/a', 3)), sub('m1/d', 'dir', files('m1/d', 6))]),
    sub('m2', 'module', files('m2', 12)), sub('m3', 'module', files('m3', 2)), sub('m4', 'module', [sub('m4/x', 'dir', files('m4/x', 9))])] };
  const work = ['m0/a/f2.ts', 'm0/b/f7.ts', 'm1/d/f14.ts', 'm2/f19.ts', 'm2/f26.ts', 'm3/f32.ts', 'm4/x/f39.ts'];
  const base = options(arch, 'file', { sel: 'm0/b/f7.ts', hits: ['m1/d/f14.ts'], fold: { 'm1:rest': true } });
  const onPath = new Set(work.flatMap((id) => { const ids: string[] = []; for (let n: MapNode | undefined = base.tree.byId.get(id); n; n = n.parent === null ? undefined : base.tree.byId.get(n.parent)) ids.push(n.id); return ids; }));
  const o = { ...base, onPath, restLine: (rest: readonly MapNode[], hasPath: boolean) => archRestLine(rest, hasPath) };

  it('only the paths to the working files are rows; the rest of each level is compact squares and one line', () => {
    expect(focusTree(o).rows.map(line)).toEqual(['SYS|root|s-pending|[]|7/41', 'm0|plain|s-pending|[]|1/9',
      'm0/a|comb|s-pending|[s-none s-satisfied s-decide s-none]|另 4 个文件 · 需要你决定 1', 'm0/a/f2.ts|ln|s-running',
      'm0/b|comb|s-pending|[s-failed s-notyet s-none]|另 3 个文件 · 失败 1', 'm0/b/f7.ts|ln|s-blocked',
      'm1|comb|s-pending|[s-satisfied]|另 1 个子模块，3 个文件', 'm1/d|comb|s-pending|[s-running s-decide s-none s-failed s-blocked]|另 5 个文件 · 需要你决定 1 · 失败 1 · 受阻 1',
      'm1/d/f14.ts|ln|s-satisfied', 'm2|comb|s-pending|[s-none s-satisfied s-none s-none s-running s-satisfied s-none s-failed s-blocked s-notyet]|另 10 个文件 · 失败 1 · 受阻 1',
      'm2/f19.ts|ln|s-notyet', 'm2/f26.ts|ln|s-decide', 'm3|comb|s-pending|[s-none]|另 1 个文件，本目标未改动', 'm3/f32.ts|ln|s-satisfied',
      'm4|plain|s-pending|[]|1/9', 'm4/x|comb|s-pending|[s-none s-none s-running s-satisfied s-decide s-none s-blocked s-notyet]|另 8 个文件 · 需要你决定 1 · 受阻 1',
      'm4/x/f39.ts|ln|s-failed']);
  });

  it('in the outline each level\'s rest is one quiet row; a short rest or an opened one is listed (catches listed / rest rows)', () => {
    const rows = focusOutline(o).rows;
    expect(rows.filter((r) => r.kind === 'fold').map((r) => [r.id, r.name, r.b])).toEqual([
      ['m0/a:rest', '另 4 个文件 · 需要你决定 1', ''], ['m0/b:rest', '另 3 个文件 · 失败 1', ''], ['m1/d:rest', '另 5 个文件 · 需要你决定 1 · 失败 1 · 受阻 1', ''],
      ['m2:rest', '另 10 个文件 · 失败 1 · 受阻 1', '…'], ['m4/x:rest', '另 8 个文件 · 需要你决定 1 · 受阻 1', '']]);
    expect(rows.filter((r) => r.depth === 2 && r.id.startsWith('m1/') || r.id.startsWith('m3/')).map(line))
      .toEqual(['m1/a|ln|s-satisfied|{3}|1/3', 'm1/d|ln|s-pending||1/6', 'm3/f31.ts|ln|s-none||0/1', 'm3/f32.ts|ln|s-satisfied||1/1']);
  });
});
