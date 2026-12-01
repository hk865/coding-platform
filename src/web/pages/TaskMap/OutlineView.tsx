import { useMemo, type SyntheticEvent } from 'react';
import { scalePath, uiScale, useUiScale } from '../../components/AppShell/index.js';
import { flatOutline } from '../../maps/flat-outline.js';
import { posMap, posOf, type NodePos } from '../../maps/positions.js';
import type { MapRowOptions } from '../../maps/rows.js';
import { findUnder } from '../../maps/tree.js';
import type { TaskMapData } from '../../view-model/task-map.js';
import {
  cardHint, groupSq, runningValue, taskCard, taskTip, type TmNode, type TmSource, type TmTree,
} from './model.js';
import { TmCard } from './TmCard.js';

/** What the canvas shows under the bar at the 1440 × 1000 frame (used only where the page cannot be measured). */
const VIEW_H = 898;
const ROW_END = 600;

export type OutlineState = {
  sel: string | null; q: string; att: string | null; hover: string | null; relHover: string | null;
  open: Readonly<Record<string, boolean>>; ofold: Readonly<Record<string, boolean>>; legend: boolean;
};
export type OutlineProps = {
  tree: TmTree; data: TaskMapData; card: Parameters<typeof taskCard>[0]; st: OutlineState; note: string;
  measured: { treeW: number; visTop: number; visBottom: number } | null;
  selRef(el: HTMLElement | null): void;
  on: {
    pick(row: { id: string; canOpen: boolean; open: boolean }): void; pin(id: string, open: string[]): void; unfold(key: string): void;
    hover(id: string, event: SyntheticEvent<HTMLElement>): void; unhover(): void; pendingWork(): void;
  };
};

type Options = MapRowOptions<TmSource>;

/** By default the page opens the root's groups that hold 需要你决定 / 失败 / 受阻 (more first), then those with work in
 * motion, until about 1¼ screens are used; your own open / close always wins (TaskMap.dc.html `autoOpen`). */
function autoOpen(tree: TmTree, o: Options): Set<string> {
  const root = tree.root;
  const c = (n: TmNode, k: string) => n.cnt[k] ?? 0;
  const cands = root.kids.map((k, i) => ({ k, i, a: [c(k, 'decide'), c(k, 'failed'), c(k, 'blocked')] as const }))
    .map((x) => ({ ...x, att: x.a[0] + x.a[1] + x.a[2] > 0 }))
    .filter((x) => x.k.kids.length > 0 && (x.att || x.k.hasAct))
    .sort((p, q) => (p.att ? 0 : 1) - (q.att ? 0 : 1) || q.a[0] - p.a[0] || q.a[1] - p.a[1] || q.a[2] - p.a[2] || p.i - q.i)
    .map((x) => x.k.id);
  const acc = new Set<string>();
  const cap = Math.round(VIEW_H * 1.25);
  for (const id of cands) {
    acc.add(id);
    if (flatOutline({ ...o, sel: null, hits: [], rel: new Set(), fold: {}, isOpen: (n) => n === root || acc.has(n.id) }).height > cap) { acc.delete(id); break; }
  }
  return acc;
}

/** The hover card opens beside the rows (left edge right of the widest row), or below the row on a narrow canvas. */
function sideCardPos(p: NodePos, cardX: number, m: OutlineProps['measured'], room: number) {
  const H = 214;
  const vis = m ?? { treeW: null, visTop: -100000, visBottom: room };
  if (vis.treeW === null || vis.treeW >= cardX + 272 + 8) {
    const up = p.rowTop + H > vis.visBottom - 8 && p.rowBottom - H >= vis.visTop;
    return { x: cardX, top: up ? 'auto' : Math.round(p.rowTop) + 'px', bottom: up ? 'calc(100% - ' + Math.round(p.rowBottom) + 'px)' : 'auto' };
  }
  const below = Math.round(p.at.bottom + 6); const above = Math.round(p.at.top - 6);
  const up = below + H > vis.visBottom - 8 && above - H >= vis.visTop;
  return { x: Math.max(0, Math.round(p.at.x)), top: up ? 'auto' : below + 'px', bottom: up ? 'calc(100% - ' + above + 'px)' : 'auto' };
}

/** A row-to-row connector: it leaves each row after its text and runs in a lane right of every row it passes. */
function rowRelPath(a: NodePos & { row: true }, b: NodePos & { row: true }, lane: number): { d: string; head: string } {
  const r = (v: number) => Math.round(v * 10) / 10;
  const ay = a.my; const by = b.my; const ax = a.end + 6; const bx = b.end + 6;
  const lx = Math.max(lane, ax + 12, bx + 12);
  const dir = by > ay ? 1 : -1; const rr = Math.min(6, Math.abs(by - ay) / 2);
  return { d: 'M' + r(ax) + ' ' + r(ay) + ' H' + r(lx - rr) + ' Q' + r(lx) + ' ' + r(ay) + ' ' + r(lx) + ' ' + r(ay + dir * rr) + ' V' + r(by - dir * rr)
    + ' Q' + r(lx) + ' ' + r(by) + ' ' + r(lx - rr) + ' ' + r(by) + ' H' + r(bx + 1),
  head: 'M' + r(bx + 6) + ' ' + r(by - 3.5) + ' L' + r(bx + 1) + ' ' + r(by) + ' L' + r(bx + 6) + ' ' + r(by + 3.5) };
}

