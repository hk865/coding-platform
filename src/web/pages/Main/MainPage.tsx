/**
 * 主对话 (`/workbench/main?goal=&lineProject=&lineSession=`, spec Main.md; rulings 4, 10, 16). The rail picks the Goal
 * and opens lines; the centre is the Goal's conversation and its dock, or the open line's view; the right panel is
 * the maps, files, commands and Diff. What is on screen is in the address (ruling 4, replaced, not pushed): the Goal
 * and the open line. A line the rail no longer lists falls back to the conversation. Two one-time entries: `?review=1`
 * opens the Goal's node review card once and leaves the address; `#flow=<noteId>` opens the architecture map with its
 * semantic layer on that flow. The page state of the Goal on screen is `useGoalLocal` (local.ts); the draft, its
 * quotes and the node review receipts outlive a Goal switch and live here.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCoreQuery } from '../../api/hooks.js';
import { AppShell, useDensity, usePanel } from '../../components/AppShell/index.js';
import { AuxPanelContainer, useAuxState, type AuxQuotes, type AuxState } from '../../components/AuxPanel/index.js';
import type { Density } from '../../components/DensityMenu/index.js';
import { LineViewContainer } from '../../components/LineView/index.js';
import { useMapNodes } from '../../components/MapThumb/index.js';
import { MapNodeDetail } from '../../components/NodeDetail/index.js';
import { RailContainer, useNav } from '../../components/Rail/index.js';
import { useArchivedLines } from '../../components/Rail/queries.js';
import { hrefOf, settingsHrefOf } from '../../hrefs.js';
import { finishTree, type MapSource } from '../../maps/tree.js';
import { catalogArchTree } from '../../view-model/goals.js';
import type { MainGoal } from '../../view-model/main.js';
import { adaptNav, type LineKey, type NavData, type NavLine } from '../../view-model/nav.js';
import { useGoalLocal, type GoalLocal, type GoalLocalPatch } from './local.js';
import { cardRowsOf, type CardSlotPage } from './MainCardSlot.js';
import { MainDock, type MainDraft, type MainQuote } from './MainDock.js';
import { MainHead } from './MainHead.js';
import { ArchMapTab, TaskMapTab, useTaskTree, type MapAsk, type MapWire } from './MainMap.js';
import { MainThread } from './MainThread.js';
import { SnapshotReader, useMainRead, type MainRead } from './queries.js';

const PANEL_LABEL = '辅助区：任务图、架构图、文件、命令与 Diff';

const lineKeyOf = (params: URLSearchParams): LineKey | null => {
  const projectId = params.get('lineProject') ?? '';
  const sessionId = params.get('lineSession') ?? '';
  return projectId === '' || sessionId === '' ? null : { projectId, sessionId };
};
const sameKey = (line: NavLine, key: LineKey) => line.key.projectId === key.projectId && line.key.sessionId === key.sessionId;

/** The draft of the main conversation and its quotes (§5: kept across a Goal switch and an open line). */
function useMainDraft(): MainDraft & { add(quote: Omit<MainQuote, 'id'>): void } {
  const [text, setText] = useState('');
  const [quotes, setQuotes] = useState<MainQuote[]>([]);
  const [held, setHeld] = useState<readonly string[]>([]);
  const next = useRef(0);
  /* after the card that hid it has gone and the composer is back (Main `_focusInput`) */
  const focus = useCallback(() => { setTimeout(() => document.getElementById('composer-input')?.focus(), 0); }, []);
  return useMemo(() => ({
    text, setText, quotes, held, setHeld, focus,
    clearIf: (sent: string) => setText((was) => (was === sent ? '' : was)),
    removeQuote: (id: string) => setQuotes((was) => was.filter((quote) => quote.id !== id)),
    dropQuotes: (ids: readonly string[]) => setQuotes((was) => was.filter((quote) => !ids.includes(quote.id))),
    add: (quote: Omit<MainQuote, 'id'>) => { next.current += 1; setQuotes((was) => [...was, { ...quote, id: 'q' + String(next.current) }]); },
  }), [text, quotes, held, focus]);
}

