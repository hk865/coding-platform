import type { ReactNode } from 'react';
import { FullPageLink, TASK_MAP_BIG_TITLE } from '../FullPageLink/index.js';
import { Seg, type SegOption } from '../Seg/index.js';

export type MapToolbarProps<V extends string> = {
  view: V;
  views: ReadonlyArray<SegOption<V>>;
  onView(view: V): void;
  /** `MapSearch`, when the map has one. */
  search?: ReactNode;
  /** 语义联系 (the architecture map). */
  semantic?: { on: boolean; onToggle(): void } | null | undefined;
  legend: { on: boolean; onToggle(): void };
  /** 整页查看 (the task map's own page). */
  fullPageTo?: string | null | undefined;
};


/** The map's tool row (Main.dc.html:1421-1454): 树 / 大纲, the search, 语义联系, 图例 and 在大窗格里打开 (was 整页查看). */
export function MapToolbar<V extends string>({ view, views, onView, search, semantic, legend, fullPageTo }: MapToolbarProps<V>) {
  return (
    <div className="ptools">
      <Seg label="视图" value={view} options={views} onChange={onView} />
      {search}
      {semantic ? (
        <button className={'seg-btn' + (semantic.on ? ' is-on' : '')} type="button" aria-pressed={semantic.on} onClick={semantic.onToggle}
          title="Agent 写下的联系和流程，不是代码依赖">语义联系</button>
      ) : null}
      <button className={'seg-btn' + (legend.on ? ' is-on' : '')} type="button" onClick={legend.onToggle} aria-pressed={legend.on}>图例</button>
      {fullPageTo ? <FullPageLink to={fullPageTo} title={TASK_MAP_BIG_TITLE}>在大窗格里打开</FullPageLink> : null}
    </div>
  );
}
