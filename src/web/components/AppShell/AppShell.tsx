import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { IconName } from '../Icon/index.js';
import {
  BIG_MIN, BIG_STACK_MIN, PANE_MIN_H, PANE_STRIP_W, bigFitOf, paneAreaOf, shownPanesOf, type BigFit, type PaneArea,
} from './panes.js';
import {
  useBigSplit, usePaneFolds, usePaneLayout, usePanelShown, useCentreOff, useRailMode, useRootFontSize, useTheme, useUiScale, useWidth,
  type RailMode,
} from './prefs.js';
import { px } from './scale.js';
import { SplitHandle } from './SplitHandle.js';
import './app-shell.css';

export type PanelState = {
  shown: boolean;
  /** 放大: the panel takes the centre's place too (`.panel-max`). */
  max: boolean;
  /** The page head's right-panel button: hiding it also ends 放大. */
  toggle(): void;
  /** The panel's own 隐藏右栏. */
  hide(): void;
  /** Opens a hidden panel (a file, a diff or a folder opened from the centre: the boards' `panel: true`). */
  show(): void;
  toggleMax(): void;
};

const PanelContext = createContext<PanelState | null>(null);

/** The right panel's state, for the controls inside an `AppShell` (the head's panel button, the panel's own strip). */
export function usePanel(): PanelState {
  const panel = useContext(PanelContext);
  if (panel === null) throw new Error('usePanel is used outside an AppShell');
  return panel;
}

/** A count on the left strip: warm when it is something waiting for you (layout 121-176). */
export type StripCount = { n: number; warm: boolean };

/** The left rail's state inside an `AppShell` (layout 121-176). */
export type RailShell = {
  /** What the rail draws: the full rail, the icon strip (chosen, or a hidden rail while the centre is folded), nothing. */
  shows: RailMode;
  /** The state chosen (the rail's toggles and the shortcut). */
  mode: RailMode;
  setMode(mode: RailMode): void;
  /** The centre while it is folded away: its page (the route name), its name and icon, its count, and the click that
   * brings it back. */
  folded: { page: string | undefined; name: string; icon: IconName; count: StripCount | null; restore(): void } | null;
  /** Brings a folded centre back: a rail click that shows something in the centre. */
  wake(): void;
};

const RailContext = createContext<RailShell | null>(null);

/** The rail's state, or null outside an `AppShell` (a rail drawn on its own is the full rail). */
export function useRailShell(): RailShell | null {
  return useContext(RailContext);
}

/** A page shown as the big pane in Main's frame (layout 121-176): its content, its name, and whether it is 放大. */
export type BigPaneSlot = { node: ReactNode; label: string; max: boolean };

/**
 * How the task map's or the architecture's page stands (layout 121-176): `pane` beside the conversation (its bar is
 * the pane's title row), `max` 放大 over the whole frame, `page` the whole page on its own (opened straight in a window
 * too narrow for the conversation beside it). `toggleMax` is 放大这个窗格 / 还原; null while 还原 has no room.
 */
export type BigPaneState = { where: 'pane' | 'max' | 'page'; toggleMax: (() => void) | null };

const BigPaneContext = createContext<BigPaneState | null>(null);
/** Puts a page in the big pane (`pages/workbench.tsx`). */
export const BigPaneProvider = BigPaneContext.Provider;
/** The big pane's state for the page's own bar; null on a page that is never one (Goals, Settings). */
export function useBigPane(): BigPaneState | null {
  return useContext(BigPaneContext);
}

/** The shortcut that steps the rail through open → strip → hidden → open (Ctrl or ⌘ with \, which no browser binds). */
export const RAIL_KEYS = 'Ctrl+\\';
const NEXT_MODE: Record<RailMode, RailMode> = { open: 'strip', strip: 'hidden', hidden: 'open' };
/** The focus is on the rail, its edge or its divider, which go away with the state they change. */
const onRail = () => Boolean(document.activeElement?.closest('nav.rail, .rail-edge, .split-handle.for-rail'));
/** The first control of the centre brought back. */
const CENTRE_FIRST = ['a[href]', 'button', 'input', 'textarea'].map((tag) => 'main.main ' + tag).join(', ');

