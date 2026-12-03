/**
 * The task map's own layouts (src/web/maps/dag.ts, calendar.ts, track.ts, time.ts), moved from TaskMap.dc.html. The
 * expected values are the board's rules: E34-2 (no invented edge, the band apart), E34-3 (layers follow the longest
 * dependency chain, an implied edge is only a drawing hint), E34-7 (a DST day has the hours it really has, two cells
 * of unknown counts say 未知 alone), decision 49·03 (the 未知 sentence) and lead ruling 12-01 (axis labels that do not
 * fit give way). A break here moves nodes or rewords cells.
 */
import { describe, expect, it } from 'vitest';
import { dagGraph, dagLayout, pathOf, textWidth } from '../../../src/web/maps/dag.js';
import { trackTicks, unknownText, type ActCell } from '../../../src/web/maps/calendar.js';
import { dur, hourSlots } from '../../../src/web/maps/time.js';
import { concurrency, resultKeyOf, type TrackModel, type TrackWindow } from '../../../src/web/maps/track.js';

const edge = (taskId: string, dependsOnId: string) => ({ taskId, dependsOnId, requires: null });

describe('the DAG', () => {
  const D = { nodes: ['a', 'b', 'c', 'd', 'x'], band: ['x'], edges: [edge('b', 'a'), edge('c', 'b'), edge('c', 'a'), edge('d', 'c'), edge('z', 'a')] };
  const G = dagGraph(D, (id) => id !== 'task:z');

  it('keeps the band apart, drops unknown Tasks and marks only the implied edge as transitive (E34-2)', () => {
    expect(G.dag).toEqual(['task:a', 'task:b', 'task:c', 'task:d']);
    expect(G.band).toEqual(['task:x']);
    expect(G.deps.get('task:c')).toEqual(['task:b', 'task:a']);
    expect([...G.trans]).toEqual(['task:a>task:c']);
  });

  it('puts each Task one layer below its deepest dependency and routes the implied edge apart (E34-3)', () => {
    const lay = dagLayout(G, (id) => id, null);
    expect(['task:a', 'task:b', 'task:c', 'task:d'].map((id) => lay.layer.get(id))).toEqual([0, 1, 2, 3]);
    expect(['task:a', 'task:b', 'task:c', 'task:d'].map((id) => lay.pos.get(id)!.y)).toEqual([0, 50, 100, 150]);
    expect(lay.edges.filter((e) => e.trans).map((e) => e.a + '>' + e.b)).toEqual(['task:a>task:c']);
    expect(lay.edges.filter((e) => !e.trans)).toHaveLength(3);
  });

  it('cuts a name at the cap the page gives and joins the lines into one node above it (polish 121-178 package 3, M13)', () => {
    const long = () => '一'.repeat(30);
    /* 30 characters at 12px are 360 wide: cut at 112 by default, at 240 when the canvas has room; plus 31 for the square */
    expect(dagLayout(G, long, null).pos.get('task:a')!.w).toBe(143);
    expect(dagLayout(G, long, null, 240).pos.get('task:a')!.w).toBe(271);
    /* c has two lines in (b → c and the implied a → c): both bend to 11 above c's square and share the last stretch */
    const lay = dagLayout(G, (id) => id, null);
    const c = lay.pos.get('task:c')!;
    expect(lay.edges.filter((e) => e.b === 'task:c').map((e) => e.pts.slice(-2)))
      .toEqual([[[c.x + 10, c.y + 3 - 11], [c.x + 10, c.y + 3]], [[c.x + 10, c.y + 3 - 11], [c.x + 10, c.y + 3]]]);
    expect(lay.edges.find((e) => e.b === 'task:d')!.pts).toHaveLength(2);
  });

  it('draws an S-curve between layers and a straight line down a column', () => {
    expect(pathOf([[10, 17], [10, 50]], 0, 0)).toBe('M10 17 L10 50');
    expect(pathOf([[10, 17], [30, 53]], 4, 2)).toBe('M6 15 C6 33 26 33 26 51');
    expect(textWidth('任务 a', 12)).toBeCloseTo(12 * 2 + 3.6 + 7.44);
  });

  it('an empty plan is an empty layout, not an infinite one', () => {
    const lay = dagLayout(dagGraph({ nodes: [], band: [], edges: [] }, () => true), (id) => id, null);
    expect([lay.width, lay.height]).toEqual([0, 0]);
  });
});

