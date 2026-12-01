/**
 * 任务图 (`/workbench/tasks?goal=&view=&task=`; TaskMap spec, decisions 25, 26): the DAG with the track dock, the
 * outline, or the full track with the activity calendar; on the right the Tasks in progress at the cursor and the
 * selected node's detail. Port of TaskMap.dc.html: the same DOM, classes and words; the state is this page's (the
 * view and the selected Task in the address, ruling 4), the reads are `queries.ts`, the writes `actions.ts`.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useRereadError, useStreamStatus } from '../../api/hooks.js';
import { uiScale, useRootFontSize, useTheme } from '../../components/AppShell/index.js';
import { useConfirmFocus } from '../../components/ConfirmCard/index.js';
import { PageBar } from '../../components/PageBar/index.js';
import { ThemeToggle } from '../../components/ThemeToggle/index.js';
import { connectionNoteText } from '../../components/status/ConnectionNote.js';
import { hrefOf, lineQueryOf } from '../../hrefs.js';
import { calendarActs } from '../../maps/calendar.js';
import { dagGraph, dagLayout } from '../../maps/dag.js';
import { findUnder, crumbsOf } from '../../maps/tree.js';
import { dateOf, dayOf, dayStart, minuteOf, timeText } from '../../maps/time.js';
import {
  isLongWindow, replayBarText, trackModel, trackUnits, trackWindow, workLines, type TrackBy, type TrackTime, type TrackWin,
} from '../../maps/track.js';
import { pageTextOf } from '../../api/error-text.js';
import type { TaskMapData } from '../../view-model/task-map.js';
import { useTaskMapActions } from './actions.js';
import { DagView, dagMeasure } from './DagView.js';
import { detailView, type DetailAct, type DetailState } from './detail.js';
import { FindBar, type AttnItem } from './FindBar.js';
import { critPath, goalLabel, groupSq, nowList, sqAt, statesAt, taskIdOf, taskModel, wordOf } from './model.js';
import { NowList } from './NowList.js';
import { OutlineView, outlineMeasure } from './OutlineView.js';
import { FIRST_DEMAND, useTaskMapReads, type TaskMapDemand } from './queries.js';
import { TaskDetail } from './TaskDetail.js';
import { Track } from './Track.js';
import type { Frozen } from './track-view.js';
import './taskmap.css';

type View = 'dag' | 'outline' | 'lanes';
type Busy = Readonly<Record<string, boolean>>;
type TmState = DetailState & {
  view: View; sel: string | null; pins: string[]; q: string; att: string | null; legend: boolean; crit: boolean; dropOpen: boolean;
  dHover: string | null; eHover: string | null; relHover: string | null; hover: string | null;
  open: Readonly<Record<string, boolean>>; ofold: Readonly<Record<string, boolean>>; nowOpen: boolean; moreOpen: boolean;
  t: number | null; wlBy: TrackBy; wlWin: TrackWin; wlCell: string | null; wlDay: string | null; wlClosed: Readonly<Record<string, boolean>>;
  wlArch: boolean; wlAttn: boolean; wlSort: number; wlSel: string | null; wHover: string | null;
  backfillBusy: boolean; backfillError: string | null; pinError: string | null; openerKey: string | null;
  demand: TaskMapDemand;
};
type Patch = Partial<TmState> | ((s: TmState) => Partial<TmState>);

const VIEWS: readonly View[] = ['dag', 'outline', 'lanes'];
const withBusy = (m: Busy, id: string, on: boolean): Busy => { const n = { ...m }; if (on) n[id] = true; else delete n[id]; return n; };
const messageOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function initState(params: URLSearchParams): TmState {
  const v = params.get('view');
  const view: View = VIEWS.includes(v as View) ? v as View : 'dag';
  const task = params.get('task');
  return {
    view, sel: task ? 'task:' + task : null, pins: [], q: '', att: null, legend: false, crit: false, dropOpen: false,
    dHover: null, eHover: null, relHover: null, hover: null, open: {}, ofold: {}, nowOpen: false, moreOpen: false,
    t: null, wlBy: 'role', wlWin: 'today', wlCell: null, wlDay: null, wlClosed: {}, wlArch: false, wlAttn: false, wlSort: 0, wlSel: null, wHover: null,
    stopConfirm: null, stopBusy: {}, stopError: null, holdBusy: {}, holdError: null, gateBusy: {},
    dispConfirm: null, dispNote: '', dispBusy: {}, dispError: null, backfillBusy: false, backfillError: null, pinError: null, openerKey: null,
    demand: { ...FIRST_DEMAND, detailTaskId: task, executions: view === 'lanes' },
  };
}

export function TaskMapPage() {
  const [params, setParams] = useSearchParams();
  const goalId = params.get('goal');
  const [s, setS] = useState<TmState>(() => initState(params));
  const set = useCallback((p: Patch) => setS((prev) => ({ ...prev, ...(typeof p === 'function' ? p(prev) : p) })), []);
  const readMore = useCallback((d: Partial<TaskMapDemand>) => set((prev) => ({ demand: { ...prev.demand, ...d } })), [set]);
  const reads = useTaskMapReads(goalId, s.demand);
  const actions = useTaskMapActions(reads.data, reads.goalRef);
  const navigate = useNavigate();
  const { theme } = useTheme();
  useRootFontSize();
  const staleText = connectionNoteText(useStreamStatus(), useRereadError());
  const stopFocus = useConfirmFocus();
  const dispFocus = useConfirmFocus();
  const frozen = useRef<Frozen>(null);
  const replayAsked = useRef(false);
  const dagVisible = useRef<{ visTop: number; visBottom: number } | null>(null);
  const outlineSeen = useRef<ReturnType<typeof outlineMeasure>>(null);
  const laneScroll = useRef(0);
  const canvasRef = useRef<HTMLElement | null>(null);
  const dagScrollRef = useRef<HTMLDivElement | null>(null);
  const selEl = useRef<HTMLElement | null>(null);
  const shown = useRef<string | null>(null);

  /* ruling 4: the view and the selected Task go into the address (replace) */
  useEffect(() => {
    const task = s.sel?.startsWith('task:') ? taskIdOf(s.sel) : null;
    if (params.get('view') === (s.view === 'dag' ? null : s.view) && params.get('task') === task) return;
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (s.view === 'dag') next.delete('view'); else next.set('view', s.view);
      if (task === null) next.delete('task'); else next.set('task', task);
      return next;
    }, { replace: true });
  }, [s.view, s.sel, params, setParams]);
  /* another node withdraws the confirm cards (its own failure lines stay) and folds 更多 */
  const lastSel = useRef(s.sel);
  useEffect(() => {
    if (lastSel.current === s.sel) return;
    lastSel.current = s.sel;
    set({ stopConfirm: null, dispConfirm: null, moreOpen: false });
  }, [s.sel, set]);
  /* the selected node scrolls into view once per view and selection */
  useLayoutEffect(() => {
    const key = s.sel ? s.view + '|' + s.sel : null;
    if (key === null) { shown.current = null; return; }
    if (key === shown.current) return;
    shown.current = key;
    const box = s.view === 'outline' ? canvasRef.current : dagScrollRef.current; const el = selEl.current;
    if (!box || !el) return;
    const c = box.getBoundingClientRect(); const a = el.getBoundingClientRect();
    if (a.bottom > c.bottom - 16) box.scrollTop += a.bottom - c.bottom + 48; else if (a.top < c.top + 8) box.scrollTop -= c.top - a.top + 24;
    if (a.right > c.right - 16) box.scrollLeft += a.right - c.right + 48; else if (a.left < c.left + 8) box.scrollLeft -= c.left - a.left + 24;
  });

  const data = reads.status === 'ready' ? reads.data! : null;
  const rootCls = 'kit tm' + (theme === 'light' ? ' t-light' : '');
  const goal = reads.data?.goal ?? null;
  /* back to the conversation with the line it had open (lead ruling 12-01) */
  const backHref = hrefOf('main', { goal: goal?.id || goalId, ...lineQueryOf(params) });
  const showView = (view: View) => {
    if (view === 'dag') { set({ view, hover: null, wHover: null }); readMore({ lineKey: null, archive: s.wlArch || replayAsked.current }); }
    else if (view === 'outline') { frozen.current = null; set({ view, dHover: null, eHover: null, wHover: null }); readMore({ lineKey: null, archive: false }); }
    else { set({ view, dHover: null, eHover: null, hover: null }); readMore({ track: true, win: s.wlWin, executions: true, archive: s.wlArch || replayAsked.current }); }
  };
  const bar = (why: string, hasGoal: boolean, ready: boolean) => (
    <PageBar variant="tm" back={backHref} title="任务图" sub={goal ? goalLabel(goal) : ''}>
      <span className="sp"></span>
      <span className="tm-goal">{hasGoal && goal ? <span className={'sq z10 ' + sqAt(goal.st)} aria-hidden="true"></span> : null}{goal?.word ?? ''}<span className="why">{why}</span></span>
      <div className="seg" role="group" aria-label="视图">
        {([['dag', 'DAG'], ['outline', '大纲'], ['lanes', '轨道']] as const).map(([v, label]) => (
          <button key={v} className={'seg-btn' + (ready && s.view === v ? ' is-on' : '')} type="button" aria-pressed={ready && s.view === v}
            onClick={() => showView(v)}>{label}</button>
        ))}
      </div>
      <button className={'seg-btn' + (s.legend ? ' is-on' : '')} type="button" onClick={() => set((p) => ({ legend: !p.legend }))} aria-pressed={s.legend}>图例</button>
      <ThemeToggle />
    </PageBar>
  );

  if (data === null) {
    const working = reads.data?.time?.workingCount;
    const why = staleText ?? (reads.data?.allBlocked || (working?.known ? working.text : ''));
    const text = reads.status === 'loading' ? '正在读取真实任务…' : reads.status === 'empty' ? reads.emptyText : pageTextOf(reads.error);
    return (
      <div className={rootCls} data-page="tasks">
        {bar(why, !!goal, false)}
        <div className="tm-body">
          <section className="tm-canvas" aria-label="任务图">
            <div className="tm-empty">
              <p>{text}</p>
              {reads.status === 'error' ? <button className="btn-text" type="button" onClick={reads.retry}>重试</button> : null}
            </div>
          </section>
          <aside className="tm-side" aria-label="竖条所在时刻与详情">
            <section className="dg-now is-folded" aria-label="竖条所在时刻在进行的任务">
              <div className="dg-now-head"><span className="dg-now-t">现在</span><span></span><span className="sp"></span></div>
            </section>
          </aside>
        </div>
      </div>
    );
  }
  return <ReadyPage {...{ data, s, set, readMore, actions, navigate, staleText, stopFocus, dispFocus, frozen, replayAsked, dagVisible, outlineSeen,
    laneScroll, canvasRef, dagScrollRef, selEl, rootCls, bar, backHref }} />;
}

