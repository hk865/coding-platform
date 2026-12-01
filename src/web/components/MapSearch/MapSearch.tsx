import type { KeyboardEvent } from 'react';
import { Button } from '../Button/index.js';
import { SearchField } from '../SearchField/index.js';

export type MapSearchResult = { key: string; sq: string; name: string; path: string; onGo(): void };

export type MapSearchProps = {
  placeholder: string;
  value: string;
  /** n 个，在 …; 没有匹配; or another note beside the field. */
  note: string | null;
  onChange(value: string): void;
  /** Enter: go to the first hit. */
  onEnter(): void;
  /** 清除查找 is offered (a search, or Goals' conflict hits). */
  clearable: boolean;
  onClear(): void;
  /** Extra classes on the field (`ov-search`). */
  className?: string | undefined;
};

/**
 * The map's search field and its clear button (Main.dc.html:1429-1441). Esc (lead ruling 12, `SearchField`): the
 * first press clears the words, which also folds the results; a press on an empty field leaves it.
 */
export function MapSearch({ placeholder, value, note, onChange, onEnter, clearable, onClear, className }: MapSearchProps) {
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') onEnter(); };
  return (
    <>
      <SearchField placeholder={placeholder} value={value} note={note} onChange={onChange} onKeyDown={keyDown} className={className} />
      {clearable ? <Button kind="icon" size="xs" icon="close" onClick={onClear} aria-label="清除查找" title="清除查找" /> : null}
    </>
  );
}

/** The hits under the toolbar (≤ 6 rows, Main.dc.html:1456-1467) and how many more stay lit on the map. */
export function MapSearchResults({ rows, more }: { rows: readonly MapSearchResult[]; more: string }) {
  if (rows.length === 0) return null;
  return (
    <div className="qlist" aria-label="查找结果">
      {rows.map((h) => (
        <button key={h.key} className="qrow" type="button" onClick={h.onGo}>
          <span className={h.sq} aria-hidden="true" />
          <span className="qname">{h.name}</span>
          <span className="qpath">{h.path}</span>
        </button>
      ))}
      {more !== '' ? <span className="qmore">{more}</span> : null}
    </div>
  );
}