describe('the calendar and the track', () => {
  const cell = (unk: Partial<ActCell['unk']>): ActCell => ({ key: 'k', st: 0, ed: 0, ck: 0, tasks: [], lines: [], complete: false, future: false,
    unk: { inProgressRuns: 0, inProgressQueries: 0, uncountedRuns: 0, uncountedQueries: 0, ...unk }, moreTasks: 0, moreSessions: 0,
    localDate: '2026-10-04', localHour: 8, dayIndex: 0, startMinute: 0, endMinute: 60 });

  it('words an incomplete cell (decision 49·03): one cell gives its reasons, two give 未知 alone', () => {
    expect(unknownText([cell({ inProgressRuns: 1, uncountedQueries: 2 })])).toBe('未知：1 次执行还在进行；2 个查询没有统计');
    expect(unknownText([cell({ inProgressRuns: 1 }), cell({ uncountedRuns: 3 })])).toBe('未知');
    expect(unknownText([])).toBe('未知');
  });

  it('a local day has the hours it really has (E34-7: never an assumed 24 on a DST day)', () => {
    const start = new Date(2026, 9, 4).getTime() / 60000;
    const end = new Date(2026, 9, 5).getTime() / 60000;
    expect(hourSlots(start, end)).toHaveLength(Math.round((end - start) / 60));
    expect(hourSlots(start, start + 90).map((s) => s.end - s.start)).toEqual([60, 30]);
  });

  it('keeps the board result words and durations', () => {
    expect([resultKeyOf('run', 'outcome_unknown'), resultKeyOf('check', 'INCONCLUSIVE'), resultKeyOf('query', 'answered'), resultKeyOf('check', 'x')])
      .toEqual(['unknown', 'incomplete', 'answered', 'failed']);
    expect([dur(0, 0.5), dur(0, 12), dur(0, 135)]).toEqual(['30 秒', '12 分', '2 小时 15 分']);
  });

  it('a closed group counts the peak of lines at work at once', () => {
    const Wn = { mode: 'span' as const, w0: 0, w1: 100, d0: 0, nd: 1, X: (m: number) => m, inv: (p: number) => p,
      inWin: (a: number, b: number) => b > 0 && a < 100, lo: 0, hi: 100, slots: [] };
    const bar = (s0: number, e0: number) => ({ s0, e0 }) as never;
    const C = concurrency([{ bars: [bar(10, 30)] }, { bars: [bar(20, 40)] }, { bars: [bar(50, 60)] }], Wn);
    expect(C.k).toBe(2);
    expect(C.segs.map((s) => s.cls)).toEqual(['wl-c wl-c1', 'wl-c wl-c2', 'wl-c wl-c1', 'wl-c wl-c1']);
  });
});

describe('the track axis on a narrow canvas (lead ruling 12-01)', () => {
  /* 今天 0:00–10:00: a tick an hour at x = 0, 10 … 90; a label is 5 × 0.6 = 3em wide and keeps 0.5em from the last one kept */
  const Wn = { mode: 'span', w0: 0, w1: 600, X: (t: number) => t / 6, inWin: () => false } as unknown as TrackWindow;
  const kept = (em: number | null) => {
    const { ticks } = trackTicks({ now: 0, events: [] } as unknown as TrackModel, Wn, { long: false, full: false, cell: null, em });
    expect(ticks).toHaveLength(10);
    return ticks.flatMap((k, i) => (k.label === '' ? [] : [i]));
  };
  it.each([
    ['a wide axis keeps every label', 100, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
    ['ticks 3em apart keep every other label', 30, [0, 2, 4, 6, 8]],
    ['ticks 1em apart keep every fourth', 10, [0, 4, 8]],
    ['a very narrow axis keeps the first and the last', 4, [0, 9]],
    ['narrower still keeps one', 3, [0]],
    ['an axis not laid out yet keeps every label', null, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
  ] as const)('%s (catches labels drawn over each other, or dropped with room to spare)', (_, em, want) => {
    expect(kept(em)).toEqual(want);
  });
});
