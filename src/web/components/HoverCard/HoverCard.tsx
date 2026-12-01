import { Fragment, type CSSProperties } from 'react';
import { px, scalePx, useUiScale } from '../AppShell/index.js';

export type HoverCardRow = {
  k: string;
  v: string;
  /** A sentence that may run to two lines and is cut there (`.hc-sem`, the map cards' 语义). */
  clamp2?: boolean | undefined;
};

/** A key whose value is a short list of squares and names (a map card's 任务), with “还有 n 个” after it. */
export type HoverCardItems = { k: string; list: ReadonlyArray<{ sq: string; name: string }>; more: string | null };

/**
 * Where the card sits (kit.css §11 and §19.3): under or over a rail row (`.lv-card`, `.is-up`); at a point of a map
 * (`left` kept inside the map, `top` or `bottom` from the layout); or beside a line view's facts, controls or mode
 * row, where the parent's kit rule places a plain `.hcard`.
 */
export type HoverCardPlacement =
  | { kind: 'rail'; up: boolean }
  | { kind: 'map'; x: number; top?: string | undefined; bottom?: string | undefined }
  | { kind: 'anchor' };

export type HoverCardProps = {
  name: string;
  /** The class of the square or dot before the name (`sq z10 s-running`, `dot s-idle`), as the view-model gives it. */
  lead?: string | undefined;
  /** The state word in its colour class (`tx-running`) and what follows it (a reason, “，正在…”). */
  state?: { word: string; tx: string; tail: string } | undefined;
  rows: ReadonlyArray<HoverCardRow>;
  items?: HoverCardItems | undefined;
  hint?: string | undefined;
  placement: HoverCardPlacement;
  /** `lv-dl`: the rail card's key column fits its words; `k3`: a 40px key column for three-character keys. */
  dlClass?: 'lv-dl' | 'k3' | undefined;
};

/**
 * The hover information card (kit.css §11 `.hcard`): only what the page has already read, nothing is fetched for it.
 * It appears after a short CSS delay, never takes the pointer, and is a `tooltip`. A map card's place is the 13px
 * design's px (the layout code's), drawn at the 字号 scale with the card's own 272px width.
 */
export function HoverCard({ name, lead, state, rows, items, hint, placement, dlClass }: HoverCardProps) {
  const scale = useUiScale();
  const cls = 'hcard' + (placement.kind === 'rail' ? ' lv-card' + (placement.up ? ' is-up' : '') : '');
  const style: CSSProperties | undefined = placement.kind !== 'map' ? undefined
    : { left: `clamp(0px, ${px(placement.x, scale)}, calc(100% - ${px(272, scale)}))`,
      top: placement.top === undefined ? undefined : scalePx(placement.top, scale),
      bottom: placement.bottom === undefined ? undefined : scalePx(placement.bottom, scale) };
  return (
    <div className={cls} style={style} role="tooltip">
      <div className="hc-head">
        {lead ? <span className={lead} aria-hidden="true"></span> : null}
        <span className="hc-name">{name}</span>
      </div>
      {state ? <p className="hc-state"><span className={state.tx}>{state.word}</span>{state.tail}</p> : null}
      {rows.length > 0 || items ? (
        <dl className={'hc-dl' + (dlClass ? ' ' + dlClass : '')}>
          {rows.map((row, index) => (
            <Fragment key={String(index) + row.k}>
              <dt>{row.k}</dt>
              <dd className={row.clamp2 ? 'hc-sem' : undefined}>{row.v}</dd>
            </Fragment>
          ))}
          {items ? (
            <>
              <dt>{items.k}</dt>
              <dd>
                <span className="hc-items">
                  {items.list.map((item, index) => (
                    <span className="hc-item" key={String(index) + item.name}><span className={item.sq} aria-hidden="true"></span>{item.name}</span>
                  ))}
                  {items.more ? <span className="hc-more">{items.more}</span> : null}
                </span>
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {hint ? <p className="hc-hint">{hint}</p> : null}
    </div>
  );
}
