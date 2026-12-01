import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { usePanelShown, useRootFontSize, useTheme, useUiScale, useWidth } from './prefs.js';
import { px } from './scale.js';
import { SplitHandle } from './SplitHandle.js';

export type PanelState = {
  shown: boolean;
  /** 放大: the panel takes the centre's place too (`.panel-max`, split shells only). */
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

export type AppShellProps = {
  /** split: draggable dividers (Main, Plan, Decide, Done, and Goals without a rail); plain: fixed widths (Member, Chain). */
  variant: 'split' | 'plain';
  /** The left rail's content; a page without a rail (Goals) leaves it out and names its own root class. */
  rail?: ReactNode;
  centre: ReactNode;
  panel: ReactNode;
  /** The panel's `aria-label` (辅助区, 原始记录, 工作记录与改动, …). */
  panelLabel: string;
  /** The page's own root class: `cx` (Chain), `gx` (Goals). */
  className?: string | undefined;
  /** The page's route name as the root's `data-page`, so the shell is the page's root element and the page CSS's
   * `:where([data-page="<route>"])` prefix hangs on it (ruling 14). */
  page?: string | undefined;
};

const RAIL_RANGE = [180, 360] as const;
/** The CSS widths: 232 / 480, and 208 / 420 at ≤ 1240px (kit.css §15.1 and the ≤ 1240px rule: the window's real px). */
const railDefault = (total: number) => (total <= 1240 ? 208 : 232);
const panelDefault = (total: number) => (total <= 1240 ? 420 : 480);
const widthCss = (width: number | null, scale: number) => (width === null ? 'initial' : px(width, scale));

/**
 * The page frame (kit.css §5 and §15.1): rail | divider | centre | divider | panel. Pages put in the three blocks;
 * the frame keeps the theme, the two widths and whether the panel is shown in this browser (ruling 15), so they
 * stay the same from page to page. The rail may take 180–360px; the panel at least 360px and all but 360px of the
 * centre. Widths are the 13px design's px: the 字号 scale (layout 121-176) multiplies them into the page, and the shell
 * puts the 字号 on `<html>`.
 */
export function AppShell({ variant, rail, centre, panel, panelLabel, className, page }: AppShellProps) {
  const { theme } = useTheme();
  const scale = useUiScale();
  useRootFontSize();
  const [shown, setShown] = usePanelShown();
  const [railWidth, setRailWidth] = useWidth('rail');
  const [panelWidth, setPanelWidth] = useWidth('panel');
  const [max, setMax] = useState(false);
  const [total, setTotal] = useState(1440);
  const [dragging, setDragging] = useState(false);
  const hasRail = rail !== undefined;
  const split = variant === 'split';

  const panelState = useMemo<PanelState>(() => ({
    shown,
    max,
    toggle: () => {
      setShown(!shown);
      setMax(false);
    },
    hide: () => {
      setShown(false);
      setMax(false);
    },
    show: () => setShown(true),
    toggleMax: () => setMax(!max),
  }), [shown, max, setShown]);

  const panelRange = (width: number) => {
    const railNow = hasRail ? railWidth ?? railDefault(width) : 0;
    return [360, Math.max(360, width / scale - railNow - 360)] as const;
  };
  const handle = (side: 'rail' | 'panel') => (
    <SplitHandle
      side={side}
      value={side === 'rail' ? railWidth : panelWidth}
      total={total}
      scale={scale}
      range={side === 'rail' ? () => RAIL_RANGE : panelRange}
      defaultOf={side === 'rail' ? railDefault : panelDefault}
      onChange={side === 'rail' ? setRailWidth : setPanelWidth}
      onMeasure={setTotal}
      onDragging={setDragging}
    />
  );

  const rootClass = ['kit', hasRail ? 'app' : '', className ?? '', split ? 'is-split' : '', theme === 'light' ? 't-light' : '',
    shown ? '' : 'no-panel', split && max ? 'panel-max' : '', dragging ? 'is-dragging' : ''].filter((name) => name !== '').join(' ');
  const style = split
    ? ({ ...(hasRail ? { '--rail-w': widthCss(railWidth, scale) } : {}), '--panel-w': widthCss(panelWidth, scale) } as CSSProperties)
    : undefined;

  return (
    <PanelContext.Provider value={panelState}>
      <div className={rootClass} style={style} data-page={page}>
        {hasRail ? <nav className="rail" aria-label="项目、目标与工作线">{rail}</nav> : null}
        {split && hasRail ? handle('rail') : null}
        <main className="main">{centre}</main>
        {split ? handle('panel') : null}
        <aside className="panel" aria-label={panelLabel}>{panel}</aside>
      </div>
    </PanelContext.Provider>
  );
}