/** The centre pages' names and icons on the strip while folded (each page its own name, layout 121-176). */
const CENTRES: Record<string, { name: string; icon: IconName }> = {
  main: { name: '主对话', icon: 'talk' },
  plan: { name: '计划', icon: 'checklist' },
  decide: { name: '需要你决定', icon: 'decide' },
  done: { name: '交付', icon: 'check' },
  member: { name: '成员', icon: 'person' },
  chain: { name: '执行链', icon: 'history' },
};
const OTHER_CENTRE = { name: '中栏', icon: 'talk' } as const;

/** Main's conversation for the strip's 对话 count: its rows (the ones after the fold are new) and the cards waiting for
 * you (warm while there are any). */
export type CentreTally = { messages: number; waiting: number };

export type AppShellProps = {
  /** The left rail's content; a page without a rail (Goals) leaves it out and names its own root class. */
  rail?: ReactNode;
  centre: ReactNode;
  /** The panel's content; null while the page has none to show (Chain without a record open, Member before its read). */
  panel: ReactNode;
  /** The panel's `aria-label` (辅助区, 原始记录, 工作记录与改动, …). */
  panelLabel: string;
  /** Extra root classes (Goals' `gx`, Chain's `cx` and its own `no-panel`). */
  className?: string | undefined;
  /** The page's route name as the root's `data-page`, so the shell is the page's root element and the page CSS's
   * `:where([data-page="<route>"])` prefix hangs on it (ruling 14). It also keys the centre's fold. */
  page?: string | undefined;
  /** Main: what the strip's 对话 counts while the conversation is folded away (new rows and the cards waiting). */
  centreTally?: CentreTally | undefined;
  /** The panel is the pane area (Main, Plan, Decide, Done, Goals; layout 121-176): it is at least its panes' width, a
   * drag past that folds the pane beside the divider, and with every pane folded it is the right strip alone. `recent`
   * is the panes by last use, the one new tabs open in first: a window too narrow for the layout draws the one used
   * longest ago fewer, never that one. */
  panes?: { recent: readonly number[] } | undefined;
  /** Main: the task map's or the architecture's page as the big pane beside the conversation (layout 121-176). */
  big?: BigPaneSlot | undefined;
};

const PaneAreaContext = createContext<PaneArea | null>(null);

/**
 * The pane area as the shell draws it for the room the window leaves (layout 121-176, `paneAreaOf`): the layout on
 * screen and its panes, the right strip, its smallest width, and with two or three columns its width's range before a
 * drag. A pane area drawn outside a shell has no room limit: the chosen layout less its folds.
 */
export function usePaneArea(): PaneArea {
  const [chosen] = usePaneLayout();
  const [folds] = usePaneFolds();
  return useContext(PaneAreaContext) ?? paneAreaOf(chosen, folds, Infinity);
}

const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};
/** The window's width in real px, live: a wider or narrower window re-renders. */
function useViewport(): number {
  return useSyncExternalStore(onResize, () => window.innerWidth);
}
/** The window's height in real px, live (the big pane's height over the other panes is a share of it). */
function useViewportHeight(): number {
  return useSyncExternalStore(onResize, () => window.innerHeight);
}

/** At most this wide (real px) the shell is one column (kit.css ≤ 960px): the big pane is the whole page there. */
const NARROW = 960;

/** What the rail draws (layout 121-176): the full rail, the icon strip (chosen, or a hidden rail while the centre is
 * folded away), or nothing. In one column (≤ 960px) a hidden rail is the full one: it sits at the page's foot, takes no
 * width, and is the only way to its rows there. */
const railShowsOf = (mode: RailMode, folded: boolean, narrow: boolean): RailMode =>
  (mode === 'open' || (narrow && mode === 'hidden') ? 'open' : mode === 'strip' || folded ? 'strip' : 'hidden');
/** The rail's width as drawn, in the 13px design's px. */
const railDrawnOf = (shows: RailMode, width: number | null, total: number): number =>
  (shows === 'hidden' ? 0 : shows === 'strip' ? STRIP_W : width ?? railDefault(total));

