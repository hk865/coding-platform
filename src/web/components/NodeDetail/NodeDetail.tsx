import { Fragment, type ReactNode } from 'react';
import { Button } from '../Button/index.js';

export type NodeDetailItem = { sq: string; name: string; onGo(): void; onOver?: (() => void) | undefined; onOut?: (() => void) | undefined };
/** A path of the node: a file or folder opens (`onOpen`), a changed file also offers 看 Diff; a planned path stays text. */
export type NodeDetailFile = { parts: string[]; tip: string; onOpen?: (() => void) | undefined; onDiff?: (() => void) | undefined };
export type NodeDetailRelation = { k: string; items: NodeDetailItem[]; files: NodeDetailFile[]; lines: ReactNode[]; text: string | null };
export type NodeDetailAct = { label: string; onGo(): void };

export type NodeDetailProps = {
  sq: string; name: string; tx: string; word: string;
  /** "：reason" after the state word, or empty. */
  why: string;
  crumbs: ReadonlyArray<{ name: string; current: boolean; onGo(): void }>;
  /** Null leaves the row out (the task map page draws only what it has); the agent left out too (no page with the maps reads a real owner). */
  agent?: string | null | undefined; sem: string | null;
  rel: readonly NodeDetailRelation[];
  /** The page's actions (`.d-acts`); a page that draws its own row (TaskMap: confirm cards, 停止) leaves it out. */
  acts?: ReadonlyArray<NodeDetailAct> | undefined;
  /** The other pinned nodes of this map (drawn under a map only). */
  pins: ReadonlyArray<{ sq: string; name: string; onGo(): void }>;
  pinned: boolean;
  /** A node page (its own tab) instead of the detail under a map. */
  page?: boolean | undefined;
  /** 关闭详情 (under a map). */
  onClose?: (() => void) | undefined;
  /** The close button's words (TaskMap: 关闭并取消固定 for a pinned node). */
  closeLabel?: string | undefined;
  /** More state lines under the first one (TaskMap: review pending, the replay moment). */
  notes?: ReactNode;
  /** More rows of the list after 关系 (TaskMap: 架构, 参与). */
  rows?: ReactNode;
  /** What follows the list, before the actions (TaskMap: 更多, the confirm cards, its own actions and failures). */
  children?: ReactNode;
};

/**
 * The node detail (Main.dc.html:1963-2028 = Decide = Done, the newest copy: pinned list and mark, relation lines,
 * the page's own actions; TaskMap.dc.html:609-746 adds its blocks through `notes`, `rows` and `children`): state, path,
 * agent, semantics, relations and actions.
 */
export function NodeDetail(d: NodeDetailProps) {
  const closeLabel = d.closeLabel ?? '关闭详情';
  return (
    <section className={'detail' + (d.page ? ' is-page' : '')} aria-label="节点详情">
      {d.pins.length > 0 ? (
        <div className="d-pins">
          <span>已固定</span>
          {d.pins.map((p, i) => (
            <button key={i} className="d-item" type="button" onClick={p.onGo}><span className={p.sq} aria-hidden="true" />{p.name}</button>
          ))}
        </div>
      ) : null}
      <div className="d-head">
        <span className={d.sq} aria-hidden="true" />
        <span className="d-title ellipsis">{d.name}</span>
        {d.pinned ? <span className="d-pinned">已固定</span> : null}
        {d.onClose ? (
          <Button kind="icon" size="sm" icon="close" onClick={d.onClose} aria-label={closeLabel} title={closeLabel} />
        ) : null}
      </div>
      <p className="d-state"><span className={d.tx}>{d.word}</span>{d.why}</p>
      {d.notes}
      <dl className="d-dl">
        <dt>路径/归属</dt>
        <dd>
          <span className="d-crumbs">
            {d.crumbs.map((c, i) => (
              <Fragment key={i}>
                {i > 0 ? <span className="sep">/</span> : null}
                <button className={'c' + (c.current ? ' is-on' : '')} type="button" onClick={c.onGo}>{c.name}</button>
              </Fragment>
            ))}
          </span>
        </dd>
        {d.agent != null ? <><dt>负责的 Agent</dt><dd>{d.agent}</dd></> : null}
        {d.sem !== null ? <><dt>语义</dt><dd>{d.sem}</dd></> : null}
        <dt>关系</dt>
        <dd>
          <div className="d-rel">
            {d.rel.map((gr) => [
              <span key={gr.k + ':k'} className="k">{gr.k}</span>,
              <span key={gr.k + ':v'} className="d-items">
                {gr.items.map((it, i) => (
                  <button key={i} className="d-item" type="button" onClick={it.onGo} onMouseEnter={it.onOver} onMouseLeave={it.onOut}
                    onFocus={it.onOver} onBlur={it.onOut}><span className={it.sq} aria-hidden="true" />{it.name}</button>
                ))}
                {gr.files.map((f, i) => (
                  <span key={i} className="d-fline">
                    {f.onOpen ? (
                      <button className="d-file is-link" type="button" onClick={f.onOpen} title={f.tip}>{f.parts.map((p, k) => <span key={k}>{p}</span>)}</button>
                    ) : <span className="d-file" title={f.tip}>{f.parts.map((p, k) => <span key={k}>{p}</span>)}</span>}
                    {f.onDiff ? <button className="btn-text" type="button" onClick={f.onDiff} title="Git（HEAD）↔ 工作区，逐行">看 Diff</button> : null}
                  </span>
                ))}
                {gr.lines.map((ln, i) => <span key={i} className="d-line">{ln}</span>)}
                {gr.text !== null ? <span>{gr.text}</span> : null}
              </span>,
            ])}
          </div>
        </dd>
        {d.rows}
      </dl>
      {d.children}
      {d.acts ? (
        <div className="d-acts">
          {d.acts.map((a) => <button key={a.label} className="btn-text" type="button" onClick={a.onGo}>{a.label}</button>)}
        </div>
      ) : null}
    </section>
  );
}

/**
 * A path in a node's detail (Main.dc.html:6793 `axFileItem`, data mode): a file opens its page, a folder opens 文件
 * at it, a changed file also offers 看 Diff; a path not in the listing stays text. Before the listing is read every
 * path is taken for a file.
 */
export function detailFileOf(
  path: string, listing: { files: ReadonlySet<string>; dirs: ReadonlySet<string> } | null, changed: boolean,
  open: { file(path: string): void; dir(path: string): void; diff(path: string): void },
): NodeDetailFile {
  const isFile = listing === null || listing.files.has(path);
  const isDir = !isFile && listing !== null && listing.dirs.has(path);
  const parts = path.split('/').map((x, i, a) => (i < a.length - 1 ? x + '/' : x));
  return {
    parts,
    tip: isFile ? '打开文件：' + path : isDir ? '在“文件”里展开：' + path : path + '（仓库里还没有这个文件）',
    onOpen: isFile ? () => open.file(path) : isDir ? () => open.dir(path) : undefined,
    onDiff: changed ? () => open.diff(path) : undefined,
  };
}
