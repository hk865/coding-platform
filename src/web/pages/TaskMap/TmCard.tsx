import { Fragment, type CSSProperties } from 'react';
import { scaleStyle, useUiScale } from '../../components/AppShell/index.js';

export type TmCardProps = {
  style: CSSProperties;
  sq: string; name: string; word: string; tx: string; why?: string;
  rows?: ReadonlyArray<{ k: string; v: string; cls?: string }>;
  dlCls?: string;
  /** A calendar card's 任务 (squares and names) and 工作线; drawn only when there are any. */
  tasks?: ReadonlyArray<{ name: string; sq: string }>; more?: string; mem?: string;
  hint: string;
  /** The map cards always draw their hint line; the calendar cards only when there is a hint. */
  hintAlways?: boolean;
};

/**
 * The task map's hover card in the board's DOM (TaskMap.dc.html:230-239, 333-343, 397-417, 430-446, 543-563): the head,
 * the state line, the facts and the hint are always drawn as the board drew them, and `left`/`top`/`bottom` come from
 * the layout as each card placed itself. The shared `HoverCard` clamps `left` and leaves empty blocks out, so it is
 * not used here (same look, different DOM; see the page README). `style`'s px are the 13px design's, drawn at the 字号
 * scale.
 */
export function TmCard({ style, sq, name, word, tx, why = '', rows = [], dlCls = 'hc-dl', tasks, more = '', mem = '', hint, hintAlways = true }: TmCardProps) {
  const scale = useUiScale();
  return (
    <div className="hcard" style={scaleStyle(style, scale)} role="tooltip">
      <div className="hc-head"><span className={sq} aria-hidden="true"></span><span className="hc-name">{name}</span></div>
      <p className="hc-state"><span className={tx}>{word}</span>{why}</p>
      <dl className={dlCls}>
        {rows.map((r, i) => <Fragment key={i}><dt>{r.k}</dt><dd className={r.cls || undefined}>{r.v}</dd></Fragment>)}
        {tasks && tasks.length > 0 ? (
          <>
            <dt>任务</dt>
            <dd><span className="hc-items">
              {tasks.map((t, i) => <span className="hc-item" key={i}><span className={t.sq} aria-hidden="true"></span>{t.name}</span>)}
              {more ? <span className="hc-more">{more}</span> : null}
            </span></dd>
          </>
        ) : null}
        {mem ? <><dt>工作线</dt><dd>{mem}</dd></> : null}
      </dl>
      {hintAlways || hint ? <p className="hc-hint">{hint}</p> : null}
    </div>
  );
}