/**
 * Main's frame as it stands, for the big pane (layout 121-176): the window (real px, and in the 13px design's px), the
 * rail as drawn, the other panes' smallest width as the room beside the conversation leaves them (0 while hidden; the
 * right strip while all are folded), and where the big pane goes: the conversation counts at its smallest (360; 0 while
 * folded away), it gives way first.
 */
function useBigRoom(): { vw: number; room: number; fit: BigFit } {
  const vw = useViewport();
  const scale = useUiScale();
  const [mode] = useRailMode();
  const [railWidth] = useWidth('rail');
  const [off] = useCentreOff('main');
  const [shown] = usePanelShown();
  const [chosen] = usePaneLayout();
  const [folds] = usePaneFolds();
  const room = vw / scale;
  const rail = railDrawnOf(railShowsOf(mode, off, vw <= NARROW), railWidth, vw);
  const centre = off ? 0 : CENTRE_MIN;
  /* the smallest width of the panes drawn is the same whichever pane stays */
  const rest = shown ? paneAreaOf(chosen, folds, room - rail - centre).min : 0;
  return { vw, room, fit: vw <= NARROW ? 'full' : bigFitOf(room, rail, centre, rest) };
}

/** Where the big pane goes in this window (layout 121-176): beside the other panes, over them, or the whole page. */
export function useBigFit(): BigFit {
  return useBigRoom().fit;
}

/** The centre's width at 1440 before a drag (728 beside the rail, Goals 960): wider panes take only room beyond it. */
const CENTRE_KEEP = 728;
const CENTRE_KEEP_GOALS = 960;
const rem = (v: number) => String(v / 16) + 'rem';

/** Two or three panes' width before a drag (layout 121-176): the room beyond the centre's width at 1440, from their
 * smallest width up to 480 a column; `room` is the window less the rail, in the 13px design's px. The CSS --panel-w is
 * the same clamp. */
export const wideAreaOf = (room: number, rail: boolean, wide: { min: number; max: number }): number =>
  Math.min(wide.max, Math.max(wide.min, room - (rail ? CENTRE_KEEP : CENTRE_KEEP_GOALS)));

const RAIL_RANGE = [180, 360] as const;
/** The smallest centre (a drag below it folds the centre away) and the smallest panel, in the 13px design's px. */
const CENTRE_MIN = 360;
const PANEL_MIN = 360;
/** The icon strip's width: 2.75rem, 44 design px. */
const STRIP_W = 44;
/** The frame's least height (kit.css `.app`: 100vh, at least 35rem). */
const APP_MIN_H = 560;
/** The big pane's share of the height over the other panes before a drag. */
const BIG_SHARE = 2 / 3;
/** The CSS widths: 232 / 480, and 208 / 420 at ≤ 1240px (kit.css §15.1 and the ≤ 1240px rule: the window's real px). */
const railDefault = (total: number) => (total <= 1240 ? 208 : 232);
const panelDefault = (total: number) => (total <= 1240 ? 420 : 480);
const widthCss = (width: number | null, scale: number) => (width === null ? 'initial' : px(width, scale));

