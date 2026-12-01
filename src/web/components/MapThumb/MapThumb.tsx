import type { ReactNode } from 'react';
import type { MapRow } from '../../maps/rows.js';
import type { ThumbBar } from '../../maps/thumb.js';
import { TreeRow, type TreeRowHandlers } from './TreeRow.js';
import type { usePanZoom } from './usePanZoom.js';

export type MapThumbProps = {
  /** `thumbLayout().flat.rows` (or the page's own laid-out rows). */
  rows: readonly MapRow[];
  /** `tree g-tree` / `tree g-outline outline`, `+ focus` while something is focused. */
  treeClass: string;
  /** `thumbOffset()`: the viewport's class and where the tree sits. */
  view: { cls: string; x: number; y: number };
  /** `usePanZoom()`'s handlers; a map that does not pan leaves it out. */
  pan?: ReturnType<typeof usePanZoom> | undefined;
  /** The line above the tree and 回到起点 (`thumbBar()`). */
  bar?: (ThumbBar & { onBack(): void }) | null | undefined;
  /** The dependency line while a relation is hovered (`relPath`). */
  rel?: { d: string; head: string } | null | undefined;
  /** The architecture map's semantic arcs. */
  arcs?: ReadonlyArray<{ d: string; head: string; cls: string }> | undefined;
  /** A row's semantic label (architecture map, 语义联系 on). */
  semOf?: ((id: string) => string) | undefined;
  /** The hover card (a `HoverCard` with `placement: 'map'`). */
  card?: ReactNode;
  on: TreeRowHandlers;
};

/** The right panel's map (Main.dc.html:1740-1823): the tree or outline rows in a viewport that may drag and scroll. */
export function MapThumb({ rows, treeClass, view, pan, bar, rel, arcs = [], semOf, card, on }: MapThumbProps) {
  return (
    <>
      {bar?.show ? (
        <div className="tp-bar">
          <span className={bar.cls} title={bar.tip}>{bar.text}</span>
          {bar.canBack ? (
            <button className="btn-text tp-back" type="button" onClick={bar.onBack} title="树回到原处，你打开的节点收起（三层的起点）">回到起点</button>
          ) : null}
        </div>
      ) : null}
      <div className={view.cls} {...pan}>
        <div className={treeClass} style={{ left: view.x + 'px', top: view.y + 'px' }}>
          {rows.map((r) => <TreeRow key={r.id} row={r} sem={semOf?.(r.id)} on={on} />)}
          {rel ? <svg className="deps" aria-hidden="true"><path className="dl" d={rel.d} /><path className="dl" d={rel.head} /></svg> : null}
          {arcs.map((sa, i) => (
            <svg key={i} className={'deps ov-sem sem-arc' + sa.cls} aria-hidden="true"><path className="ln" d={sa.d} /><path className="hd" d={sa.head} /></svg>
          ))}
        </div>
        {card}
      </div>
    </>
  );
}
