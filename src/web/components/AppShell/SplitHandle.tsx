import { useState, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from 'react';

/** rail: the rail's width; centre: the centre's width, the panel takes the rest (the pages with a rail, layout
 * 121-176); panel: the panel's width (Goals, which has no rail); rest: the other panes' width beside the big pane;
 * stack: the big pane's height over the other panes, a horizontal line (↑ ↓; lead ruling 12-01); dock: the dock's
 * height under the conversation while a decision card is open, a horizontal line whose ↑ makes the dock taller
 * (polish 121-178 rule 3). */
export type SplitSide = 'rail' | 'centre' | 'panel' | 'rest' | 'stack' | 'dock';

export type SplitHandleProps = {
  side: SplitSide;
  /** The width set by hand, or null for the CSS width of the window size. */
  value: number | null;
  /** The shell's width as last measured (1440 until a divider is touched), in the page's real px. */
  total: number;
  /** The 字号 scale: `value` and the range are the 13px design's px, a pointer moves real px. */
  scale: number;
  /** The smallest and largest width for a shell this wide. */
  range(total: number): readonly [number, number];
  /** The CSS width for a shell this wide (what null means). */
  defaultOf(total: number): number;
  onChange(value: number | null): void;
  onMeasure(total: number): void;
  onDragging(dragging: boolean): void;
  /** The centre's divider: below the smallest width the centre folds into the left strip (layout 121-176). */
  fold?: { off: boolean; set(off: boolean): void } | undefined;
  /** The divider beside the pane area: dragged (or → at the end) past the area's smallest width, the pane beside it
   * folds into the right strip and the width goes back to the drag's start (layout 121-176). */
  spill?: (() => void) | undefined;
  /** Nothing to move (with every pane folded): out of the tab order and unread; it keeps its pointer handlers, so a drag
   * that folded the last pane still ends here. */
  idle?: boolean | undefined;
};

const clamp = (value: number, [min, max]: readonly [number, number]) => Math.round(Math.max(min, Math.min(max, value)));

const LABEL: Record<SplitSide, string> = {
  rail: '调整左栏宽度', centre: '调整中栏宽度', panel: '调整右栏宽度', rest: '调整大窗格旁窗格的宽度', stack: '调整大窗格和下面窗格的高度',
  dock: '调整决定卡的高度',
};
const TITLE: Record<SplitSide, string> = {
  rail: '拖动或用左右方向键调整宽度，双击恢复',
  centre: '拖动或用左右方向键调整中栏宽度，拖到最窄以下收进左边条；双击恢复',
  panel: '拖动或用左右方向键调整宽度，双击恢复',
  rest: '拖动或用左右方向键调整宽度，双击恢复',
  stack: '拖动或用上下方向键调整高度，下面的窗格拖到 160 以下收进右边条；双击恢复',
  dock: '拖动或用上下方向键调整决定卡的高度，上面至少留三行；双击恢复',
};
/* the horizontal line's ↑ ↓ act as the vertical ones' ← → */
const TURNED: Record<string, string> = { ArrowUp: 'ArrowLeft', ArrowDown: 'ArrowRight', ArrowLeft: '', ArrowRight: '' };

/**
 * A divider of the split shell (kit.css §15.1, the boards' `axView` dividers, Main:6910-6945): drag it with the
 * primary button (the pointer is captured), or focus it and use ← → (16px, 64px with Shift), Home (back to the CSS
 * width), End (the largest width); a double click also goes back. ← and → move the divider, so on the right panel's
 * divider → makes the panel narrower. The shell's real width comes with every pointer, key or focus event.
 * The centre's divider folds the centre away when a drag (or ←) takes it below its smallest width, and keeps the
 * width it had when the drag began to come back to; dragging it out again past the smallest width, →, Home, End or a
 * double click bring it back. It is the same divider between the centre and the panel, so it keeps `for-panel`.
 * The `stack` line is the same divider turned: it measures heights, moves with ↑ ↓, and the shell's height is its total.
 * A drag or a key starts from the width drawn: a kept width beyond the range (a narrower window, another layout) is
 * drawn at the range's end.
 */
export function SplitHandle({ side, value, total, scale, range, defaultOf, onChange, onMeasure, onDragging, fold, spill, idle }: SplitHandleProps) {
  const [drag, setDrag] = useState<{ x: number; width: number; total: number; value: number | null } | null>(null);
  const dir = side === 'panel' || side === 'rest' || side === 'dock' ? -1 : 1;
  const flat = side === 'stack' || side === 'dock';
  const at = (event: PointerEvent<HTMLDivElement>) => (flat ? event.clientY : event.clientX);
  const measure = (event: SyntheticEvent<HTMLElement>) => {
    const box = event.currentTarget.parentElement;
    const width = (flat ? box?.clientHeight : box?.clientWidth) || total;
    if (width !== total) onMeasure(width);
    return width;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const width = measure(event);
    setDrag({ x: at(event), width: fold?.off ? 0 : clamp(value ?? defaultOf(width), range(width)), total: width, value });
    onDragging(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (drag === null) return;
    const limits = range(drag.total);
    const next = drag.width + dir * (at(event) - drag.x) / scale;
    if (fold !== undefined && next < limits[0]) {
      if (!fold.off) {
        fold.set(true);
        onChange(drag.value);
      }
      return;
    }
    if (spill !== undefined && !fold?.off && (dir > 0 ? next > limits[1] : next < limits[0])) {
      spill();
      onChange(drag.value);
      return;
    }
    if (fold?.off) fold.set(false);
    onChange(clamp(next, limits));
  };
  const up = () => {
    if (drag === null) return;
    setDrag(null);
    onDragging(false);
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const name = flat ? TURNED[event.key] ?? event.key : event.key;
    const width = measure(event);
    const limits = range(width);
    const now = clamp(value ?? defaultOf(width), limits);
    const step = event.shiftKey ? 64 : 16;
    /* a folded centre comes back first */
    if (fold !== undefined && (fold.off || (name === 'ArrowLeft' && now <= limits[0]))) {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(name)) return;
      event.preventDefault();
      fold.set(name === 'ArrowLeft');
      if (name === 'Home') onChange(null);
      else if (name === 'End') onChange(limits[1]);
      return;
    }
    if (spill !== undefined && name === 'ArrowRight' && (dir > 0 ? now >= limits[1] : now <= limits[0])) {
      event.preventDefault();
      spill();
      return;
    }
    let next: number | null;
    if (name === 'ArrowLeft') next = clamp(now - dir * step, limits);
    else if (name === 'ArrowRight') next = clamp(now + dir * step, limits);
    else if (name === 'Home') next = null;
    else if (name === 'End') next = limits[1];
    else return;
    event.preventDefault();
    onChange(next);
  };
  const [min, max] = range(total);
  return (
    <div
      className={'split-handle for-' + (side === 'centre' ? 'panel' : side) + (flat ? ' is-h' : '') + (idle ? ' is-idle' : '') + (drag ? ' is-drag' : '')}
      role="separator"
      aria-orientation={flat ? 'horizontal' : 'vertical'}
      aria-label={LABEL[side]}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={fold?.off ? 0 : clamp(value ?? defaultOf(total), [min, max])}
      aria-valuetext={fold?.off ? '已收起' : undefined}
      aria-hidden={idle || undefined}
      tabIndex={idle ? -1 : 0}
      title={TITLE[side]}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      onDoubleClick={() => {
        fold?.set(false);
        onChange(null);
      }}
      onFocus={measure}
    ></div>
  );
}
