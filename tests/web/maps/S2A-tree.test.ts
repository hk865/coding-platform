import { describe, expect, it } from 'vitest';
import archScene from '../../ui/scenes/ArchOverview.scene.json' with { type: 'json' };
import { catalogArchTree } from '../../../src/web/view-model/goals.js';
import { crumbsOf, findUnder, finishTree, isUnder, type MapSource } from '../../../src/web/maps/tree.js';
import { sqClassOf, worstState } from '../../../src/web/maps/state.js';
import { flatTree } from '../../../src/web/maps/flat-tree.js';

/* finishTree's counts and states. Expected values are hand-counted from the
   trees below; the rules are the boards' finishTree (Main), TaskMap's empty
   Stage (E3-2 ruling 4) and auxLeafCountsOf's leaf kinds (lead 11-12 item 3). */

const task = (id: string, st?: string): MapSource => ({ id, name: id, kind: 'task', kids: [], ...(st === undefined ? {} : { st }) });
const group = (id: string, kind: string, kids: MapSource[]): MapSource => ({ id, name: id, kind, kids });

describe('finishTree', () => {
  const goal = group('G', 'goal', [
    group('A', 'stage', [task('t1', 'satisfied'), task('t2', 'running'), task('t3', 'pending')]),
    group('B', 'stage', [task('t4', 'future'), task('t5', 'cancelled')]),
    group('C', 'stage', []),
  ]);
  const tree = finishTree(goal, 'task');
  const node = (id: string) => tree.byId.get(id)!;

  it('counts the leaves below each group and takes the worst state up (catches a wrong sum or rank)', () => {
    expect(node('G')).toMatchObject({ leaves: 5, sat: 1, touched: 5, idle: 2, worstAll: 'running', worstAct: 'running', hasAct: true, st: 'running',
      cnt: { satisfied: 1, running: 1, pending: 1, future: 1, cancelled: 1 } });
    expect(node('B')).toMatchObject({ leaves: 2, idle: 2, st: 'future', worstAct: null, hasAct: false });
    expect([node('t2').parent, node('t2').depth]).toEqual(['A', 2]);
  });

  it('an empty stage counts nothing and reads empty; a goal of empty stages reads empty (catches counting it as a leaf)', () => {
    expect(node('C')).toMatchObject({ leaves: 0, sat: 0, touched: 0, st: 'empty', worstAll: 'empty', cnt: {} });
    const bare = finishTree(group('G', 'goal', [group('A', 'stage', []), group('B', 'stage', [])]), 'task');
    expect(bare.root).toMatchObject({ leaves: 0, st: 'empty' });
    expect(finishTree(group('G', 'goal', []), 'task').root).toMatchObject({ leaves: 0, st: 'empty' });
  });

  it('a lone leaf is one leaf; a file without a state is untouched (catches the leaf kind or the default)', () => {
    expect(finishTree(task('t', 'decide'), 'task').root).toMatchObject({ leaves: 1, worstAct: 'decide' });
    const arch = finishTree(group('SYS', 'system', [group('m', 'module', [{ id: 'f', name: 'f', kind: 'file', kids: [] }]), group('n', 'module', [])]), 'file');
    expect(arch.byId.get('f')).toMatchObject({ st: 'none', touched: 0, leaves: 1 });
    expect(arch.byId.get('n')).toMatchObject({ st: 'empty', leaves: 0 });
    expect(arch.root).toMatchObject({ leaves: 1, touched: 0, worstAll: 'none' });
  });

  it('crumbs, under and findUnder walk the tree (catches a wrong parent link)', () => {
    expect(crumbsOf(tree, 't3').map((n) => n.id)).toEqual(['G', 'A', 't3']);
    expect([isUnder(tree, 't3', 'A'), isUnder(tree, 't3', 'B')]).toEqual([true, false]);
    expect(findUnder(tree.root, (n) => n.kids.length === 0 && n.st !== 'satisfied')).toEqual(['t2', 't3', 't4', 't5', 'C']);
  });
});

describe('a catalog module that lists its own directory', () => {
  /* ArchOverview's scene catalog: every module's `paths` holds its own directory, so catalogArchTree gives each
     module a file kid with the module's id. The boards' walk up by parent id never ended on it. */
  const raw = catalogArchTree(archScene.routes['architecture/read'].value, 'p', null, null)!;
  const tree = finishTree(raw, 'file');

  it('keeps the module under its id, so a selection walks up and ends (catches last-wins byId: an endless loop)', () => {
    expect(tree.byId.get('src/app')?.kind).toBe('module');
    expect(crumbsOf(tree, 'src/app').map((n) => n.id)).toEqual(['ARCH', 'src/app']);
    const flat = flatTree({ tree, root: tree.root, sel: 'src/app', hits: ['src/contracts'], rel: new Set(), fold: {}, unit: '个文件',
      isOpen: () => false, sqOf: () => 's-none', tip: (n) => n.name, label: () => ({ a: '', b: '' }) });
    expect(flat.rows.filter((r) => r.cls.includes(' on')).map((r) => r.id)).toEqual(['ARCH', 'src/app']);
    expect(flat.rows.length).toBe(11);
  });
});

describe('state words', () => {
  it('a task not started is hollow, an empty group neutral (decision 27, lead 11-12 item 3)', () => {
    expect(['pending', 'empty', 'running', 'none'].map(sqClassOf)).toEqual(['s-notyet', 's-none', 's-running', 's-none']);
  });
  it('the worse state wins, the first on a tie; empty is the least', () => {
    expect([worstState('waiting', 'failed'), worstState('none', 'empty'), worstState('decide', 'decide')]).toEqual(['failed', 'none', 'decide']);
  });
});
