/**
 * The right column (ArchOverview.dc.html:303-498): the in-place commit confirmation, the search hits, the legend,
 * the semantic detail or the semantic list, the node or edge detail, and the level intro when nothing is selected.
 * The node detail is this page's own markup (reference counts on its items, an edge arrow, disabled actions, the
 * deepen state lines, 在工作台里看), not the shared `NodeDetail` of the right-panel maps.
 */
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button/index.js';
import { ConfirmCard, type ConfirmFocus } from '../../components/ConfirmCard/index.js';
import { Icon } from '../../components/Icon/index.js';
import { MapSearchResults } from '../../components/MapSearch/index.js';
import type { DetailView } from './facts.js';
import type { SemDetail, SemPanel, SemRow } from './semantic.js';
import type { ArchView } from './view.js';

export type CommitBox = {
  line: string; draft: string; busy: boolean; error: string; onDraft(value: string): void; keep(): void; go(): void; focus: ConfirmFocus;
};
export type SideProps = {
  view: ArchView | null; commit: CommitBox | null; legend: boolean; mainHref: string; semReload(): void;
};

const STATES: ReadonlyArray<[string, string]> = [
  ['s-decide', '需要你决定'], ['s-failed', '失败'], ['s-blocked', '受阻'], ['s-running', '执行中'], ['s-verifying', '验证中'], ['s-waiting', '已暂停'],
  ['s-claimable', '可领取'], ['s-satisfied', '已满足'], ['s-notyet', '待执行'], ['s-future', '未来意图'], ['s-deferred', '已延后'], ['s-none', '本目标未改动'],
];
const lg = (cls: string) => (
  <svg className={'ov-lg' + cls} viewBox="0 0 40 10" aria-hidden="true"><path className="ln" d="M2 5h34"></path><path d="m32 2 4 3-4 3"></path></svg>
);

/** The architecture legend (AO:332-363): squares, the three line kinds, what is drawn on hover, the semantic rows. */
function Legend({ sem }: { sem: boolean }) {
  return (
    <div className="legend" aria-label="图例">
      {STATES.map(([cls, word]) => <span key={cls}><span className={'sq z10 ' + cls}></span>{word}</span>)}
      <span className="wide">文件的格子是改它的任务的状态，任务还没开始时是空心的；节点的格子和分支上的小格子：收起的一组显示其中最紧急的状态（待执行时是实心灰格）；点分支上的小格子进入下一层</span>
      <span className="wide">{lg('')}引用：箭头指向被引用的一方，调用和数据沿箭头走；数字是引用处数，标在箭头旁</span>
      <span className="wide">{lg(' back')}观测到的循环：按文件夹分组，或引用逆着分层方向时才出现；只在“按文件夹观测”里和选中节点时画出</span>
      <span className="wide">{lg(' decl')}声明允许，当前代码没有引用</span>
      <span className="wide">共享层（Contracts、Kernel；WorkGraph 里是持久层 persistence 和共享层 model、state）几乎人人引用，Composition 装配所有模块：这些线不常驻，悬停或选中一个节点时画出</span>
      <span className="wide">引用超过 20 条的一层只画依赖主干：A 经 B 已能走到 C 时，A → C 不重复画；悬停节点时画出它的全部引用</span>
      {sem ? (
        <>
          <span className="wide"><span className="sem-dot ok"></span><span className="sem-line ok"></span>联系：作数（点划线、亮）</span>
          <span className="wide"><span className="sem-dot none"></span><span className="sem-line inelig"></span>联系：暂不作数（同一条点划线、暗一档；点时看核对结果）</span>
          <span className="wide"><span className="sem-line gap"></span>缺口：流程里相邻两步接不上，或中间一步不在了（圆点线，没有箭头）</span>
          <span className="wide"><span className="sem-dot ok"></span>对得上　<span className="sem-dot broken"></span>断了　<span className="sem-dot grey"></span>查不了　<span className="sem-dot none"></span>存疑 / 这次没核 / 没登记</span>
          <span className="wide">点是核对结果，线是作不作数</span>
          <span className="wide">开着联系层画线时，引用线变淡、引用数不显示</span>
          <span className="wide">核对只说明写下的代码位置还在，不证明运行时真这样走</span>
        </>
      ) : null}
      <span className="wide">来源：架构目录的模块与包含关系（声明）；连线是观测到的文件引用</span>
    </div>
  );
}

