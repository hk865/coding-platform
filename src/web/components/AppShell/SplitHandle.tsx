import { useState, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from 'react';

export type SplitSide = 'rail' | 'panel';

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
};

const clamp = (value: number, [min, max]: readonly [number, number]) => Math.round(Math.max(min, Math.min(max, value)));

/**
 * A divider of the split shell (kit.css §15.1, the boards' `axView` dividers, Main:6910-6945): drag it with the
 * primary button (the pointer is captured), or focus it and use ← → (16px, 64px with Shift), Home (back to the CSS
 * width), End (the largest width); a double click also goes back. ← and → move the divider, so on the right panel's
 * divider → makes the panel narrower. The shell's real width comes with every pointer, key or focus event.
 */
export function SplitHandle({ side, value, total, scale, range, defaultOf, onChange, onMeasure, onDragging }: SplitHandleProps) {
  const [drag, setDrag] = useState<{ x: number; width: number; total: number } | null>(null);
  const dir = side === 'rail' ? 1 : -1;
  const measure = (event: SyntheticEvent<HTMLElement>) => {
    const width = event.currentTarget.parentElement?.clientWidth || total;
    if (width !== total) onMeasure(width);
    return width;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const width = measure(event);
    setDrag({ x: event.clientX, width: value ?? defaultOf(width), total: width });
    onDragging(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (drag === null) return;
    onChange(clamp(drag.width + dir * (event.clientX - drag.x) / scale, range(drag.total)));
  };
  const up = () => {
    if (drag === null) return;
    setDrag(null);
    onDragging(false);
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const width = measure(event);
    const limits = range(width);
    const now = value ?? defaultOf(width);
    const step = event.shiftKey ? 64 : 16;
    let next: number | null;
    if (event.key === 'ArrowLeft') next = clamp(now - dir * step, limits);
    else if (event.key === 'ArrowRight') next = clamp(now + dir * step, limits);
    else if (event.key === 'Home') next = null;
    else if (event.key === 'End') next = limits[1];
    else return;
    event.preventDefault();
    onChange(next);
  };
  const [min, max] = range(total);
  return (
    <div
      className={'split-handle for-' + side + (drag ? ' is-drag' : '')}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'rail' ? '调整左栏宽度' : '调整右栏宽度'}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value ?? defaultOf(total)}
      tabIndex={0}
      title="拖动或用左右方向键调整宽度，双击恢复"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      onDoubleClick={() => onChange(null)}
      onFocus={measure}
    ></div>
  );
}