/** 大纲 (TaskMap.dc.html:284-345, `outlineVals`): Goal → Stage → Task, today's states; replay lives in the DAG and 轨道. */
export function OutlineView({ tree, data, card: cardCtx, st, note, measured, selRef, on }: OutlineProps) {
  /* the layout is the 13px design's px; the dependency line is drawn at the 字号 scale (TmCard scales its own) */
  const scale = useUiScale();
  const { byId, root } = tree;
  const sel = st.sel && byId.has(st.sel) ? st.sel : null;
  const goalSt = data.goal.st;
  const base: Options = useMemo(() => ({
    tree, root, sel: null, hits: [], rel: new Set(), fold: {}, unit: '项', variant: 'page', isOpen: () => false,
    sqOf: (n, mode) => groupSq(n as TmNode, mode, goalSt), tip: (n) => taskTip(n as TmNode),
    label: (n) => (n.kind === 'goal' ? { a: n.sat + '/' + n.leaves + ' 已满足', b: '' } : n.kids.length ? { a: n.sat + '/' + n.leaves, b: '' } : { a: '', b: '' }),
  }), [tree, root, goalSt]);
  const auto = useMemo(() => autoOpen(tree, base), [tree, base]);
  const q = st.q.trim();
  const att = !q && st.att ? st.att : null;
  const hits = q ? findUnder(root, (n) => n.name.includes(q)) : att ? findUnder(root, (n) => !n.kids.length && n.st === att) : [];
  const selN = sel ? byId.get(sel) : undefined;
  const rel = new Set(selN?.kind === 'task' ? [...(selN.source.deps ?? []).filter((d) => byId.has(d)), ...(tree.next.get(selN.id) ?? [])] : []);
  const forced = new Set<string>();
  for (let n = selN?.parent ? byId.get(selN.parent) : undefined; n !== undefined; n = n === root || n.parent === null ? undefined : byId.get(n.parent)) forced.add(n.id);
  const extra = new Set<string>();
  const isOpen = (n: TmNode) => n === root || forced.has(n.id) || (st.open[n.id] !== undefined ? st.open[n.id]! : auto.has(n.id) || extra.has(n.id));
  const o: Options = { ...base, sel, hits, rel, fold: st.ofold, isOpen };
  if (hits.length && hits.length <= 12) {
    const cands: string[] = [];
    for (const h of hits) {
      const up: string[] = [];
      for (let n = byId.get(h)?.parent ? byId.get(byId.get(h)!.parent!) : undefined; n && n !== root; n = n.parent ? byId.get(n.parent) : undefined) up.unshift(n.id);
      for (const id of up) if (!cands.includes(id)) cands.push(id);
    }
    for (const id of cands) {
      if (isOpen(byId.get(id)!)) continue;
      extra.add(id);
      if (flatOutline(o).height > VIEW_H * 2) { extra.delete(id); break; }
    }
  }
  const flat = flatOutline(o);
  const ends = new Map(flat.rows.map((r) => [r.id, ROW_END] as const));
  const pmap = posMap(flat, true, ends);
  let card = null;
  const hovered = st.hover ? byId.get(st.hover) : undefined;
  const hp = st.hover ? pmap.get(st.hover) : undefined;
  if (hovered && hp) {
    const c = taskCard(cardCtx, hovered);
    const row = flat.rows.find((r) => r.id === st.hover);
    const running = hovered.kind === 'task' ? hovered.source.running : null;
    const rows = [
      ...(c.path ? [{ k: '归属', v: c.path }] : []), ...(c.agent ? [{ k: '负责', v: c.agent }] : []), ...(c.sem ? [{ k: '语义', v: c.sem, cls: 'hc-sem' }] : []),
      ...(running ? [{ k: '正在跑', v: runningValue(running, true, true) }] : []),
      ...(hovered.kind === 'task' && hovered.source.gaps ? [{ k: '缺项', v: hovered.source.gaps }] : []),
    ];
    const pos = sideCardPos(hp, ROW_END + 24, measured, VIEW_H - 60);
    card = <TmCard style={{ left: `clamp(0px, ${pos.x}px, calc(100% - 272px))`, top: pos.top, bottom: pos.bottom }} sq={c.sq} name={hovered.name}
      word={c.word} tx={c.tx} why={c.why} rows={rows} dlCls={running ? 'hc-dl k3' : 'hc-dl'} hint={cardHint(st.hover!, row, sel)} />;
  }
  let relLine = null;
  if (selN?.kind === 'task' && st.relHover && rel.has(st.relHover)) {
    const isDep = (selN.source.deps ?? []).includes(st.relHover);
    const a = posOf(pmap, tree, isDep ? st.relHover : selN.id); const b = posOf(pmap, tree, isDep ? selN.id : st.relHover);
    if (a && b && a !== b && a.row && b.row) {
      const p = rowRelPath(a, b, ROW_END + 18);
      relLine = <svg className="deps" aria-hidden="true"><path className="dl" d={scalePath(p.d, scale)}></path><path className="dl" d={scalePath(p.head, scale)}></path></svg>;
    }
  }
  const pending = typeof data.pendingSourceRequests === 'number' && data.pendingSourceRequests > 0
    ? '之后加的工作：' + String(data.pendingSourceRequests) + ' 条请求等你确认' : '';
  return (
    <>
      <p className="tm-note">{note}</p>
      {pending ? <p className="tm-note"><button className="btn-text" type="button" onClick={on.pendingWork}>{pending}</button></p> : null}
      {st.legend ? <OutlineLegend /> : null}
      <div className={'tree g-outline outline' + (flat.focus ? ' focus' : '')}>
        {flat.rows.map((r) => {
          const empty = r.kind !== 'fold' && r.node.st === 'empty' && r.node.kids.length === 0;
          const pick = r.kind === 'fold' ? () => on.unfold(r.foldKey) : () => on.pick({ id: r.id, canOpen: r.canOpen, open: r.open });
          return (
            <div key={r.id} className={r.cls} ref={r.id === sel ? selRef : undefined}>
              {r.gut.map((g, i) => <span key={i} className={g}></span>)}
              <span className={r.elb}><i></i></span>
              <button className={r.kind === 'branch' ? 'nb' : r.nb} type="button" onClick={pick}
                onDoubleClick={r.kind === 'fold' ? undefined : () => on.pin(r.id, r.canOpen ? [r.id] : [])}
                onMouseEnter={r.kind === 'fold' ? undefined : (e) => on.hover(r.id, e)} onMouseLeave={on.unhover}
                onFocus={r.kind === 'fold' ? undefined : (e) => on.hover(r.id, e)} onBlur={on.unhover}
                aria-expanded={r.ex ?? undefined} title={r.title ?? undefined}>
                <span className={r.kind === 'branch' ? 'nc' : r.nc}><span className={empty ? 'sq s-empty' : r.sq}></span></span>
                <span className="tr-name">{r.name}</span>
                {r.kind !== 'branch' && r.why ? <span className="tr-why">{r.why}</span> : null}
                {r.canOpen ? <svg className="ico xs tr-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4"></path></svg> : null}
              </button>
              <span className="tr-sum">
                {r.kind !== 'branch' && r.strip.length ? <span className="strip">{r.strip.map((s, i) => <span key={i} className={s.replace(/ s-none$/, ' s-empty')}></span>)}</span> : null}
                <span>{r.b}</span>
                <span className="tr-a">{r.a}</span>
              </span>
            </div>
          );
        })}
        {relLine}
        {card}
      </div>
    </>
  );
}