const Close = ({ onClick }: { onClick(): void }) => <Button kind="icon" size="sm" icon="close" onClick={onClick} aria-label="关闭详情" title="关闭详情" />;
const acts = (list: ReadonlyArray<{ label: string; off: boolean; go(): void }>, aria: boolean) => list.map((a) => (
  <button key={a.label} className={'btn-text' + (a.off ? ' is-off' : '')} type="button" aria-disabled={aria ? a.off : undefined} disabled={a.off}
    onClick={a.go}>{a.label}</button>
));

function SemDetailView({ d, reload }: { d: SemDetail; reload(): void }) {
  return (
    <section className="detail is-page" aria-label="联系详情">
      <div className="d-head"><span className={d.sq} aria-hidden="true"></span><span className="d-title ellipsis">{d.name}</span><Close onClick={d.close} /></div>
      <p className="d-state"><span className="">{d.word}</span></p>
      {d.checking ? <p className="d-state">正在核对：要读代码、分析引用，第一次可能要几十秒；结果回来自动更新</p> : null}
      {d.removed ? <p className="d-state">这一条在注记文件里已经不是联系了，重新读这一层。<button className="btn-text" type="button" onClick={reload}>重新读这一层</button></p> : null}
      <dl className="d-dl">
        <dt>结论</dt><dd>{d.sem}</dd>
        {d.rows.map((r, i) => <Fragment key={i}><dt>{r.k}</dt><dd>{r.v}</dd></Fragment>)}
        {d.ev !== null ? (
          <><dt>证据</dt><dd><div className="d-rel"><span className="d-items">
            {d.ev.map((ev, i) => <span key={i} className={'d-file' + (ev.cls ? ' ' + ev.cls : '')} title={ev.title}>{ev.text}</span>)}
          </span></div></dd></>
        ) : null}
        {d.items !== null ? (
          <><dt>这一对的联系</dt><dd><span className="d-items">
            {d.items.map((it, i) => <button key={i} className="d-item" type="button" onClick={it.go}><span className={it.sq}></span>{it.name}<span className="t3 num">{it.note}</span></button>)}
          </span></dd></>
        ) : null}
      </dl>
      {d.error ? (
        <>
          <p className="d-state"><span className="tx-failed">没核成：{d.error}</span></p>
          <p className="d-state"><button className="btn-text" type="button" onClick={reload}>重新读这一层</button></p>
        </>
      ) : null}
      <div className="d-acts">
        {acts(d.acts, true)}
        {d.mainHref ? <Link className="btn-text" to={d.mainHref}>在工作台右栏看这条流程</Link> : null}
      </div>
      <p className="d-state">只读，不改任何东西；核对只说明写下的代码位置还在，不证明运行时真这样走。</p>
    </section>
  );
}

const semRows = (rows: SemRow[]) => rows.map((r, i) => (
  <button key={i} className="qrow" type="button" onClick={r.go}><span className={r.sq}></span><span className="qname">{r.name}</span><span className="qpath">{r.note}</span></button>
));
const titled = (title: string, body: ReactNode[]) => (body.length > 0 ? <><p className="qname">{title}</p>{body}</> : null);

function SemPanelView({ p, reload }: { p: SemPanel; reload(): void }) {
  return (
    <div className="qlist ov-sem-panel" aria-label="语义联系">
      <p className="qname">语义联系 · {p.title}</p>
      {p.loading ? <><p className="d-line">正在读联系和流程…</p><p className="d-line">读完就画上；分组和引用照常。</p></> : null}
      {p.empty ? (
        <><p className="ov-intro-t">这个项目还没有写下的联系和流程</p>
          <p className="d-line">Agent 遇到代码里看不出来的联系（按名字调用、注入、回调、消息、共用的数据、起进程）会写下来，写了就出现在这里。新项目刚开始时这里是空的。</p></>
      ) : null}
      {p.error ? (
        <><p><span className="tx-failed">没读出来：{p.errorText}</span></p><p className="d-line">分组和引用照常。</p>
          <button className="btn-text" type="button" onClick={reload}>再读一次</button></>
      ) : null}
      {p.blockError ? <p><span className="tx-failed">没读出来：{p.blockError}</span> <button className="btn-text" type="button" onClick={reload}>再读一次</button></p> : null}
      {p.cap ? <><p>{p.capText}</p><p className="d-line">这是页面防止一直读下去的上限，正常项目到不了；分组和引用照常。原始情况记在控制台。</p></> : null}
      {titled('流程', p.flows.map((f, i) => (
        <button key={i} className="qrow" type="button" onClick={f.go}><span className="qname">{f.name}</span><span className="qpath">{f.note}</span></button>
      )))}
      {titled('这一层的联系', semRows(p.rows))}
      {titled(p.crossTitle, semRows(p.cross))}
      {titled('归不到图上的模块', semRows(p.orphans))}
    </div>
  );
}

