/**
 * The hover information card (shared components §7): the mouse and the focus open it the same way, it shows only
 * what it is given, and a rail row's card turns over where the rail has no room (Main `lvCardUp`: 240px).
 * Expected values come from E3N-7 I01 and the boards' card markup (Main:192, Main:1804).
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HoverCard, useHoverCard } from '../../../src/web/components/HoverCard/index.js';

const rows = ['秘书 1', '执行者', '审阅者'];

function RailRows() {
  const hover = useHoverCard('.rail');
  return (
    <nav className="rail">
      {rows.map((name, index) => (
        <div className="lv-rw" key={name}>
          <button type="button" {...hover.bind(name, index === rows.length - 1)}>{name}</button>
          {hover.openId === name ? (
            <HoverCard name={name} lead="dot s-idle" state={{ word: '待命', tx: 'tx-idle', tail: '' }}
              rows={[{ k: '负责', v: '任务：写规格' }, { k: '最近一步', v: '没有记录' }]} hint="点一下在中间打开它的对话"
              placement={{ kind: 'rail', up: hover.up }} dlClass="lv-dl" />
          ) : null}
        </div>
      ))}
    </nav>
  );
}

const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });

describe('HoverCard', () => {
  it('I01: hovering a row opens its own card and leaving closes it; focus does the same (catches a card bound to the first row)', async () => {
    const user = userEvent.setup();
    render(<RailRows />);
    await user.hover(screen.getByRole('button', { name: '执行者' }));
    const card = screen.getByRole('tooltip');
    expect(card).toHaveTextContent('执行者');
    expect(card).toHaveTextContent('待命');
    expect(card).toHaveTextContent('负责任务：写规格');
    expect(card).toHaveClass('hcard lv-card');
    await user.unhover(screen.getByRole('button', { name: '执行者' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => screen.getByRole('button', { name: '秘书 1' }).focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('秘书 1');
    act(() => screen.getByRole('button', { name: '秘书 1' }).blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('a row with less than 240px under it and more room above opens its card upward, and the last row opens downward near the top (catches an index-only direction)', async () => {
    const user = userEvent.setup();
    const { container } = render(<RailRows />);
    vi.spyOn(container.querySelector('.rail')!, 'getBoundingClientRect').mockReturnValue(box(0, 600) as DOMRect);
    const middle = screen.getByRole('button', { name: '执行者' });
    vi.spyOn(middle, 'getBoundingClientRect').mockReturnValue(box(500, 528) as DOMRect);
    await user.hover(middle);
    expect(screen.getByRole('tooltip')).toHaveClass('is-up');
    await user.unhover(middle);
    const last = screen.getByRole('button', { name: '审阅者' });
    vi.spyOn(last, 'getBoundingClientRect').mockReturnValue(box(40, 68) as DOMRect);
    await user.hover(last);
    expect(screen.getByRole('tooltip')).not.toHaveClass('is-up');
  });

  it('a map card sits at its point inside the map and lists the tasks with “还有 n 个” (catches a lost left clamp or task list)', () => {
    render(
      <HoverCard name="src/core" lead="sq z10 s-running" state={{ word: '进行中', tx: 'tx-running', tail: '，2 个任务在改' }}
        rows={[{ k: '归属', v: 'src' }, { k: '语义', v: '核心模块', clamp2: true }]}
        items={{ k: '任务', list: [{ sq: 'sq z8 s-running', name: '写规格' }], more: '还有 3 个' }}
        placement={{ kind: 'map', x: 120, top: '64px' }} />,
    );
    const card = screen.getByRole('tooltip');
    // the template's `clamp(0px, 120px, calc(100% - 272px))`, as CSS serializes it
    expect(card.style.left).toBe('clamp(0px, 120px, 100% - 272px)');
    expect(card.style.top).toBe('64px');
    expect(card).toHaveTextContent('进行中，2 个任务在改');
    expect(screen.getByText('核心模块')).toHaveClass('hc-sem');
    expect(screen.getByText('写规格')).toHaveClass('hc-item');
    expect(screen.getByText('还有 3 个')).toHaveClass('hc-more');
  });
});
