/**
 * The full architecture page's pure layering and cycle helpers (`maps/arch-layout.ts`, `maps/arch-repo.ts`; board
 * ArchOverview.dc.html `lpLayers`, `layerRows`, `transitiveReduction`, `countCycles`). The expected values are worked
 * by hand from the board's rules: dependents above dependencies, a cycle broken where the fewest references run
 * against it, at most four nodes per row, an implied edge not drawn twice. The whole page over the board scene is
 * `tests/web/pages/ArchOverview.test.tsx` (and the paired screenshots), so the routing numbers are not repeated here.
 */
import { describe, expect, it } from 'vitest';
import { ArchMap, layerRows, lpLayers, transitiveReduction, type GraphLayout } from '../../../src/web/maps/arch-layout.js';
import { countCycles, type LevelEdge } from '../../../src/web/maps/arch-repo.js';
import type { ArchRepoEdge, ArchRepoModel, ArchRepoNode } from '../../../src/web/view-model/arch-overview.js';

const edge = (from: string, to: string, n = 1): LevelEdge => ({ id: from + '>' + to, from, to, n } as LevelEdge);

describe('architecture levels', () => {
  it('layers dependents above their dependencies by the longest path; an unlinked node sits on the last layer', () => {
    /* broken: a → c drawn as a one-step edge pulls c up to layer 1, or d floats to the top */
    expect(lpLayers(['a', 'b', 'c', 'd'], [edge('a', 'b'), edge('b', 'c'), edge('a', 'c')])).toEqual({ a: 0, b: 1, c: 2, d: 2 });
  });

  it('breaks a cycle where the fewest references run against it', () => {
    /* a → b carries 10 references, b → a one: b → a is the upward one, so a stays on top */
    expect(lpLayers(['a', 'b'], [edge('a', 'b', 10), edge('b', 'a', 1)])).toEqual({ a: 0, b: 1 });
    expect(lpLayers(['a', 'b'], [edge('a', 'b', 1), edge('b', 'a', 10)])).toEqual({ a: 1, b: 0 });
  });

  it('wraps a wide layer after four nodes, in layer order', () => {
    const lay = { a: 0, b: 1, c: 1, d: 1, e: 1, f: 1 };
    expect(layerRows(['a', 'b', 'c', 'd', 'e', 'f'], lay)).toEqual([['a'], ['b', 'c', 'd', 'e'], ['f']]);
  });

  it('keeps only the edges no other path implies', () => {
    const kept = transitiveReduction([edge('a', 'b'), edge('b', 'c'), edge('a', 'c'), edge('c', 'd')]).map((e) => e.id);
    expect(kept).toEqual(['a>b', 'b>c', 'c>d']);
  });

  it('counts elementary cycles up to the cap', () => {
    const out = { a: ['b'], b: ['a', 'c'], c: ['b'] };
    expect(countCycles(['a', 'b', 'c'], out, 100)).toBe(2);
    expect(countCycles(['a', 'b', 'c'], out, 1)).toBe(1);
  });
});

/* Polish 121-178 rule 6: every number the project level's layout gives is finite and no two modules overlap, whatever
   area groups the project has (most projects have no 业务 module; the real G6 projects put every module in 支撑). */
const mod = (id: string, group?: string): ArchRepoNode => ({ id, name: id, kind: 'module', parentId: 'SYS', path: id,
  responsibility: '', taskIds: [], state: 'none', counts: { files: 0, tasks: 0 }, touched: 0, possible: false, ...(group ? { group } : {}) });
const ref = (from: string, to: string): ArchRepoEdge => ({ from, to, kind: 'module_dependency', count: 2 });
const projectLayout = (mods: ArchRepoNode[], edges: ArchRepoEdge[]) => new ArchMap({ rootId: 'SYS', edges, workPaths: [],
  workCounts: null, workModules: [], fileDir: {}, dirNodes: [], declared: [],
  nodes: [{ ...mod('SYS'), kind: 'system', parentId: null }, ...mods] } satisfies ArchRepoModel).layout('SYS', 'sem') as GraphLayout;
const numbersOf = (lay: GraphLayout) => [lay.w, lay.h, lay.head.x, lay.head.y,
  ...Object.values(lay.pos).flatMap((p) => [p.x, p.y, p.w, p.h]), ...lay.boxes.flatMap((b) => [b.x, b.y, b.w, b.h]),
  ...lay.paths.flatMap((p) => p.pts.flat()), ...Object.values(lay.labels).flatMap((l) => [l.x, l.y])];
const overlaps = (lay: GraphLayout) => Object.values(lay.pos).flatMap((a, i, all) => all.slice(i + 1)
  .filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map((b) => a.id + '×' + b.id));
const G6 = ['README', 'users', 'src', '.workbench', 'orders', 'root-files', 'rules', 'test'];

describe('the project level’s layout', () => {
  it.each([
    ['no 业务 group (outer, core, shared, 支撑)', [mod('src/app', 'outer'), mod('src/core/a', 'core'), mod('src/core/b', 'core'),
      mod('src/contracts', 'shared'), mod('docs')], [ref('src/app', 'src/core/a'), ref('src/core/a', 'src/core/b')], 5],
    ['the G6 shape: eight ungrouped modules in 支撑, referencing each other', G6.map((id) => mod(id)),
      [ref('src', 'users'), ref('src', 'orders'), ref('test', 'src'), ref('users', 'orders'), ref('rules', 'src')], 8],
    ['one row only', [mod('a', 'core'), mod('b', 'core')], [], 2],
    ['an empty project', [], [], 0],
  ] as Array<[string, ArchRepoNode[], ArchRepoEdge[], number]>)('%s: finite numbers, no two modules overlap', (_name, mods, edges, n) => {
    const lay = projectLayout(mods, edges);
    expect(Object.keys(lay.pos)).toHaveLength(n);
    expect(numbersOf(lay).filter((v) => !Number.isFinite(v))).toEqual([]);
    expect(overlaps(lay)).toEqual([]);
    /* polish 121-178 package 3: the catalog has no grouping, so no box is named after one platform's layers (外层, 核心模块, 共享) */
    expect(lay.boxes.map((b) => b.name).filter((name) => name !== null)).toEqual([]);
  });

  it('A10: a line whose count is missing carries no count (not 还没接通); a counted one keeps its number', () => {
    const lay = projectLayout([mod('a', 'core'), mod('b', 'core'), mod('c', 'core')],
      [ref('a', 'c'), { from: 'b', to: 'c', kind: 'module_dependency' } as unknown as ArchRepoEdge]);
    expect(Object.fromEntries(lay.paths.map((p) => [p.e.from + '>' + p.e.to, p.text]))).toEqual({ 'a>c': '2', 'b>c': '' });
    expect(Object.keys(lay.labels)).toHaveLength(1);
  });
});
