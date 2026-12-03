/**
 * The 字号 scale (layout 121-176): the layout code stays in the 13px design's px and the page's edge converts. At the
 * default 13 nothing changes; at 10 a drag, a pan and a card follow the pointer and the layout in real px. Expected
 * values: the layout's own numbers (AppShell 232, S5-map-parts' 10px pan, a map card's anchor 120 / 64 / 20 / 28) times 10/13,
 * and the root rule 1rem = 16px at 13 (kit.css).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppShell, px, scalePath, scalePx, scaleStyle } from '../../../src/web/components/AppShell/index.js';
import { HoverCard } from '../../../src/web/components/HoverCard/index.js';
import { MapThumb, usePanZoom } from '../../../src/web/components/MapThumb/index.js';

const at10 = (v: number) => String(Math.round(v * 10 / 13 * 1000) / 1000) + 'px';

beforeEach(() => {
  window.localStorage.clear();
});

describe('the scale helpers', () => {
  it('hand everything back unchanged at 13 and scale only the lengths at another size (catches a rounding at 13, or a % or a path flag scaled)', () => {
    expect([px(12.5), scalePx('calc(100% - 272px)'), scalePath('M3.5 6 C3.5 20 9 20 9 40')]).toEqual(['12.5px', 'calc(100% - 272px)', 'M3.5 6 C3.5 20 9 20 9 40']);
    const style = { left: 'clamp(0px, calc(40% - 8px), calc(100% - 272px))', bottom: 'auto', order: 2 };
    expect(scaleStyle(style)).toBe(style);
    expect(px(13, 0.5)).toBe('6.5px');
    expect(scaleStyle(style, 0.5)).toEqual({ left: 'clamp(0px, calc(40% - 4px), calc(100% - 136px))', bottom: 'auto', order: 2 });
    expect(scalePath('M10 20 C10 30 -40 50 40 60 Q1 2 3 4', 0.5)).toBe('M5 10 C5 15 -20 25 20 30 Q0.5 1 1.5 2');
  });
});

describe('at 字号 10', () => {
  beforeEach(() => window.localStorage.setItem('workbench.fontSize', '10'));

  it('the shell puts 16 × 10 / 13 px on <html>, and a 20px drag of the rail divider is 26 design px (catches a drag not divided by the scale)', async () => {
    const user = userEvent.setup();
    const { container } = render(<AppShell rail={<span>左栏</span>} centre={<span>中栏</span>} panel={<span>右栏</span>} panelLabel="辅助区" />);
    expect(parseFloat(document.documentElement.style.fontSize)).toBeCloseTo(16 * 10 / 13, 3);
    const rail = screen.getByRole('separator', { name: '调整左栏宽度' });
    await user.pointer({ keys: '[MouseLeft>]', target: rail, coords: { clientX: 300 } });
    await user.pointer({ target: rail, coords: { clientX: 320 } });
    await user.pointer({ keys: '[/MouseLeft]', target: rail, coords: { clientX: 320 } });
    expect(rail).toHaveAttribute('aria-valuenow', '258');
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue('--rail-w')).toBe(at10(258));
  });

  it('a dragged map follows the pointer 1:1 on the page (catches a pan in design px drawn smaller than the drag)', () => {
    function Thumb() {
      const [y, setY] = useState(0);
      const pan = usePanZoom({ pans: true, canPan: true, at: { x: 0, y }, size: { width: 300, height: 2000 }, onPan: (_x, next) => setY(next) });
      return <MapThumb rows={[]} treeClass="tree g-tree" view={{ cls: 'tp-view is-pan can-pan', x: 0, y }} pan={pan}
        on={{ pick: () => {}, pin: () => {}, tab: () => {}, hover: () => {} }} />;
    }
    const { container } = render(<Thumb />);
    const view = container.querySelector('.tp-view')!;
    fireEvent.pointerDown(view, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(view, { pointerId: 1, buttons: 1, clientX: 100, clientY: 90 });
    expect(container.querySelector<HTMLElement>('.tree')!.style.top).toBe('-10px');
  });

  it('a map card anchors at its node at the scale (catches an anchor left at the 13px place beside a smaller map)', () => {
    const { container } = render(<HoverCard name="src/core" rows={[]} placement={{ kind: 'map', box: { x: 120, y: 64, w: 20, h: 28 }, side: 'below', within: '.pane' }} />);
    const at = container.querySelector<HTMLElement>('.hc-at')!;
    expect([at.style.left, at.style.top, at.style.width, at.style.height]).toEqual([at10(120), at10(64), at10(20), at10(28)]);
  });
});
