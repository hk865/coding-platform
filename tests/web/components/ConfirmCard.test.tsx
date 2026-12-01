/**
 * The in-place confirm card (shared components §8; 121-127; lead ruling 12: the TaskMap focus rule). Expected
 * behaviour from E3U-4b-goal-control ④/⑦ (不取消 sends nothing; the dialog focuses its first button and Esc gives
 * the focus back to the button that opened it) and TaskMap:766-817 (an opener drawn again, or enabled again after a
 * write, still gets the focus back).
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmCard, useConfirmFocus } from '../../../src/web/components/ConfirmCard/index.js';

/** A 停止 button and its card; `hideOpener` takes the button off the page while the card is open. */
function StopWithConfirm({ onGo, hideOpener = false, openerBusy = false, goBusy = false }: {
  onGo(): void; hideOpener?: boolean; openerBusy?: boolean; goBusy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const focus = useConfirmFocus();
  return (
    <>
      {open && hideOpener ? null : (
        <button type="button" ref={focus.openerRef} disabled={openerBusy} onClick={(event) => { focus.opened(event); setOpen(true); }}>停止</button>
      )}
      {open ? (
        <ConfirmCard label="确认取消这次执行" title="取消这次执行？" lines={['它会在下一个安全点停下，然后取消生效。']}
          keep={{ label: '不取消' }} go={{ label: '取消执行', busy: goBusy }} focus={focus}
          onKeep={() => setOpen(false)} onGo={() => { onGo(); setOpen(false); }} />
      ) : null}
    </>
  );
}

describe('ConfirmCard', () => {
  it('⑦: opening focuses 不取消; Esc closes the card, sends nothing and gives the focus back to 停止 (catches a lost focus or an Esc that confirms)', async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    render(<StopWithConfirm onGo={onGo} />);
    await user.click(screen.getByRole('button', { name: '停止' }));
    const card = screen.getByRole('alertdialog', { name: '确认取消这次执行' });
    expect(card).toHaveTextContent('取消这次执行？它会在下一个安全点停下，然后取消生效。');
    expect(screen.getByRole('button', { name: '不取消' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onGo).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '停止' })).toHaveFocus();
  });

  it('④: 不取消 closes the card without confirming; 取消执行 confirms and moves no focus back (catches keep and go swapped)', async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    render(<StopWithConfirm onGo={onGo} />);
    await user.click(screen.getByRole('button', { name: '停止' }));
    await user.click(screen.getByRole('button', { name: '不取消' }));
    expect(onGo).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '停止' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: '停止' }));
    await user.click(screen.getByRole('button', { name: '取消执行' }));
    expect(onGo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '停止' })).not.toHaveFocus();
  });

  it('TaskMap rule: an opener that is off the page while the card is open gets the focus back when it is drawn again (catches focusing the old element)', async () => {
    const user = userEvent.setup();
    render(<StopWithConfirm onGo={() => {}} hideOpener />);
    await user.click(screen.getByRole('button', { name: '停止' }));
    expect(screen.queryByRole('button', { name: '停止' })).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '停止' })).toHaveFocus();
  });

  it('TaskMap rule: an opener disabled by a write in flight gets the focus back once it is enabled (catches a focus given up for good)', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<StopWithConfirm onGo={() => {}} />);
    await user.click(screen.getByRole('button', { name: '停止' }));
    rerender(<StopWithConfirm onGo={() => {}} openerBusy />);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '停止' })).not.toHaveFocus();
    rerender(<StopWithConfirm onGo={() => {}} />);
    expect(screen.getByRole('button', { name: '停止' })).toHaveFocus();
  });

  it('a busy 取消执行 is marked and a click on it does nothing (catches a second write while the first is in flight)', async () => {
    const onGo = vi.fn();
    render(<StopWithConfirm onGo={onGo} goBusy />);
    act(() => screen.getByRole('button', { name: '停止' }).click());
    const go = screen.getByRole('button', { name: '取消执行' });
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(go).toHaveClass('btn btn-sm btn-primary is-off');
    act(() => go.click());
    expect(onGo).not.toHaveBeenCalled();
  });
});
