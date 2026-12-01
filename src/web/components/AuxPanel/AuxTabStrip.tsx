import { useState } from 'react';
import { Button } from '../Button/index.js';
import { Icon } from '../Icon/index.js';
import { Menu, MenuItem } from '../Menu/index.js';
import type { AuxTabKey, AuxTabView } from './views.js';

export type AuxTabStripProps = {
  tabs: readonly AuxTabView[];
  newItems: ReadonlyArray<{ key: string; label: string; open: boolean }>;
  maxed: boolean;
  /** Quotes waiting in the draft while 放大 hides the composer (`.pt-q`); a click restores the panel. */
  quotesWhileMax: number;
  on: {
    pick(key: AuxTabKey): void; close(key: AuxTabKey): void; open(key: string): void;
    toggleMax(): void; hide(): void; restoreFromMax(): void;
  };
};

/**
 * The right panel's tab strip (Main.dc.html:1379-1418): 任务图 / 架构图 stay; tool tabs, file pages and node pages
 * close with ×; + opens a tool tab (or another 命令 page); 放大 hides the centre; the last button hides the panel.
 */
export function AuxTabStrip({ tabs, newItems, maxed, quotesWhileMax, on }: AuxTabStripProps) {
  const [newOpen, setNewOpen] = useState(false);
  const maxLabel = maxed ? '还原右栏' : '放大右栏';
  return (
    <div className="ptabs aux">
      <div className="pt-list" role="tablist" aria-label="辅助页">
        {tabs.map((t) => (
          <span key={t.key} className={t.cls}>
            <button className="nm" type="button" role="tab" aria-selected={t.on} onClick={() => on.pick(t.key)} title={t.tip}>{t.name}</button>
            {t.dirty ? <span className="dirty" title="有未保存的修改"><span className="sr-only">有未保存的修改</span></span> : null}
            {t.canClose ? (
              <button className="x" type="button" onClick={() => on.close(t.key)} aria-label={t.closeLabel} title="关闭">
                <Icon name="close" size="xs" />
              </button>
            ) : null}
          </span>
        ))}
      </div>
      <div className="pt-acts">
        {maxed && quotesWhileMax > 0 ? (
          <button className="btn-text pt-q" type="button" onClick={on.restoreFromMax} title="还原右栏，回到输入框；引用还没有发送">
            草稿里 {quotesWhileMax} 条引用
          </button>
        ) : null}
        <Menu label="新建页签" open={newOpen} onOpenChange={setNewOpen}
          trigger={{ kind: 'icon', size: 'sm', icon: 'plus', 'aria-label': '新建页签', title: '新建页签' }}>
          {newItems.map((m) => (
            <MenuItem key={m.key} className={m.open ? 'is-on' : undefined} onSelect={() => { setNewOpen(false); on.open(m.key); }}>
              {m.label}{m.open ? <span className="ck">已打开</span> : null}
            </MenuItem>
          ))}
        </Menu>
        <Button kind="icon" size="sm" icon={maxed ? 'restore' : 'maximize'} aria-pressed={maxed} aria-label={maxLabel} title={maxLabel}
          onClick={on.toggleMax} />
        <Button kind="icon" size="sm" icon="panelHide" aria-label="隐藏右栏" title="隐藏右栏" onClick={() => { setNewOpen(false); on.hide(); }} />
      </div>
    </div>
  );
}
