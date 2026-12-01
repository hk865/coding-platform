/**
 * The full architecture page's pure layering and cycle helpers (`maps/arch-layout.ts`, `maps/arch-repo.ts`; board
 * ArchOverview.dc.html `lpLayers`, `layerRows`, `transitiveReduction`, `countCycles`). The expected values are worked
 * by hand from the board's rules: dependents above dependencies, a cycle broken where the fewest references run
 * against it, at most four nodes per row, an implied edge not drawn twice. The whole page over the board scene is
 * `tests/web/pages/ArchOverview.test.tsx` (and the paired screenshots), so the routing numbers are not repeated here.
 */
import { describe, expect, it } from 'vitest';
import { layerRows, lpLayers, transitiveReduction } from '../../../src/web/maps/arch-layout.js';
import { countCycles, type LevelEdge } from '../../../src/web/maps/arch-repo.js';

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