/**
 * The page frame (kit.css §5 and §15.1): rail | divider | centre | divider | panel. Pages put in the three blocks;
 * the frame keeps the theme, the widths, whether the panel is shown, the rail's state and the folds in this browser
 * (ruling 15), so they stay the same from page to page. Widths are the 13px design's px: the 字号 scale (layout
 * 121-176) multiplies them into the page, and the shell puts the 字号 on `<html>`.
 * With a rail (layout 121-176): the rail is open, an icon strip or hidden (its toggles, Ctrl+\; a hidden rail keeps a
 * thin edge to click it back; in one column it is the full rail at the page's foot). The rail's divider sets the rail
 * (180–360); the second divider sets the centre (360 up to all but the rail and 360) and the panel takes the rest.
 * Dragged below 360 the centre folds away (each page its own, while it has a panel) and comes back from the strip at the
 * width it had; a hidden rail shows the strip while it is folded. Without a rail (Goals) the one divider sets the
 * panel: at least 360, all but 360. A width kept from a wider window or another layout is drawn, and dragged from, at
 * the end of its range.
 * With `panes` the panel is the pane area (layout 121-176): its smallest width is its columns of 320 (and the right
 * strip), two or three columns start that wide, a drag past it folds the pane beside the divider into the right strip,
 * and with every pane folded the panel is the strip alone (`panes-off`). A window without room for the columns beside
 * the conversation at 360 draws a pane fewer, on the strip until the room is back (`paneAreaOf`, lead ruling 12-02); a
 * fold by hand folds those too.
 * With `big` (Main, layout 121-176) the task map's or the architecture's page is a pane beside the conversation, at
 * least 640: side by side with the other panes while they fit (`has-big`), else over them in one column (`big-stack`),
 * else 放大 to the whole page (`big-max`, also by hand). The conversation keeps its width until the big pane would be
 * under 640, then gives way down to 360; the other panes keep theirs (the divider between them sets it) down to their
 * smallest. A wider window or a smaller 字号 brings the side-by-side back by itself. Over the other panes it has two
 * thirds of the height until the line between them is dragged (kept; at least 320 high; the panes under it dragged
 * below 160 fold into the right strip, lead ruling 12-01).
 */
