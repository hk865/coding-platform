import { type RefObject, type SyntheticEvent } from 'react';
import { px, scalePath, uiScale, useUiScale } from '../../components/AppShell/index.js';
import { pathOf, type DagGraph, type Layout } from '../../maps/dag.js';
import { timeText } from '../../maps/time.js';
import type { TaskMapData } from '../../view-model/task-map.js';
import { dagCard, sqAt, type NodeCard, type StatesAt, type TmTree } from './model.js';
import { TmCard } from './TmCard.js';

export type DagState = {
  sel: string | null; dHover: string | null; eHover: string | null; relHover: string | null; crit: boolean; dropOpen: boolean; legend: boolean;
  dispBusy: Readonly<Record<string, boolean>>; dispError: { id: string; text: string } | null;
};
export type DagProps = {
  tree: TmTree; data: TaskMapData; G: DagGraph; lay: Layout; S: StatesAt; card: Parameters<typeof dagCard>[0];
  crit: { nodes: Set<string>; edges: Set<string>; list: string[] };
  /** The Tasks 查找 / 需要关注 mark (they stay bright). */
  marked: ReadonlySet<string> | null;
  st: DagState; selRef(el: HTMLElement | null): void; scrollRef: RefObject<HTMLDivElement | null>;
  /** Where the hovered node's DAG is visible (measured when the pointer arrives); null: the 1440 × 1000 frame. */
  visible: { visTop: number; visBottom: number } | null;
  on: {
    pick(id: string): void; pin(id: string): void; hover(key: string, event: SyntheticEvent<HTMLElement>): void; unhover(): void;
    hoverEdge(key: string): void; unhoverEdge(): void; toggleCrit(): void; toggleDrop(): void; restore(id: string): void;
  };
};

const DAG_ROOM = 540;

/** The legend's lines under the DAG (TaskMap.dc.html:168-189; the 600-task line stays off, spec §11). */
function DagLegend() {
  const sq = (s: string, w: string) => <span><span className={'sq z10 s-' + s}></span>{w}</span>;
  return (
    <div className="legend dg-legend" aria-label="图例">
      {sq('decide', '需要你决定')}{sq('failed', '失败')}{sq('blocked', '受阻')}{sq('running', '执行中')}{sq('verifying', '验证中')}{sq('waiting', '已暂停')}
      {sq('claimable', '可领取')}{sq('satisfied', '已满足')}{sq('notyet', '待执行')}{sq('future', '未来意图')}{sq('deferred', '已延后')}
      <span className="wide">还没开始的任务是空心的：待执行是虚线框，可领取是蓝框，未来意图是粗一点的灰框</span>
      <span className="wide">上面是起点，最下面是目标验收。一条线 = 下面的任务需要上面任务的产出，不是要等上面整个任务结束，也不是领取的条件；悬停一条线看需要的是什么。已经由别的路径隐含的依赖线平时不画，选中或悬停它的一端时出现，详情里照样列出</span>
      <span className="wide">没有连线不等于可以放心并行：两个任务可能改同一个文件，详情的“重叠”一行列出它们</span>
      <span className="wide">竖条所在的时刻：方格外有圈的是那时在执行、在检查（或已交给检查、等检查开始）、已暂停或等你决定的任务，右栏列出的就是它们；淡的是那时还不在计划里的任务</span>
      <span className="wide">关键路径：到目标验收最长的一串没完成的依赖。未排定：没有依赖也没有验收条件的未来意图，不算起点。已取消、已替代的任务不画，只计数</span>
      <span className="wide">查找和“需要关注”标出的任务保持原色，其余变淡。双击一个节点固定它，最多 3 个</span>
    </div>
  );
}