type ReadyProps = {
  data: TaskMapData; s: TmState; set(p: Patch): void; readMore(d: Partial<TaskMapDemand>): void;
  actions: ReturnType<typeof useTaskMapActions>; navigate: ReturnType<typeof useNavigate>; staleText: string | null;
  stopFocus: ReturnType<typeof useConfirmFocus>; dispFocus: ReturnType<typeof useConfirmFocus>;
  frozen: { current: Frozen }; replayAsked: { current: boolean }; dagVisible: { current: { visTop: number; visBottom: number } | null };
  outlineSeen: { current: ReturnType<typeof outlineMeasure> }; laneScroll: { current: number };
  canvasRef: { current: HTMLElement | null }; dagScrollRef: { current: HTMLDivElement | null }; selEl: { current: HTMLElement | null };
  rootCls: string; bar(why: string, hasGoal: boolean, ready: boolean): ReactNode; backHref: string;
};

function ReadyPage(p: ReadyProps) {
  const { data, s, set, readMore, actions, navigate } = p;
  const tree = useMemo(() => taskModel(data), [data]);
  const time = (data.time ?? null) as TrackTime | null;
  const M = useMemo(() => trackModel(time), [time]);
  const G = useMemo(() => dagGraph(data.dag, (id) => tree.byId.has(id)), [data.dag, tree]);
  const pull = useMemo(() => { const gate = data.tasks.find((t) => t.gate && (t.scopeKind === 'goal' || !t.stageId)); return gate ? 'task:' + gate.id : null; }, [data.tasks]);
  const lay = useMemo(() => dagLayout(G, (id) => tree.byId.get(id)?.name ?? '', pull), [G, tree, pull]);
  const N = useMemo(() => statesAt(tree, data, M, null), [tree, data, M]);
  const S = useMemo(() => (s.t === null ? N : statesAt(tree, data, M, s.t)), [tree, data, M, s.t, N]);
  const WL = useMemo(() => workLines(time, M, tree.std), [time, M, tree]);
  const by = s.wlBy;
  const U = useMemo(() => trackUnits(by, WL, M, tree.std, tree.stages, data.moduleNames ?? {}), [by, WL, M, tree, data.moduleNames]);
  const acts = useMemo(() => calendarActs(time, M.now), [time, M]);
  const win = s.wlWin;
  const long = isLongWindow(time, M, win);
  const day = long && s.wlDay ? s.wlDay : null;
  const cell = !long || day ? s.wlCell : null;
  const Wn = trackWindow(time, M, win, cell, day);
  const Cal = cell ? trackWindow(time, M, win, null, null) : Wn;
  const tCur = s.t ?? M.now;
  const byId = tree.byId;
  const view = s.view;
  const goalSt = data.goal.st;
  const knownWord = (id: string) => byId.has(id);
  const pins = s.pins.filter(knownWord);
  const shownTask = (left: readonly string[]) => { const id = left.filter(knownWord).slice(-1)[0]; return id && byId.get(id)!.kind === 'task' ? taskIdOf(id) : null; };
  const openAbove = (op: Record<string, boolean>, id: string) => {
    for (let n = byId.get(id)?.parent ? byId.get(byId.get(id)!.parent!) : undefined; n && n.id !== tree.root.id; n = n.parent ? byId.get(n.parent) : undefined) op[n.id] = true;
    return op;
  };
  const demand = (id: string) => readMore({ detailTaskId: byId.get(id)?.kind === 'task' ? taskIdOf(id) : null });
  const go = {
    sel: (id: string) => { set((prev) => ({ sel: id, dHover: null, eHover: null, relHover: null, hover: null, ...(byId.has(id) ? { open: openAbove({ ...prev.open }, id) } : {}) })); demand(id); },
    unsel: (patch: Partial<TmState>) => { set(patch); readMore({ detailTaskId: shownTask(s.pins) }); },
    line: (lid: string, archived: boolean, role: string) => {
      const row = time?.rows.find((r) => r.id === lid);
      const arch = archived || !!row?.archived;
      const last = row?.lastActivityAt ? minuteOf(row.lastActivityAt) : NaN;
      const old = Number.isFinite(last) ? last < dayStart(dayOf(M.now)) : !row && arch;
      const w: TrackWin = old ? 'all' : s.wlWin;
      const d = old && Number.isFinite(last) ? dateOf(dayOf(last - 0.01)) : null;
      set((prev) => ({ view: 'lanes', wlBy: 'role', wlSel: lid, wHover: null, wlClosed: { ...prev.wlClosed, [(row ? row.role : role) || 'unknown']: false },
        wlArch: prev.wlArch || arch, wlWin: w, wlCell: null, wlDay: d }));
      readMore({ track: true, win: w, executions: true, lineKey: row ? { projectId: row.projectId, sessionId: row.sessionId } : null,
        ...(arch ? { archive: true } : {}), ...(d ? { hourDay: d } : {}) });
    },
    outline: (id: string) => { set((prev) => ({ view: 'outline', sel: id, hover: null, open: openAbove({ ...prev.open }, id) })); demand(id); },
    dag: (id: string) => { go.sel(id); set({ view: 'dag', hover: null, wHover: null }); },
  };
  const pinIt = (id: string, openIds: string[] = []) => {
    set((prev) => {
      const op = { ...prev.open }; openIds.forEach((x) => { op[x] = true; });
      return { pins: [...prev.pins.filter((x) => x !== id), id].slice(-3), sel: id, hover: null, dHover: null, eHover: null, ...(openIds.length ? { open: op } : {}) };
    });
    demand(id);
  };
  const selRef = (el: HTMLElement | null) => { p.selEl.current = el; };

  /* 查找 and 需要关注 on the DAG and the 大纲 */
  const q = s.q.trim();
  const att = !q && s.att ? s.att : null;
  const hits = q ? findUnder(tree.root, (n) => n.name.includes(q))
    : att === 'anchor' ? tree.tasks.filter((t) => (t.source.anchors ?? 0) > 0).map((t) => t.id) : att ? tree.tasks.filter((t) => t.st === att).map((t) => t.id) : [];
  const marked = view === 'dag' && hits.length ? new Set(hits.flatMap((id) => { const out: string[] = []; const w = (x = byId.get(id)) => { if (!x) return; if (x.kind === 'task') out.push(x.id); x.kids.forEach((k) => w(k)); }; w(); return out; })) : null;
  const whereNote = (hs: string[]) => {
    const real = hs.filter((h) => byId.has(h)); if (!real.length) return '';
    const parents = new Set(real.map((h) => byId.get(h)!.parent));
    if (parents.size === 1 && real.length === hs.length) {
      const par = byId.get([...parents][0] ?? '');
      return par && par.parent ? '，在 ' + crumbsOf(tree, par.id).filter((c) => c.parent).map((c) => c.name).join(' / ') : '';
    }
    const tops = new Set(real.map((h) => crumbsOf(tree, h)[1]).filter((c) => c && c.kind === 'stage').map((c) => c!.id));
    return '，在 ' + tops.size + ' 个阶段';
  };
  const qNote = q ? (hits.length ? hits.length + ' 个' + whereNote(hits) : '没有匹配')
    : att ? '标出：' + (att === 'anchor' ? '异常锚点' : wordOf(att)) + ' ' + hits.length + (S.live ? '' : '（现在）') : '';
  const listOn = (!!q || !!att) && view !== 'lanes';
  const qlist = listOn ? hits.slice(0, 6).map((id) => {
    const n = byId.get(id)!;
    return { id, name: n.name, sq: 'sq z8 ' + (n.kids.length ? groupSq(n, 'collapsed', goalSt) : sqAt(n.st)),
      path: n.parent ? crumbsOf(tree, n.parent).filter((c) => c.parent).map((c) => c.name).join(' / ') : '' };
  }) : [];
  const qmore = listOn && hits.length > 6 ? '其余 ' + (hits.length - 6) + ' 个在图里保持高亮' : '';
  const clearAll = () => set({ q: '', att: null, hover: null, dHover: null });
  const nowWord = S.live ? '' : '现在';
  const attItems: AttnItem[] = [];
  for (const k of ['decide', 'failed', 'blocked']) {
    const ts = tree.tasks.filter((t) => t.st === k);
    if (!ts.length) continue;
    if (ts.length === 1) {
      const t = ts[0]!; const on = s.sel === t.id;
      attItems.push({ key: t.id, name: t.name, word: wordOf(k), sq: 'sq z8 ' + sqAt(k), on, title: wordOf(k) + (S.live ? '' : '（现在）') + '：' + t.why,
        go: () => (s.sel === t.id ? go.unsel({ sel: null, relHover: null }) : go.sel(t.id)) });
      continue;
    }
    const on = att === k;
    attItems.push({ key: k, name: wordOf(k), word: String(ts.length), sq: 'sq z8 ' + sqAt(k), on,
      title: on ? '不再标出' : '在图里标出' + nowWord + '这 ' + ts.length + ' 个任务，并在下面列出',
      go: () => set((prev) => ({ att: prev.att === k && !prev.q.trim() ? null : k, q: '', hover: null, dHover: null })) });
  }
  const cards = data.decisionCards ?? null;
  if (cards && cards.n > 0) {
    attItems.push({ key: 'cards', name: '需要你决定', word: (cards.atLeast ? '至少 ' : '') + cards.n + ' 张卡', sq: 'sq z8 ' + sqAt('decide'), on: false,
      title: '“需要你决定”页：全部目标的待处理和已处理', go: () => { void navigate(hrefOf('decide')); } });
  }
  const ac = data.anchorCount ?? null;
  if (ac && ac.n > 0) {
    attItems.push({ key: 'anchor', name: '异常锚点', word: (ac.atLeast ? '至少 ' : '') + ac.n + ' 条', sq: 'sq z8 ' + sqAt('blocked'), on: att === 'anchor',
      title: att === 'anchor' ? '不再标出' : '在图里标出' + nowWord + '有异常锚点的任务',
      go: () => set((prev) => ({ att: prev.att === 'anchor' && !prev.q.trim() ? null : 'anchor', q: '', hover: null, dHover: null })) });
  }

  /* the right column: the list of the moment, then the selected (or last pinned) node's detail */
  const selOk = s.sel && knownWord(s.sel) ? s.sel : null;
  const detId = selOk ?? pins[pins.length - 1] ?? null;
  const cardCtx = { tree, data, M, N };
  const det = detId ? detailView({ tree, data, M, G, N }, detId, S, s) : null;
  const now = nowList(tree, M, S, s.sel, !!det, s.nowOpen);
  useEffect(() => {
    if (s.stopConfirm !== null && !det?.stopConfirm) set({ stopConfirm: null });
    if (s.dispConfirm !== null && !det?.confirm) set({ dispConfirm: null });
  });
  const pinned = !!det && pins.includes(det.id);
  const pinRows = det ? pins.filter((x) => x !== det.id).map((x) => {
    const n = byId.get(x)!;
    return { id: x, name: n.name, sq: 'sq z8 ' + (n.kind === 'goal' ? 's-' + goalSt : n.kids.length ? groupSq(n, 'collapsed', goalSt) : sqAt(n.st)) };
  }) : [];
  const backToNow = () => { replayAsked.current = false; readMore({ replay: false, archive: s.wlArch }); set({ t: null, wHover: null }); };
  const { replayAsked, frozen } = p;
  const clampFor = (w: TrackWin, c: string | null, d: string | null) => {
    if (s.t === null) return null;
    const W2 = trackWindow(time, M, w, c, d); const v = Math.max(W2.lo, Math.min(W2.hi, s.t));
    return v >= M.now ? null : Math.round(v);
  };
  const pinLine = (u: { line: { projectId: string; sessionId: string; pinned: boolean } | null } | null) => {
    if (!u || !u.line) return;
    actions.pinLine({ projectId: u.line.projectId, sessionId: u.line.sessionId }, !u.line.pinned)
      .then(() => set({ pinError: null }), (e: unknown) => set({ pinError: messageOf(e, '写入失败。') }));
  };
  const unsched = time?.executionsComplete === true
    ? (() => { const ran = new Set((time.executions ?? []).map((e) => 'task:' + e.taskId)); return tree.tasks.filter((t) => !ran.has(t.id) && !['satisfied', 'cancelled'].includes(t.st)).length; })() : 0;
  const calTasks = new Map(tree.tasks.map((t) => [t.id, { name: t.name, sq: 'sq z8 ' + sqAt(t.st) }] as const));
  const working = time?.workingCount ?? null;
  const liveWhy = p.staleText ?? (data.allBlocked || (working?.known ? working.text : ''));
  const barWhy = S.live || p.staleText ? liveWhy : !time || !time.historyAt ? ''
    : replayBarText(WL, S.t, (task) => S.map.get(task));

  const onDetail = det ? {
    sel: (id: string) => go.sel(id),
    close: () => { const left = s.pins.filter((x) => x !== det.id); set({ sel: null, relHover: null, dHover: null, pins: left }); readMore({ detailTaskId: shownTask(left), lineKey: null }); },
    relOver: (id: string) => set({ relHover: id }), relOut: () => set((prev) => (prev.relHover ? { relHover: null } : {})),
    toggleMore: () => set((prev) => ({ moreOpen: !prev.moreOpen })),
    pendingWork: () => { void navigate(hrefOf('plan', { goal: data.goal.id })); },
    stop: (event: { currentTarget: EventTarget | null }) => { if (s.stopBusy[det.id]) return; p.stopFocus.opened(event); set({ stopConfirm: det.id, stopError: null }); },
    stopKeep: () => set({ stopConfirm: null }),
    stopGo: () => {
      const id = det.id; const run = byId.get(id)?.source.running;
      if (!run || s.stopBusy[id]) return;
      set((prev) => ({ stopConfirm: null, stopError: null, stopBusy: withBusy(prev.stopBusy, id, true) }));
      actions.stopTaskRun({ runRef: run.runRef, sessionRef: run.sessionRef, workspaceId: run.workspaceId }).then(
        () => set((prev) => ({ stopError: null, stopBusy: withBusy(prev.stopBusy, id, false) })),
        (e: unknown) => { set((prev) => ({ stopBusy: withBusy(prev.stopBusy, id, false), stopError: { id, text: messageOf(e, '停止失败。') } })); p.stopFocus.kept(); });
    },
    act: (a: DetailAct, event: { currentTarget: EventTarget | null }) => {
      const id = det.id;
      if (a.kind === 'hold') {
        const task = data.detail?.holdRelease?.task;
        if (s.holdBusy[id] || !task) return;
        set((prev) => ({ holdBusy: withBusy(prev.holdBusy, id, true), holdError: null }));
        actions.releaseHolds(task).then(() => set((prev) => ({ holdBusy: withBusy(prev.holdBusy, id, false), holdError: null })),
          (e: unknown) => set((prev) => ({ holdBusy: withBusy(prev.holdBusy, id, false), holdError: { id, text: messageOf(e, '撤销失败。') } })));
      } else if (a.kind === 'disp') {
        if (s.dispBusy[id]) return;
        p.dispFocus.opened(event);
        set({ dispConfirm: { id, to: a.to }, dispNote: '', stopConfirm: null, dispError: null, openerKey: a.key });
      } else if (a.kind === 'gate') {
        if (s.gateBusy[id]) return;
        p.dispFocus.opened(event);
        set({ dispConfirm: { id, moduleId: a.moduleId }, dispNote: '', openerKey: a.key });
      } else if (a.kind === 'line') go.line(a.line.id, a.line.archived, a.line.role);
      else if (a.kind === 'outline') go.outline(id);
      else if (a.kind === 'dag') go.dag(id);
      else if (a.kind === 'pin') pinIt(id);
      else set((prev) => ({ pins: prev.pins.filter((x) => x !== id) }));
    },
    dispKeep: () => { if (det.confirm?.gate && det.confirm.busy) return; set({ dispConfirm: null }); },
    dispGo: () => {
      const id = det.id; const c = det.confirm; const conf = s.dispConfirm;
      if (!c || !conf) return;
      if (c.gate) {
        const reason = s.dispNote; const gate = c.gate;
        if (!reason.trim() || s.gateBusy[id]) return;
        const pending = { ...conf, error: '' };
        set((prev) => ({ dispConfirm: pending, gateBusy: withBusy(prev.gateBusy, id, true) }));
        actions.releaseOverlapGate(gate, reason).then(() => null, (e: unknown) => ({ ...pending, error: messageOf(e, '') }))
          .then((next) => set((prev) => ({ gateBusy: withBusy(prev.gateBusy, id, false), ...(prev.dispConfirm === pending ? { dispConfirm: next } : {}) })));
        return;
      }
      if (!c.to || s.dispBusy[id]) return;
      const to = c.to; const note = s.dispNote;
      set((prev) => ({ dispConfirm: null, dispError: null, dispBusy: withBusy(prev.dispBusy, id, true) }));
      actions.changeTaskDisposition(taskIdOf(id), to, note).then(() => set((prev) => ({ dispBusy: withBusy(prev.dispBusy, id, false) })),
        (e: unknown) => { set((prev) => ({ dispBusy: withBusy(prev.dispBusy, id, false), dispError: { id, text: messageOf(e, '改处置失败。') } })); p.dispFocus.kept(); });
    },
    dispNote: (text: string) => set({ dispNote: text }),
  } : null;

  const restore = (rid: string) => {
    const key = 'drop:' + rid;
    if (s.dispBusy[key]) return;
    set((prev) => ({ dispBusy: withBusy(prev.dispBusy, key, true), dispError: null }));
    actions.changeTaskDisposition(rid, 'active').then(() => set((prev) => ({ dispBusy: withBusy(prev.dispBusy, key, false) })),
      (e: unknown) => set((prev) => ({ dispBusy: withBusy(prev.dispBusy, key, false), dispError: { id: key, text: messageOf(e, '恢复失败。') } })));
  };
  const setT = (v: number) => {
    const r = Math.round(Math.max(Wn.lo, Math.min(Wn.hi, v)));
    const next = r >= M.now ? null : r;
    if (next !== null && !replayAsked.current) { replayAsked.current = true; readMore({ replay: true, archive: true }); }
    if (next === null && replayAsked.current) { replayAsked.current = false; readMore({ replay: false, archive: s.wlArch }); }
    set({ t: next, dHover: null, eHover: null, wHover: null });
  };
  const full = view === 'lanes';
  const track = view !== 'outline' ? (
    <Track full={full} tree={tree} time={time} M={M} WL={WL} U={U} S={S} acts={acts} Wn={Wn} Cal={Cal} long={long} day={day} cell={cell} tCur={tCur}
      unsched={unsched} calTasks={calTasks} frozen={frozen} scrollTop={p.laneScroll.current}
      canBackfill={S.live && !!time?.calendar?.canBackfill}
      st={{ wlBy: s.wlBy, wlWin: s.wlWin, wlCell: s.wlCell, wlDay: s.wlDay, wlClosed: s.wlClosed, wlArch: s.wlArch, wlAttn: s.wlAttn, wlSort: s.wlSort,
        wlSel: s.wlSel, wHover: s.wHover, sel: s.sel, relHover: s.relHover, legend: s.legend, backfillBusy: s.backfillBusy, backfillError: s.backfillError, pinError: s.pinError }}
      on={{
        by: (k) => set({ wlBy: k, wHover: null }),
        win: (x) => {
          replayAsked.current = false;
          set({ wlWin: x, wlCell: null, wlDay: null, wHover: null, t: long ? null : clampFor(x, null, null) });
          readMore({ track: true, win: x, executions: full, replay: false, hourDay: null, lineKey: null });
        },
        toggleAttn: () => set((prev) => ({ wlAttn: !prev.wlAttn, wHover: null })),
        clearCell: () => set({ wlCell: null, wHover: null }),
        crumb: (level) => { if (level === 'all') { readMore({ hourDay: null }); set({ wlDay: null, wlCell: null, wHover: null }); } else set({ wlCell: null, wHover: null }); },
        resort: () => { frozen.current = null; set((prev) => ({ wlSort: prev.wlSort + 1, wHover: null })); },
        backNow: backToNow,
        cell: (k) => set({ wlCell: k, wHover: null, t: clampFor(win, k, day) }),
        day: (k) => {
          if (k === null) { readMore({ hourDay: null }); set({ wlDay: null, wlCell: null, wHover: null }); return; }
          readMore({ hourDay: k });
          set({ wlDay: k, wlCell: null, wHover: null, t: clampFor('all', null, k) });
        },
        hover: (key, event) => {
          /* the lane list's scroll, in the 13px design's px like the card's place it shifts */
          if (key.startsWith('b:') && event) { const sc = event.currentTarget.closest('.wl-scroll'); p.laneScroll.current = sc ? sc.scrollTop / uiScale() : 0; }
          set((prev) => (prev.wHover === key ? {} : { wHover: key }));
        },
        unhover: () => set((prev) => (prev.wHover ? { wHover: null } : {})),
        toggleGroup: (gk) => set((prev) => ({ wlClosed: { ...prev.wlClosed, [gk]: !prev.wlClosed[gk] }, wHover: null })),
        toggleArch: () => { const open = !s.wlArch; set({ wlArch: open, wHover: null }); readMore({ track: true, archive: open || replayAsked.current }); },
        pin: (row) => pinLine(row.pin),
        selPin: () => pinLine(U.units.find((u) => u.id === s.wlSel) ?? null),
        selClear: () => { set({ wlSel: null, wHover: null }); readMore({ lineKey: null }); },
        pickBar: (unitId, barId) => {
          if (s.wlSel === unitId) { set({ wlSel: null, wHover: null }); readMore({ lineKey: null }); return; }
          const b = M.byId.get(barId); const u = U.units.find((x) => x.id === unitId);
          const task = b?.task && b.task !== 'GOAL' ? b.task : u?.task ?? null;
          set({ wlSel: unitId, wHover: null, ...(task && byId.has(task) ? { sel: task, relHover: null, dHover: null } : {}) });
          const line = b ? WL.byId.get(b.m) : undefined;
          readMore({ detailTaskId: task && task !== 'GOAL' ? taskIdOf(task) : null, lineKey: line ? { projectId: line.projectId, sessionId: line.sessionId } : null });
        },
        setT,
        backfill: () => {
          const cal = time?.calendar; if (!cal || s.backfillBusy) return;
          const wins = cal.windows;
          const from = wins.length ? wins.map((w) => w.from).sort()[0]! : cal.from;
          const to = wins.length ? wins.map((w) => w.to).sort().slice(-1)[0]! : cal.to;
          set({ backfillBusy: true, backfillError: null });
          actions.backfillCalendar({ from, to }).then(() => set({ backfillBusy: false, backfillError: null }),
            (e: unknown) => set({ backfillBusy: false, backfillError: messageOf(e, '补算没有成功。') }));
        },
      }} />
  ) : null;

  return (
    <div className={p.rootCls} data-page="tasks">
      {p.bar(barWhy, true, true)}
      <div className="tm-body">
        <section className={'tm-canvas' + (view === 'dag' ? ' is-dag' : '')} ref={(el) => { p.canvasRef.current = el; }}
          aria-label={view === 'dag' ? '任务 DAG 和工作线' : view === 'outline' ? '任务大纲' : '工作线轨道和活动日历'}>
          {view !== 'lanes' ? (
            <FindBar q={s.q} note={qNote} clearLabel={q || att ? (att && !q ? '不再标出' : '清除查找') : null}
              attn={{ label: nowWord + '需要关注', now: S.live, items: attItems }}
              list={qlist.length || qmore ? { label: att ? wordOf(att) + '的任务' : '查找结果', rows: qlist, more: qmore } : null}
              on={{ q: (text) => set({ q: text, att: null, dHover: null }), enter: () => { if (q && hits.length) go.sel(hits[0]!); }, clear: clearAll, pick: (id) => go.sel(id) }} />
          ) : null}
          {view === 'dag' ? (
            <DagView tree={tree} data={data} G={G} lay={lay} S={S} card={cardCtx} crit={critPath(tree, data, S)} marked={marked}
              st={s} selRef={selRef} scrollRef={p.dagScrollRef} visible={p.dagVisible.current}
              on={{
                pick: (id) => (s.sel === id ? go.unsel({ sel: null, dHover: null, eHover: null, relHover: null }) : go.sel(id)),
                pin: (id) => pinIt(id),
                hover: (key, event: SyntheticEvent<HTMLElement>) => { p.dagVisible.current = dagMeasure(event); set((prev) => (prev.dHover === key ? {} : { dHover: key, eHover: null })); },
                unhover: () => set((prev) => (prev.dHover ? { dHover: null } : {})),
                hoverEdge: (k) => set((prev) => (prev.eHover === k ? {} : { eHover: k, dHover: null })),
                unhoverEdge: () => set((prev) => (prev.eHover ? { eHover: null } : {})),
                toggleCrit: () => set((prev) => ({ crit: !prev.crit, dHover: null })),
                toggleDrop: () => { const open = !s.dropOpen; set({ dropOpen: open }); if (open) readMore({ dropped: true }); },
                restore,
              }} />
          ) : null}
          {view === 'outline' ? (
            <OutlineView tree={tree} data={data} card={cardCtx} st={s} measured={p.outlineSeen.current} selRef={selRef}
              note={S.live ? '大纲按语义分组（目标、阶段、任务），状态是现在的。' : '大纲按语义分组（目标、阶段、任务），状态是现在的；回放只在 DAG 和轨道里，竖条在 ' + timeText(S.t) + '。'}
              on={{
                pick: (r) => {
                  if (!r.canOpen) {
                    const next = s.sel === r.id ? null : r.id;
                    set({ sel: next, hover: null, relHover: null });
                    readMore({ detailTaskId: next === null ? shownTask(s.pins) : next.startsWith('task:') ? taskIdOf(next) : null });
                    return;
                  }
                  set((prev) => {
                    const op = (v: boolean) => ({ ...prev.open, [r.id]: v });
                    if (!r.open) return { sel: r.id, open: op(true), hover: null, relHover: null };
                    if (prev.sel === r.id) return { open: op(false), hover: null };
                    return { sel: r.id, open: op(true), hover: null, relHover: null };
                  });
                },
                pin: (id, open) => pinIt(id, open),
                unfold: (key) => set((prev) => ({ ofold: { ...prev.ofold, [key]: true } })),
                hover: (id, event) => { p.outlineSeen.current = outlineMeasure(event); set((prev) => (prev.hover === id ? {} : { hover: id })); },
                unhover: () => set((prev) => (prev.hover ? { hover: null } : {})),
                pendingWork: () => { void navigate(hrefOf('plan', { goal: data.goal.id })); },
              }} />
          ) : null}
          {track}
        </section>
        <aside className="tm-side" aria-label="竖条所在时刻与详情">
          <NowList now={now} replay={!S.live} onBack={backToNow} onFold={() => set((prev) => ({ nowOpen: !prev.nowOpen }))}
            onPick={(id) => (s.sel === id ? go.unsel({ sel: null }) : go.sel(id))} />
          {det && onDetail ? (
            <TaskDetail det={det} pins={pinRows} pinned={pinned} moreOpen={s.moreOpen} mainHref={p.backHref} dispNote={s.dispNote}
              openerKey={s.openerKey} stopFocus={p.stopFocus} dispFocus={p.dispFocus} on={onDetail} />
          ) : (
            <div className="tm-empty">
              <p>点一个任务：详情显示在这里，包括它在当前架构里涉及哪些节点（计划要改、实际改过），以及哪些工作线执行过、咨询过或检查过它。</p>
              <p>悬停或用键盘聚焦任意节点，旁边先出一张信息卡：状态和原因、归属、负责的工作线、语义。双击固定，最多 3 个；固定的节点在这里随时切回。</p>
              <p>拖动轨道上的竖条（或聚焦后用方向键）：任务图显示那个时刻每个任务的状态，上面列出那时在进行的任务。</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