export function MainPage() {
  const [params, setParams] = useSearchParams();
  const { search, hash } = useLocation();
  const goalParam = params.get('goal') || null;
  const lineKey = lineKeyOf(params);
  const [density, setDensity] = useDensity();
  const [snapshot, setSnapshot] = useState<{ value: unknown; failed: boolean } | null>(null);
  const [nodeGoal, setNodeGoal] = useState<string | null>(null);
  const [reports, setReports] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [ask, setAskState] = useState<MapAsk>(() => {
    const flow = new URLSearchParams(hash.replace(/^#/, '')).get('flow');
    return { task: null, conf: null, sem: flow !== null && flow !== '', flow: flow || null };
  });
  const setAsk = useCallback((change: Partial<MapAsk>) => setAskState((was) => ({ ...was, ...change })), []);
  const chosen = useNav('main', goalParam).data?.selectedGoalId ?? null;
  const shownGoal = goalParam ?? chosen;
  const [local, patch] = useGoalLocal(shownGoal);
  const read = useMainRead({ goalParam, wantedPages: local.pages, foldOpen: local.foldOpen, lineKey, snapshot, nodeGoal,
    settingsHref: settingsHrefOf('main', search) });
  const aux = useAuxState();
  const draft = useMainDraft();
  const navigate = useNavigate();

  const goTo = useCallback((change: Record<string, string | null>) => setParams((was) => {
    const next = new URLSearchParams(was);
    for (const [name, value] of Object.entries(change)) {
      if (value === null) next.delete(name);
      else next.set(name, value);
    }
    return next;
  }, { replace: true }), [setParams]);
  const closeLine = useCallback(() => goTo({ lineProject: null, lineSession: null }), [goTo]);
  const openLine = useCallback((line: NavLine) => goTo(line.synth ? { lineProject: null, lineSession: null }
    : { lineProject: line.key.projectId, lineSession: line.key.sessionId }), [goTo]);
  /* §2.9: a Goal pick keeps the draft, leaves the line and shows that Goal. */
  const pickGoal = useCallback((goalId: string) => goTo({ goal: goalId, lineProject: null, lineSession: null }), [goTo]);
  /* `MainData.goals` are `MainGoal`s: the rail rows with this Goal's folded notice lines from `main/read`. */
  const notices = useMemo(() => Object.fromEntries(((read.data?.goals ?? []) as MainGoal[]).map((goal) => [goal.goalId, goal.notices])),
    [read.data]);

  /* `?review=1` (Decide's node review row, Main:2111-2134): the first read leaves the address without it; the first
     queue that answers opens this Goal's node review card, once. A Goal without one opens nothing. */
  const review = useRef(params.get('review') === '1');
  const hasData = read.data !== null;
  const decisions = read.data?.decisions ?? null;
  useEffect(() => {
    if (review.current && hasData && params.get('review') !== null) goTo({ review: null });
  }, [hasData, params, goTo]);
  useEffect(() => {
    if (!review.current || decisions === null) return;
    review.current = false;
    const row = cardRowsOf(decisions).find((entry) => entry.card?.source.kind === 'node_review' && entry.goalId === decisions.nav.selectedGoalId);
    if (row !== undefined) patch({ card: row.key, facts: false });
  }, [decisions, patch]);

  /* The inbox rows open the first card of their kind here; with no card to place (M7: only unreadable sources), the
     需要你决定 row goes to the page that says which source could not be read. */
  const rows = cardRowsOf(decisions);
  const openKind = (level: 'decide' | 'notice') => () => {
    const row = rows.find((entry) => entry.level === level);
    if (row === undefined) {
      if (level === 'decide' && read.nav?.inbox.hasDecide === true) void navigate(hrefOf('decide', { goal: read.nav.selectedGoalId }));
      return;
    }
    closeLine();
    patch({ card: row.key, facts: false });
  };

  const report = useMemo(() => ({
    add: (goalId: string, text: string) => setReports((was) => ({ ...was, [goalId]: [...(was[goalId] ?? []), text] })),
    drop: (goalId: string, text: string) => setReports((was) => {
      const list = [...(was[goalId] ?? [])];
      const at = list.lastIndexOf(text);
      if (at >= 0) list.splice(at, 1);
      return { ...was, [goalId]: list };
    }),
  }), []);

  return (
    <>
      <AppShell variant="split" page="main" panelLabel={PANEL_LABEL}
        panel={<MainPanel aux={aux} nav={read.nav} ask={ask} setAsk={setAsk} draft={draft} lineOpen={lineKey !== null}
          askAbout={(label, square) => {
            closeLine();
            patch({ ask: { cardKey: null, label, square }, card: null, facts: false, editingRound: null });
            draft.focus();
          }} />}
        rail={<RailContainer page="main" goalId={goalParam} keepOrder pickGoal={pickGoal} pickLine={openLine} notices={notices}
          openInbox={{ decide: openKind('decide'), notice: openKind('notice') }}
          currentLineId={lineKey === null ? null : lineKey.projectId + '/' + lineKey.sessionId} />}
        centre={<MainCentre read={read} local={local} patch={patch} goalParam={goalParam} lineKey={lineKey}
          density={density} onDensity={(level) => { setDensity(level); patch({ runOpen: {} }); }}
          openLine={openLine} closeLine={closeLine} aux={aux} draft={draft} reports={reports[shownGoal ?? ''] ?? []}
          report={report} setAsk={setAsk} setNodeGoal={setNodeGoal} />} />
      {read.wantsSnapshot ? <SnapshotReader onRead={setSnapshot} /> : null}
    </>
  );
}

/** The right panel (Main:1376-2029): only the open tab reads, and nothing while the panel is hidden. The maps share
 * their hovers, pins and levels; a node page (新标签打开) shows that node's detail. */
function MainPanel({ aux, nav, ask, setAsk, draft, lineOpen, askAbout }: {
  aux: AuxState; nav: NavData | null; ask: MapAsk; setAsk(change: Partial<MapAsk>): void; draft: ReturnType<typeof useMainDraft>;
  lineOpen: boolean; askAbout(label: string, square: string): void;
}) {
  const panel = usePanel();
  const nodes = useMapNodes();
  const flowOnce = useRef(ask.flow !== null);
  const { pick } = aux;
  const { show } = panel;
  /* `#flow=` (B9-M3): the architecture tab with the semantic layer, once */
  useEffect(() => {
    if (!flowOnce.current) return;
    flowOnce.current = false;
    pick('arch');
    show();
  }, [pick, show]);
  const quotes: AuxQuotes = {
    total: draft.quotes.length, ofFile: (path) => draft.quotes.filter((quote) => quote.path === path).length, add: draft.add,
  };
  if (!panel.shown) return null;
  const scope = nav?.scope ?? null;
  if (nav === null || scope === null) return <AuxPanelContainer aux={aux} scope={scope} panel={panel} quotes={quotes} />;
  /* decision 33: 在对话里问 puts the node in the composer as a reference; with a line open it goes back to the main
     conversation first, so it says 在主对话里问 */
  const wire: MapWire = {
    nodes, scope,
    lead: (det) => [{ label: lineOpen ? '在主对话里问' : '在对话里问', onGo: () => askAbout(det.name + '，' + det.word + det.why, 'sq z8 ' + (det.sq.split(' ').pop() ?? '')) }],
    open: {
      file: aux.openFile, dir: aux.revealDir, diff: aux.openDiff, tab: (kind, id, name) => aux.openNodePage({ key: 'n:' + kind + ':' + id, name }),
      task: (id) => { aux.pick('task'); setAsk({ task: id }); },
    },
  };
  const map = aux.current === 'task'
    ? <TaskMapTab nav={nav} ask={ask} onSelect={(task) => setAsk({ task })} wire={wire} />
    : <ArchMapTab nav={nav} scope={scope} ask={ask} setAsk={setAsk} wire={wire} />;
  const node = /^n:(task|arch):(.+)$/.exec(aux.extra.some((x) => x.key === aux.current) ? aux.current : '');
  const detail = node === null ? null : <MainNodePage nav={nav} wire={wire} kind={node[1] as 'task' | 'arch'} id={node[2]!}
    onArch={(id) => { aux.pick('arch'); nodes.setAsel(id); }} />;
  return <AuxPanelContainer aux={aux} scope={scope} panel={panel} quotes={quotes} map={map} detail={detail} />;
}

/** A node page (新标签打开): the node's detail from its tree, without the map's actions or pins (READS-4: its own
 * map's reads). A node it names opens on its map. */
function MainNodePage({ nav, wire, kind, id, onArch }: { nav: NavData; wire: MapWire; kind: 'task' | 'arch'; id: string; onArch(id: string): void }) {
  const tasks = useTaskTree(nav);
  const read = useCoreQuery<unknown>(kind === 'arch' ? wire.scope : null, 'architecture/read', { selection: { kind: 'current' } });
  const arch = useMemo(() => {
    const raw = read.data === undefined ? null : catalogArchTree(read.data, wire.scope.projectId, nav.tasks as Parameters<typeof catalogArchTree>[2], null);
    return raw === null ? null : finishTree<MapSource>(raw, 'file');
  }, [read.data, wire.scope.projectId, nav.tasks]);
  const goal = nav.selectedGoalId;
  const look = { st: nav.selectedDisplay?.st ?? 'pending', word: nav.selectedDisplay?.word ?? '状态未读' };
  const none = () => undefined;
  return (
    <MapNodeDetail page="Main" scope={wire.scope} kind={kind} id={id} tasks={tasks} arch={arch} map={null} lead={wire.lead}
      goal={goal === null ? null : { id: goal, look, graph: nav.tasks }}
      on={{ select: (k, to) => (k === 'task' ? wire.open.task(to) : onArch(to)), relOver: none, openFile: wire.open.file, openDir: wire.open.dir,
        openDiff: wire.open.diff, enter: none, tab: none, pin: none, unpin: none, close: none }} />
  );
}

type CentreProps = {
  read: MainRead;
  local: GoalLocal;
  patch(change: GoalLocalPatch): void;
  goalParam: string | null;
  lineKey: LineKey | null;
  density: Density;
  onDensity(level: Density): void;
  openLine(line: NavLine): void;
  closeLine(): void;
  aux: AuxState;
  draft: ReturnType<typeof useMainDraft>;
  reports: readonly string[];
  report: CardSlotPage['report'];
  setAsk(change: Partial<MapAsk>): void;
  setNodeGoal(goalId: string | null): void;
};

/** The centre: the open line's view when the rail lists that line (open or archived), else the conversation. */
function MainCentre(props: CentreProps) {
  const panel = usePanel();
  const openPath = (path: string) => { panel.show(); props.aux.openFile(path); };
  const nav = props.read.nav;
  const conversation = <MainConversation {...props} />;
  if (props.lineKey === null || nav === null || nav.scope === null) return conversation;
  if (nav.lines.some((line) => sameKey(line, props.lineKey!))) {
    return <MainLine nav={nav} lineKey={props.lineKey} density={props.density} closeLine={props.closeLine} openPath={openPath} />;
  }
  return <ArchivedLine goalParam={props.goalParam} nav={nav} lineKey={props.lineKey} fallback={conversation}
    density={props.density} closeLine={props.closeLine} openPath={openPath} />;
}

type LineProps = { nav: NavData; lineKey: LineKey; density: Density; closeLine(): void; openPath(path: string): void };

function MainLine({ nav, lineKey, density, closeLine, openPath }: LineProps) {
  const panel = usePanel();
  return <LineViewContainer scope={nav.scope!} nav={nav} lineKey={lineKey} density={density}
    back={{ kind: 'button', onBack: closeLine }} onTogglePanel={panel.toggle} onOpenPath={openPath} />;
}

/** A line not among the open ones: the archived list (the rail's own cached read, N24) says whether it is still
 * there; until it answers, or when it is gone, the conversation shows (ruling 4). */
function ArchivedLine({ fallback, goalParam, ...props }: LineProps & { goalParam: string | null; fallback: ReactNode }) {
  const navRead = useNav('main', goalParam).data;
  const archived = useArchivedLines('main', props.nav.scope!).data?.rows;
  const nav = useMemo(() => navRead && archived !== undefined
    ? adaptNav({ ...navRead.reads, archived: { rows: archived } }, navRead.selectedGoalId, navRead.scope) : null, [navRead, archived]);
  return nav !== null && nav.archived.some((line) => sameKey(line, props.lineKey)) ? <MainLine {...props} nav={nav} /> : fallback;
}

function MainConversation({ read, local, patch, goalParam, density, onDensity, openLine, aux, draft, reports, report, setAsk, setNodeGoal }: CentreProps) {
  const panel = usePanel();
  /* the card slot's effects keep these callbacks: the panel and the right panel's state are read when they run */
  const live = useRef({ panel, aux });
  live.current = { panel, aux };
  const page = useMemo<CardSlotPage>(() => ({
    prefill: (text) => {
      patch({ card: null, facts: false, ask: null, editingRound: null });
      draft.setText((was) => (was.trim() === '' ? text : was));
      draft.focus();
    },
    report,
    openDiff: (path) => { live.current.panel.show(); live.current.aux.openDiff(path); },
    diffOnly: (paths) => { live.current.aux.diffOnly(paths); if (paths !== null) live.current.panel.show(); },
    locateTask: (taskId) => { live.current.panel.show(); live.current.aux.pick('task'); setAsk({ task: taskId, conf: null }); },
    locateFiles: (paths) => { live.current.panel.show(); live.current.aux.pick('arch'); setAsk({ conf: paths }); },
    onNodeGoal: setNodeGoal,
  }), [patch, draft.setText, draft.focus, report, setAsk, setNodeGoal]);
  const openPath = (path: string) => { panel.show(); aux.openFile(path); };
  const nav = read.nav;
  const goal = nav?.goals.find((entry) => entry.goalId === nav.selectedGoalId);
  const title = goal?.objective ?? (nav !== null && nav.goals.length === 0 ? '还没有目标' : '');
  return (
    <>
      <MainHead title={title} goalParam={goalParam} lock={read.lock} density={density} onDensity={onDensity} />
      <MainThread read={read} local={local} patch={patch} density={density} openLine={openLine} onOpenPath={openPath} reports={reports} />
      <MainDock read={read} local={local} patch={patch} goalParam={goalParam} draft={draft} page={page} />
    </>
  );
}