function OutlineLegend() {
  const sq = (s: string, w: string) => <span><span className={'sq z10 s-' + s}></span>{w}</span>;
  return (
    <div className="legend" aria-label="图例">
      {sq('decide', '需要你决定')}{sq('failed', '失败')}{sq('blocked', '受阻')}{sq('running', '执行中')}{sq('verifying', '验证中')}{sq('waiting', '已暂停')}
      {sq('claimable', '可领取')}{sq('satisfied', '已满足')}{sq('notyet', '待执行')}{sq('future', '未来意图')}{sq('deferred', '已延后')}
      <span className="wide">还没开始的任务是空心的：待执行是虚线框，可领取是蓝框，未来意图是粗一点的灰框</span>
      <span className="wide"><span className="sq z10 s-satisfied"></span><span className="sq z10 s-done-2"></span><span className="sq z10 s-done-1"></span><span className="sq z10 s-pending"></span>一组的格子：子项都看得见时，按已满足的比例由深到浅，一项都没满足是半填的灰格；收起时显示其中最紧急的状态</span>
      <span className="wide">大纲按语义分组：目标、阶段、任务；依赖在 DAG 里。已取消、已替代的任务不画，在 DAG 下面计数。双击固定，最多 3 个</span>
    </div>
  );
}

/** The tree's width and the canvas's visible span (for a card's side), in the 13px design's px. */
export function outlineMeasure(event: SyntheticEvent<HTMLElement>): { treeW: number; visTop: number; visBottom: number } | null {
  try {
    const tr = event.currentTarget.closest('.tree'); const cv = event.currentTarget.closest('.tm-canvas');
    if (!tr || !cv) return null;
    const t = tr.getBoundingClientRect(); const c = cv.getBoundingClientRect(); const s = uiScale();
    return { treeW: t.width / s, visTop: (c.top - t.top) / s, visBottom: (c.bottom - t.top) / s };
  } catch { return null; }
}
