/**
 * The conversation's small parts (shared components §9) and its scrolling (lead ruling 16). Expected words come from
 * the boards they replace: Main `bqItems` (Main:3290-3298; E3U-main-thread, GAPB-9-main-quote), the folded rows
 * (Main:532-545 and 4280-4318; CU4A-main-body 打开 / 展开), M1's 交给 秘书 1 (CU4A-main-body M1, Main:4326-4327).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FoldRow, quoteLinesText, UserBubble, useStickToBottom } from '../../../src/web/components/Conversation/index.js';
import type { MainFoldRow } from '../../../src/web/view-model/main.js';

describe('UserBubble and its quotes', () => {
  it.each([
    [null, null, '整个文件'],
    [7, 7, '第 7 行'],
    [3, 8, '第 3–8 行'],
  ])('a quote of lines %s–%s reads %s (catches a range drawn as one line, or a whole-file quote given numbers)', (a, b, text) => {
    expect(quoteLinesText({ a, b })).toBe(text);
  });

  it('a quote that kept its text folds open and shut on a click; one without text is a plain line (catches a dead toggle)', async () => {
    const user = userEvent.setup();
    render(<UserBubble text="看这里" time="10-03 18:40" quotes={[
      { path: 'src/a.ts', a: 3, b: 8, snap: true, text: 'const a = 1;' },
      { path: 'src/b.ts', a: null, b: null, snap: false, text: '' },
    ]} />);
    const ref = screen.getByRole('button', { name: 'src/a.ts第 3–8 行草稿快照' });
    expect(ref).toHaveAttribute('aria-expanded', 'false');
    expect(ref).toHaveAttribute('title', '展开引用的内容（发送时的草稿快照）');
    await user.click(ref);
    expect(ref).toHaveAttribute('aria-expanded', 'true');
    expect(ref).toHaveAttribute('title', '收起引用的内容');
    expect(screen.getByText('const a = 1;')).toBeInTheDocument();
    await user.click(ref);
    expect(screen.queryByText('const a = 1;')).toBeNull();
    expect(screen.queryByRole('button', { name: /src\/b\.ts/ })).toBeNull();
    expect(screen.getByText('src/b.ts')).toBeInTheDocument();
    expect(screen.getByText('看这里', { exact: false })).toBeInTheDocument();
  });

  it('M1: 交给 秘书 1 opens its line while the line is on the rail and stays plain words otherwise (catches a link to nowhere)', async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    const { rerender } = render(<UserBubble text="改一下" time="" to={{ label: '交给 秘书 1', onGo }} />);
    await user.click(screen.getByRole('button', { name: '交给 秘书 1' }));
    expect(onGo).toHaveBeenCalledTimes(1);
    rerender(<UserBubble text="改一下" time="" to={{ label: '交给 秘书 1' }} />);
    expect(screen.queryByRole('button', { name: '交给 秘书 1' })).toBeNull();
    expect(screen.getByText('交给 秘书 1')).toBeInTheDocument();
  });
});

describe('FoldRow', () => {
  const row = (over: Partial<MainFoldRow> = {}): MainFoldRow => ({
    key: 'n1', kind: 'notice', text: '检查 c1 被拒了三次', title: '请知悉', from: '平台', facts: [{ k: '检查', v: 'npm test' }],
    openable: true, opens: 'fold', reads: null, ...over,
  });

  it('展开 opens its facts and 收起 closes them (catches a toggle that never shows the facts)', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      return <FoldRow row={row()} open={open} onToggle={() => setOpen(!open)} onAct={() => undefined} />;
    }
    render(<Harness />);
    expect(screen.queryByRole('region', { name: '请知悉' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '展开' }));
    expect(screen.getByRole('region', { name: '请知悉' })).toHaveTextContent('请知悉平台检查npm test');
    await user.click(screen.getByRole('button', { name: '收起' }));
    expect(screen.queryByRole('region', { name: '请知悉' })).toBeNull();
  });

  it('a card row says 打开; with its card gone from the slot the toggle is off, says why, and does nothing (catches a silent dead 打开)', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<FoldRow row={row({ kind: 'card', opens: 'card', openable: false })} open={false} onToggle={onToggle} onAct={() => undefined} />);
    const open = screen.getByRole('button', { name: '打开' });
    expect(open).toHaveAttribute('aria-disabled', 'true');
    expect(open).toHaveAttribute('title', '这张卡现在不在卡位里，去“需要你决定”页看');
    await user.click(open);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('an act sends itself; while one is written the acts wait and the failure follows them (catches a double withdrawal)', async () => {
    const user = userEvent.setup();
    const onAct = vi.fn();
    const act = { kind: 'withdraw' as const, label: '撤回', checkId: 'c1', off: 'false', tip: '撤回这条检查' };
    const { rerender } = render(<FoldRow row={row({ acts: [act] })} open onToggle={() => undefined} onAct={onAct} />);
    await user.click(screen.getByRole('button', { name: '撤回' }));
    expect(onAct).toHaveBeenCalledWith(act);
    rerender(<FoldRow row={row({ acts: [act] })} open busy failed="没有撤回成功，可以重试" onToggle={() => undefined} onAct={onAct} />);
    await user.click(screen.getByRole('button', { name: '撤回' }));
    expect(onAct).toHaveBeenCalledTimes(1);
    expect(screen.getByText('没有撤回成功，可以重试')).toBeInTheDocument();
  });
});

describe('useStickToBottom (ruling 16)', () => {
  /* jsdom lays nothing out: each row is 100px tall, the column shows 300px. */
  function stubLayout() {
    let top = 0;
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function height(this: Element) { return this.childElementCount * 100; });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() => top);
    vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation((value: number) => { top = value; });
    return { top: () => top, scrollTo(value: number) { top = value; fireEvent.scroll(screen.getByTestId('thread')); } };
  }
  function Thread({ rows, goal }: { rows: number; goal: string }) {
    const box = useStickToBottom<HTMLDivElement>(rows, goal);
    return <div ref={box} data-testid="thread">{Array.from({ length: rows }, (_, at) => <p key={at}>{at}</p>)}</div>;
  }

  it('opens at the end, follows new messages while at the end, stays put once scrolled up, and a new conversation opens at its end', () => {
    const layout = stubLayout();
    const { rerender } = render(<Thread rows={5} goal="g1" />);
    expect(layout.top()).toBe(500);
    rerender(<Thread rows={6} goal="g1" />);
    expect(layout.top()).toBe(600);
    layout.scrollTo(100);
    rerender(<Thread rows={7} goal="g1" />);
    expect(layout.top()).toBe(100);
    rerender(<Thread rows={4} goal="g2" />);
    expect(layout.top()).toBe(400);
    vi.restoreAllMocks();
  });
});