function NodeDetailView({ d, mainHref }: { d: DetailView; mainHref: string }) {
  return (
    <section className="detail is-page" aria-label="节点详情">
      <div className="d-head">
        {d.sq ? <span className={d.sq} aria-hidden="true"></span> : null}
        {d.isEdge ? <Icon name="arrowRight" size="sm" className="t3" /> : null}
        <span className="d-title ellipsis">{d.name}</span>
        <Close onClick={d.close} />
      </div>
      <p className="d-state"><span className={d.tx}>{d.word}</span>{d.why}</p>
      <dl className="d-dl">
        <dt>路径/归属</dt>
        <dd><span className="d-crumbs">{d.crumbs.map((c, i) => (
          <Fragment key={i}>{i > 0 ? <span className="sep">/</span> : null}<button className={'c' + (c.current ? ' is-on' : '')} type="button" onClick={c.go}>{c.name}</button></Fragment>
        ))}</span></dd>
        <dt>负责的 Agent</dt><dd>{d.agent}</dd>
        <dt>语义</dt><dd>{d.sem}</dd>
        <dt>关系</dt>
        <dd><div className="d-rel">{d.rel.map((gr, g) => (
          <Fragment key={g}>
            <span className="k">{gr.k}</span>
            <span className="d-items">
              {gr.items.map((it, i) => (
                <button key={i} className="d-item" type="button" onClick={it.go}>
                  {it.sq ? <span className={it.sq} aria-hidden="true"></span> : null}{it.name}{it.num ? <span className="t3 num">{it.num}</span> : null}
                </button>
              ))}
              {gr.spans.map((sp, i) => <span key={'s' + i} className="d-item"><span className={sp.sq} aria-hidden="true"></span>{sp.name}</span>)}
              {gr.files.map((f, i) => <span key={'f' + i} className="d-file" title={f.full}>{f.parts.map((p, k) => <span key={k}>{p}</span>)}</span>)}
              {gr.text ? <span className="d-line">{gr.text}</span> : null}
            </span>
          </Fragment>
        ))}</div></dd>
      </dl>
      <div className="d-acts">{acts(d.acts, false)}<Link className="btn-text" to={mainHref}>在工作台里看</Link></div>
      {d.deepenState ? <p className="d-state">{d.deepenState}</p> : null}
      {d.deepenFailed ? <p className="d-state"><span className="tx-failed">{d.deepenFailed}</span></p> : null}
    </section>
  );
}

export function ArchSide({ view: v, commit, legend, mainHref, semReload }: SideProps) {
  const semDet = v?.sem.detail ?? null; const det = v?.det ?? null;
  const intro = v?.intro ?? { name: '', count: '', lines: [] };
  return (
    <aside className="ov-side" aria-label="查找、图例与详情">
      {commit ? (
        <ConfirmCard label="提交架构图和注记" title="提交架构图和注记" lines={[commit.line]} keep={{ label: '不提交', disabled: commit.busy }}
          go={{ label: '提交', disabled: commit.busy }} onKeep={commit.keep} onGo={commit.go} focus={commit.focus}>
          <div className="dc-field">
            <label htmlFor="ov-commit-msg">提交说明</label>
            <textarea id="ov-commit-msg" className="dc-input" rows={2} value={commit.draft} onChange={(e) => commit.onDraft(e.target.value)}></textarea>
          </div>
          {commit.error ? <p className="dc-line"><span className="tx-failed">{commit.error}</span></p> : null}
        </ConfirmCard>
      ) : null}
      <MapSearchResults rows={(v?.qlist ?? []).map((h, i) => ({ key: String(i), sq: h.sq, name: h.name, path: h.path, onGo: h.go }))} more={v?.qMore ?? ''} />
      {legend ? <Legend sem={v?.legendSem ?? false} /> : null}
      {semDet ? <SemDetailView d={semDet} reload={semReload} /> : null}
      {v?.sem.panel ? <SemPanelView p={v.sem.panel} reload={semReload} /> : null}
      {det ? <NodeDetailView d={det} mainHref={mainHref} /> : null}
      {!det && !semDet ? (
        <div className="ov-intro">
          <p className="ov-intro-t">{intro.name}</p>
          <p className="ov-intro-n">{intro.count}</p>
          {intro.lines.map((line, i) => <p key={i}>{line}</p>)}
        </div>
      ) : null}
    </aside>
  );
}