/** The DAG (decision 26): tools, legend, nodes and lines, the 未排定 band and the dropped list (TaskMap.dc.html:160-274). */
export function DagView({ tree, data, G, lay, S, card: cardCtx, crit: cp, marked, st, selRef, scrollRef, visible, on }: DagProps) {
  /* the layout is the 13px design's px; nodes, edges and the canvas are drawn at the 字号 scale (TmCard scales its own) */
  const scale = useUiScale();
  const selN = st.sel ? tree.byId.get(st.sel) : undefined;
  const sel = selN ? st.sel : null;
  const selTask = selN?.kind === 'task';
  const bright = new Set<string>(); const onEdge = new Set<string>();
  if (selTask && sel) {
    bright.add(sel);
    for (const d of G.deps.get(sel) ?? []) { bright.add(d); onEdge.add(d + '>' + sel); }
    for (const n of G.next.get(sel) ?? []) { bright.add(n); onEdge.add(sel + '>' + n); }
  }
  if (st.crit) cp.nodes.forEach((id) => bright.add(id));
  if (marked) marked.forEach((id) => bright.add(id));
  const relKey = st.relHover && selTask && sel ? ((G.deps.get(sel) ?? []).includes(st.relHover) ? st.relHover + '>' + sel : sel + '>' + st.relHover) : null;
  const focus = selTask || st.crit || marked !== null;
  const w = lay.width + 4; const h = lay.height + 8;
  const nameOf = (id: string) => tree.byId.get(id)?.name ?? id;
  const vis = visible ?? { visTop: -100000, visBottom: DAG_ROOM };
  const beside = (box: { x: number; y: number; w: number; h: number }) => {
    let x = box.x + box.w + 8; if (x + 272 > w + 120) x = box.x - 280;
    const y = Math.max(0, Math.round(box.y - 4)); const yb = Math.round(box.y + box.h + 4);
    const up = y + 214 > vis.visBottom - 8 && yb - 214 >= vis.visTop;
    return { left: Math.max(0, Math.round(x)) + 'px', top: up ? 'auto' : y + 'px', bottom: up ? 'calc(100% - ' + yb + 'px)' : 'auto' };
  };
  const hovKey = st.dHover ?? '';
  let card: (NodeCard & { style: Record<string, string> }) | null = null;
  const nodes = G.dag.map((id) => {
    const p = lay.pos.get(id)!; const x = S.map.get(id) ?? { st: 'pending', word: '', why: '', act: false };
    const n = tree.byId.get(id)!;
    if (hovKey === 'n:' + id) card = { ...dagCard(cardCtx, id, S, sel), style: beside({ x: p.x, y: p.y, w: p.w, h: 20 }) };
    return { id, x: p.x, y: p.y, name: nameOf(id), sq: 'sq ' + sqAt(x.st),
      cls: 'dg-node' + (n.source.gate ? ' is-gate' : '') + (x.faint ? ' is-faint' : '') + (x.act ? ' is-act' : '') + (id === sel ? ' is-sel' : '')
        + (st.crit && cp.nodes.has(id) ? ' is-crit' : '') + (focus && !bright.has(id) ? ' dim' : ''),
      tip: nameOf(id) + '，' + x.word + (x.why ? '：' + x.why : '') };
  });
  const COLS = 6; const CW = 156;
  let bandCard: (NodeCard & { style: Record<string, string> }) | null = null;
  const band = G.band.map((id, i) => {
    const n = tree.byId.get(id)!; const x = S.map.get(id) ?? { st: 'pending', word: '', why: '', act: false };
    const bx = (i % COLS) * CW; const by = Math.floor(i / COLS) * 26;
    if (hovKey === 'band:' + id) {
      bandCard = { ...dagCard(cardCtx, id, S, sel), style: { left: Math.min(bx, COLS * CW - 272) + 'px', bottom: Math.ceil(G.band.length / COLS) * 26 + 34 + 'px' } };
    }
    return { id, x: bx, y: by, name: n.name, sq: 'sq ' + sqAt(x.st),
      cls: 'dg-node in-band' + (x.faint ? ' is-faint' : '') + (id === sel ? ' is-sel' : '') + (focus && !bright.has(id) ? ' dim' : ''),
      tip: n.name + '，' + x.word + (x.why ? '：' + x.why : '') };
  });
  const hovNode = /^(n|band):/.test(hovKey) ? hovKey.replace(/^(n|band):/, '') : null;
  const edges: Array<{ key: string; x: number; y: number; w: number; h: number; d: string; cls: string }> = [];
  for (const e of lay.edges) {
    const k = e.a + '>' + e.b;
    if (e.trans && !(sel === e.a || sel === e.b || hovNode === e.a || hovNode === e.b || st.eHover === k || relKey === k || (st.crit && cp.edges.has(k)))) continue;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of e.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    x0 -= 6; y0 -= 2; x1 += 6; y1 += 2;
    const isOn = onEdge.has(k); const isCrit = st.crit && cp.edges.has(k); const isHov = st.eHover === k || relKey === k;
    const faint = S.map.get(e.a)?.off || S.map.get(e.b)?.off;
    edges.push({ key: k, x: Math.round(x0), y: Math.round(y0), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0), d: pathOf(e.pts, Math.round(x0), Math.round(y0)),
      cls: 'dg-edge' + (isOn ? ' is-on' : '') + (isCrit ? ' is-crit' : '') + (isHov ? ' is-hov' : '') + (faint ? ' is-faint' : '') + (focus && !isOn && !isCrit && !isHov ? ' dim' : '') });
    if (st.eHover === k) {
      const up = S.map.get(e.a) ?? { st: 'pending', word: '' }; const pa = lay.pos.get(e.a); const pb = lay.pos.get(e.b);
      if (!pa || !pb) continue;
      const right = Math.max(x1, pa.x + pa.w, pb.x + pb.w) + 12;
      const my = (e.pts[0]![1] + e.pts[e.pts.length - 1]![1]) / 2;
      const cx = right + 272 > w + 60 ? Math.min(pa.x, pb.x, x0) - 284 : right;
      const sem = tree.byId.get(e.a)?.source.sem;
      card = { sq: 'sq z10 ' + sqAt(up.st), name: nameOf(e.b) + ' ← ' + nameOf(e.a), word: '需要它的产出', tx: 'tx-plain', why: sem ? '：' + sem : '',
        rows: [{ k: '上游', v: nameOf(e.a) + ' · ' + (up.word || '') + (S.live ? '' : '（' + timeText(S.t) + '）'), cls: '' }], dlCls: '',
        hint: '连线表示需要上面任务的产出，不表示要等它整个结束',
        style: { left: Math.max(0, Math.round(cx)) + 'px', top: Math.max(0, Math.round(my - 40)) + 'px', bottom: 'auto' } };
    }
  }
  const dropped = data.dag.dropped;
  const dropLabel = dropped.length === 0 ? '' : '另有' + ['已取消', '已替代'].map((word) => [word, dropped.filter((x) => x.word === word).length] as const)
    .filter((p) => p[1]).map((p) => p[0] + ' ' + p[1] + ' 个').join('、') + '任务，不画在图里' + (st.dropOpen ? ' · 收起' : ' · 展开');
  const canRestore = S.live && data.goal.st !== 'cancelled';
  const critNote = !st.crit ? '到目标验收最长的一串没完成的依赖' : !cp.list.length ? '到目标验收没有没完成的依赖'
    : '还有 ' + cp.list.length + ' 个没完成的任务连成一串：' + cp.list.map(nameOf).join(' → ');
  const node = (n: (typeof nodes)[number], key: string) => (
    <button key={n.id} className={n.cls} type="button" style={{ left: px(n.x, scale), top: px(n.y, scale) }} ref={n.id === sel ? selRef : undefined}
      onClick={() => on.pick(n.id)} onDoubleClick={() => on.pin(n.id)} onMouseEnter={(e) => on.hover(key + n.id, e)} onMouseLeave={on.unhover}
      onFocus={(e) => on.hover(key + n.id, e)} onBlur={on.unhover} aria-label={n.tip}>
      <span className={n.sq} aria-hidden="true"></span><span className="dg-name">{n.name}</span>
    </button>
  );
  const shown = card as (NodeCard & { style: Record<string, string> }) | null;
  const shownBand = bandCard as (NodeCard & { style: Record<string, string> }) | null;
  return (
    <>
      <div className="dg-tools">
        <button className={'seg-btn' + (st.crit ? ' is-on' : '')} type="button" aria-pressed={st.crit} onClick={on.toggleCrit}>关键路径</button>
        <span className="dg-hint ellipsis">{critNote}</span>
        <span className="sp"></span>
        <span className="dg-hint">连线：下面的任务需要上面任务的产出</span>
      </div>
      {st.legend ? <DagLegend /> : null}
      <div className="dg-scroll" ref={scrollRef}>
        <div className={'dg' + (focus ? ' focus' : '') + (S.live ? '' : ' is-replay')} style={{ width: px(w, scale), height: px(h, scale) }}>
          {edges.map((e) => (
            <svg key={e.key} className={e.cls} style={{ left: px(e.x, scale), top: px(e.y, scale), width: px(e.w, scale), height: px(e.h, scale) }} aria-hidden="true">
              <path className="ln" d={scalePath(e.d, scale)}></path>
              <path className="hit" d={scalePath(e.d, scale)} onMouseEnter={() => on.hoverEdge(e.key)} onMouseLeave={on.unhoverEdge}></path>
            </svg>
          ))}
          {nodes.map((n) => node(n, 'n:'))}
          {shown ? <TmCard {...shown} style={shown.style} /> : null}
        </div>
        {band.length > 0 ? (
          <div className="dg-band" aria-label="未排定">
            <p className="dg-band-h">未排定 {band.length} · 没有依赖、也没有验收条件的未来意图，不算起点；有了依赖或验收条件才进图</p>
            <div className={'dg dg-band-area' + (focus ? ' focus' : '')} style={{ height: px(Math.ceil(band.length / COLS) * 26, scale) }}>
              {band.map((n) => node(n, 'band:'))}
              {shownBand ? <TmCard {...shownBand} style={shownBand.style} /> : null}
            </div>
          </div>
        ) : null}
        {dropLabel ? (
          <div className="dg-drop">
            <button className="btn-text dg-drop-btn" type="button" onClick={on.toggleDrop} aria-expanded={st.dropOpen}>{dropLabel}</button>
            {st.dropOpen ? dropped.map((x) => {
              const key = 'drop:' + x.id; const error = st.dispError?.id === key ? st.dispError.text : '';
              return (
                <p className="dg-drop-row" key={x.id}>
                  <span className="sq z8 s-cancelled" aria-hidden="true"></span><span>{x.name}</span><span className="tx-cancelled">{x.word}</span>
                  <span className="dg-drop-why">{(x.at ?? '') + ' ' + x.why}</span>
                  {canRestore && x.canRestore ? <button className="btn-text" type="button" disabled={!!st.dispBusy[key]} onClick={() => on.restore(x.id)}>恢复</button> : null}
                  {error ? <span className="tx-failed">{error}</span> : null}
                </p>
              );
            }) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

/** The canvas's visible span (for a card's side), in the 13px design's px. */
export function dagMeasure(event: SyntheticEvent<HTMLElement>): { visTop: number; visBottom: number } | null {
  try {
    const dg = event.currentTarget.closest('.dg'); const sc = event.currentTarget.closest('.dg-scroll');
    if (!dg || !sc) return null;
    const a = dg.getBoundingClientRect(); const b = sc.getBoundingClientRect(); const s = uiScale();
    return { visTop: (b.top - a.top) / s, visBottom: (b.bottom - a.top) / s };
  } catch { return null; }
}