export function AppShell({ rail, centre, panel, panelLabel, className, page, centreTally, panes, big }: AppShellProps) {
  const { theme } = useTheme();
  const scale = useUiScale();
  useRootFontSize();
  const [shown, setShown] = usePanelShown();
  const [railWidth, setRailWidth] = useWidth('rail');
  const [centreWidth, setCentreWidth] = useWidth('centre');
  const [panelWidth, setPanelWidth] = useWidth('panel');
  const [mode, setMode] = useRailMode();
  const [off, setOff] = useCentreOff(page);
  const [chosen] = usePaneLayout();
  const [folds, setFolds] = usePaneFolds();
  const [bigSplit, setBigSplit] = useBigSplit();
  const bigRoom = useBigRoom();
  const vh = useViewportHeight();
  const [max, setMax] = useState(false);
  const [total, setTotal] = useState(1440);
  /* v: a vertical divider is dragged; h: the big pane's horizontal one */
  const [dragging, setDragging] = useState<false | 'v' | 'h'>(false);
  const dragV = (on: boolean) => setDragging(on ? 'v' : false);
  const hasRail = rail !== undefined;
  const hasPanes = panes !== undefined;
  /* every pane folded: the panel is the right strip alone, the centre takes the rest (layout 121-176) */
  const panesOff = hasPanes && shown && shownPanesOf(chosen, folds).layout === null;
  const panelThere = shown && panel !== null && panel !== undefined && !panesOff;
  const folded = hasRail && off && (panelThere || big !== undefined) && !max;
  const narrow = bigRoom.vw <= NARROW;
  const shows = railShowsOf(mode, folded, narrow);
  /* Lead 12-02: a rail toggle, the edge or the folded centre's way back that had the focus goes away with what it
     changes; the focus goes to the new state's own control (收起左栏, the strip's 展开左栏, the edge; the centre's first
     control), never to the body. Ctrl+\ pressed elsewhere leaves the focus where it is. */
  const root = useRef<HTMLDivElement>(null);
  const refocus = useRef<'rail' | 'centre' | null>(null);
  const pickMode = useCallback((next: RailMode) => { refocus.current = onRail() ? 'rail' : null; setMode(next); }, [setMode]);
  const bringBack = useCallback(() => { refocus.current = onRail() ? 'centre' : null; setOff(false); }, [setOff]);
  useEffect(() => {
    const to = refocus.current;
    refocus.current = null;
    if (to === null || document.activeElement !== document.body) return;
    const at = to === 'centre' ? CENTRE_FIRST : shows === 'open' ? '.rail-toggle' : shows === 'strip' ? 'nav.rail .strip-sec button' : '.rail-edge';
    root.current?.querySelector<HTMLElement>(at)?.focus();
  }, [shows, mode, folded]);
  const railNow = (width: number) => (hasRail ? railDrawnOf(shows, railWidth, width) : 0);
  const railW = railNow(bigRoom.vw);
  /* the panes the window has room for: beside the rail and the conversation at its smallest (the whole width in one
     column, while the conversation is folded away or the panes are 放大) */
  const fit = paneAreaOf(chosen, folds, narrow ? bigRoom.room : bigRoom.room - railW - (folded || max ? 0 : CENTRE_MIN), panes?.recent);
  const drawn = fit.slots.join(',') + '|' + fit.roomless.join(',');
  /* one value while the same panes are drawn (it follows from the layout and those panes): a drag of the rail moves the
     room every frame and leaves the panes' contents alone */
  const area = useMemo(() => fit, [chosen, drawn]);
  const areaMin = hasPanes ? area.min : PANEL_MIN;
  const wide = hasPanes ? area.wide : null;
  const keep = hasRail ? CENTRE_KEEP : CENTRE_KEEP_GOALS;
  /* A fold by hand takes the panes drawn a pane fewer for the room along (lead 12-02): the screen has a pane fewer and
     the conversation the room; they come back from the right strip, not with a wider window. A drag past the area's
     smallest width folds the pane beside the divider (its first cell). */
  const foldWith = (slots: readonly number[]) => setFolds((was) => [...was, ...slots, ...area.roomless]);
  const foldFirst = () => foldWith(area.slots.slice(0, 1));
  const spill = hasPanes && panelThere && !max && big === undefined ? foldFirst : undefined;
  const hasCentreWidth = hasRail && centreWidth !== null && panelThere && !max && !folded && big === undefined;

  /* The strip's 对话 count: the cards waiting, and the rows that came after the fold (a reload counts from its first read). */
  const messages = centreTally?.messages ?? 0;
  const seenRef = useRef<number | null>(null);
  if (!folded) seenRef.current = null;
  else if (seenRef.current === null && centreTally !== undefined) seenRef.current = messages;
  const fresh = folded && centreTally !== undefined ? Math.max(0, messages - (seenRef.current ?? messages)) + centreTally.waiting : 0;
  const centreCount = fresh > 0 ? { n: fresh, warm: (centreTally?.waiting ?? 0) > 0 } : null;

  const panelState = useMemo<PanelState>(() => ({
    shown,
    max,
    toggle: () => {
      if (shown) setOff(false);
      /* shown again with every pane folded: the panes come back */
      else if (hasPanes && area.layout === null) setFolds([]);
      setShown(!shown);
      setMax(false);
    },
    hide: () => {
      setOff(false);
      setShown(false);
      setMax(false);
    },
    show: () => setShown(true),
    toggleMax: () => setMax(!max),
  }), [shown, max, setShown, setOff, hasPanes, area.layout, setFolds]);

  const centreName = CENTRES[page ?? ''] ?? OTHER_CENTRE;
  const centreN = centreCount?.n ?? 0;
  const centreWarm = centreCount?.warm ?? false;
  const railShell = useMemo<RailShell>(() => ({
    shows, mode, setMode: pickMode,
    folded: folded ? { page, ...centreName, count: centreN > 0 ? { n: centreN, warm: centreWarm } : null, restore: bringBack } : null,
    wake: () => { if (folded) bringBack(); },
  }), [shows, mode, pickMode, folded, page, centreName, centreN, centreWarm, bringBack]);

  useEffect(() => {
    if (!hasRail) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.code !== 'Backslash' && event.key !== '\\') return;
      event.preventDefault();
      pickMode(NEXT_MODE[mode]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasRail, mode, pickMode]);

  const centreRange = (width: number) => [CENTRE_MIN, Math.max(CENTRE_MIN, width / scale - railNow(width) - areaMin)] as const;
  /* the panel before a drag: two or three panes take the room beyond the centre's 1440 width (the CSS --panel-w below) */
  const areaDefault = (width: number) => (wide === null ? panelDefault(width) : Math.round(wideAreaOf(width / scale - railNow(width), hasRail, wide)));
  const centreDefault = (width: number) => Math.max(CENTRE_MIN, Math.round(width / scale - railNow(width) - areaDefault(width)));
  const panelRange = (width: number) => [areaMin, Math.max(areaMin, width / scale - 360)] as const;

  /* The big pane (layout 121-176). Stacked only over panes there are (all folded, their strip stays a column beside).
     The other panes keep their width beside it (at least their smallest, at most what leaves the big pane 640 with the
     conversation at 360); then the conversation keeps its own, at most what leaves the big pane 640. */
  const bigMax = big !== undefined && (big.max || bigRoom.fit === 'full');
  const stack = big !== undefined && bigRoom.fit === 'stack' && panelThere;
  const restRoom = bigRoom.room - railW - (folded ? 0 : CENTRE_MIN) - BIG_MIN;
  const restDefault = () => Math.max(areaMin, Math.min(restRoom, areaDefault(bigRoom.vw)));
  const restW = big === undefined || stack ? 0 : panesOff ? PANE_STRIP_W
    : panelThere ? Math.round(Math.max(areaMin, Math.min(restRoom, panelWidth ?? areaDefault(bigRoom.vw)))) : 0;
  const centreTop = Math.max(CENTRE_MIN, bigRoom.room - railW - (stack ? Math.max(BIG_MIN, areaMin) : BIG_MIN + restW));
  const centreW = folded ? 0 : Math.round(Math.min(centreTop, Math.max(CENTRE_MIN, centreWidth ?? keep)));
  /* with every pane folded the centre takes the rest: its divider moves nothing until a pane comes back (it stays, out of
     the tab order, so a drag that folded the last pane still ends on it) */
  const idle = panesOff && big === undefined;
  const still = () => {};
  /* beside the big pane the centre's divider moves within what leaves the big pane 640 (its start is the width drawn) */
  const handle = (side: 'rail' | 'centre' | 'panel') => (
    <SplitHandle
      side={side}
      value={side === 'rail' ? railWidth : side === 'centre' ? (big !== undefined && centreWidth !== null ? centreW : centreWidth) : panelWidth}
      total={total}
      scale={scale}
      range={side === 'rail' ? () => RAIL_RANGE : side === 'centre' ? (big !== undefined ? () => [CENTRE_MIN, centreTop] as const : centreRange) : panelRange}
      defaultOf={side === 'rail' ? railDefault : side === 'centre' ? (big !== undefined ? () => Math.min(centreTop, keep) : centreDefault) : areaDefault}
      onChange={side === 'rail' ? setRailWidth : idle ? still : side === 'centre' ? setCentreWidth : setPanelWidth}
      onMeasure={setTotal}
      onDragging={dragV}
      fold={side === 'centre' && (panelThere || big !== undefined) ? { off: folded, set: setOff } : undefined}
      spill={side === 'rail' ? undefined : spill}
      idle={side !== 'rail' && idle}
    />
  );
  /* past the panes' smallest width it folds the first of them, like the centre's divider without the big pane; the last
     one folded takes this divider away mid-drag, so the drag's look ends here */
  const restHandle = big !== undefined && !bigMax && !stack && panelThere ? (
    <SplitHandle side="rest" value={panelWidth === null ? null : restW} total={total} scale={scale}
      range={() => [areaMin, Math.max(areaMin, restRoom)] as const} defaultOf={restDefault}
      onChange={setPanelWidth} onMeasure={setTotal} onDragging={dragV} spill={() => { foldFirst(); setDragging(false); }} />
  ) : null;
  /* Over the other panes (lead ruling 12-01): the big pane's share of the frame's height, kept; it stops at 320 high, and
     the panes under it dragged below 160 fold into the right strip (the big pane then has the whole height). */
  const tall = Math.max(vh / scale, APP_MIN_H);
  const share = bigSplit === null ? null : Math.min(Math.max(bigSplit, BIG_STACK_MIN / tall), 1 - PANE_MIN_H / tall);
  const stackHandle = stack && !max && !bigMax ? (
    <SplitHandle side="stack" value={share === null ? null : Math.round(share * tall)} total={tall * scale} scale={scale}
      range={(h) => [BIG_STACK_MIN, Math.max(BIG_STACK_MIN, h / scale - PANE_MIN_H)] as const}
      defaultOf={(h) => Math.round((h / scale) * BIG_SHARE)}
      onChange={(height) => setBigSplit(height === null ? null : height / tall)} onMeasure={() => undefined}
      onDragging={(on) => setDragging(on ? 'h' : false)}
      spill={() => { foldWith(area.slots); setDragging(false); }} />
  ) : null;

  const rootClass = ['kit', hasRail ? 'app' : '', className ?? '', 'is-split', theme === 'light' ? 't-light' : '',
    shown ? '' : 'no-panel', max ? 'panel-max' : '', dragging === false ? '' : 'is-dragging', dragging === 'h' ? 'drag-h' : '',
    hasRail && shows !== 'open' ? 'rail-' + shows : '', hasCentreWidth ? 'has-centre-w' : '', folded ? 'centre-off' : '',
    panesOff ? 'panes-off' : '', big !== undefined ? 'has-big' : '', stack ? 'big-stack' : '', bigMax ? 'big-max' : '']
    .filter((name) => name !== '').join(' ');
  const railCss = shows === 'open' ? widthCss(railWidth, scale) : shows === 'strip' ? String(STRIP_W / 16) + 'rem' : '0px';
  /* two or three panes side by side start wider than one (the kit's --panel-w, areaDefault's clamp in CSS: rem follows
     the 字号, 100% is the shell); the dragged centre leaves them at least their smallest width (--panes-min) */
  const wideCss = wide === null ? null
    : 'clamp(' + rem(wide.min) + ', calc(100% - ' + (hasRail ? 'var(--rail-w, 14.5rem) - ' : '') + rem(keep) + '), ' + rem(wide.max) + ')';
  const style = big !== undefined
    ? ({
      '--rail-w': railCss, '--rail-x': px(railW, scale), '--centre-x': px(centreW, scale), '--rest-w': px(restW, scale),
      ...(share === null ? {} : { '--big-rows': 'minmax(0, ' + String(share) + 'fr) 0 minmax(0, ' + String(1 - share) + 'fr)' }),
    } as CSSProperties)
    : hasRail
    ? ({
      '--rail-w': railCss,
      ...(hasCentreWidth ? { '--centre-w': px(centreWidth, scale), ...(hasPanes ? { '--panes-min': px(areaMin, scale) } : {}) } : {}),
      ...(wideCss !== null && !hasCentreWidth ? { '--panel-w': wideCss } : {}),
    } as CSSProperties)
    /* a width set by hand is at least the panes' smallest (another layout may need more) */
    : ({ '--panel-w': panelWidth === null ? wideCss ?? 'initial' : px(Math.max(areaMin, panelWidth), scale) } as CSSProperties);

  return (
    <PanelContext.Provider value={panelState}>
      <RailContext.Provider value={hasRail ? railShell : null}>
        <div ref={root} className={rootClass} style={style} data-page={page}>
          {hasRail ? <nav className={'rail' + (shows === 'strip' ? ' is-strip' : '')} aria-label="项目、目标与工作线">{rail}</nav> : null}
          {hasRail && shows === 'open' ? handle('rail') : null}
          {hasRail && shows === 'hidden' ? (
            <button className="rail-edge" type="button" aria-label="展开左栏" title={'展开左栏（' + RAIL_KEYS + ' 在展开、图标边条、隐藏之间切换）'}
              onClick={() => pickMode('open')}></button>
          ) : null}
          <main className="main">{centre}</main>
          {handle(hasRail ? 'centre' : 'panel')}
          {big !== undefined ? <section className="big-pane" aria-label={big.label}>{big.node}</section> : null}
          {restHandle}
          {stackHandle}
          <aside className="panel" aria-label={panelLabel}><PaneAreaContext.Provider value={area}>{panel}</PaneAreaContext.Provider></aside>
        </div>
      </RailContext.Provider>
    </PanelContext.Provider>
  );
}
