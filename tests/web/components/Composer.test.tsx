/**
 * The message box and the boxed switch (shared components §10). Expected behaviour from the boards' composers
 * (Main:993-1022, Plan:754-790, the line view's Main:1323-1365) and their tests: E3U-main-thread T-A02 (a send only
 * with words), E31-6-dom-commit b (typing keeps the same box), E3U-main-aux-files T-B18 (a quote and its ×),
 * E3U-main-line (直接干预 is off on an ended line).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from '../../../src/web/components/Composer/index.js';
import { ModeSwitch } from '../../../src/web/components/ModeSwitch/index.js';

describe('Composer', () => {
  it('Ctrl+Enter or ⌘+Enter sends as 发送 does; Enter alone is a new line; a key while an input method composes sends nothing (polish 121-178 第 5 包, ruling 16 reopened)', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    function Harness() {
      const [draft, setDraft] = useState('');
      return <Composer id="composer-input" label="发给秘书" placeholder="" draft={draft} onDraft={setDraft} send={{ off: draft.trim() === '', onSend }} />;
    }
    render(<Harness />);
    const box = screen.getByRole('textbox', { name: '发给秘书' });
    await user.click(box);
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSend).not.toHaveBeenCalled(); // nothing to send yet
    await user.type(box, '第一行{Enter}第二行');
    expect(box).toHaveValue('第一行\n第二行');
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true, isComposing: true });
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true, keyCode: 229 });
    expect(onSend).not.toHaveBeenCalled();
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(box).toHaveValue('第一行\n第二行');
  });

  it('typing goes into the page draft through one box, and 发送 works only once there are words (catches an empty send)', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    function Harness() {
      const [draft, setDraft] = useState('');
      return <Composer id="composer-input" label="发给秘书" placeholder="写点什么" draft={draft} onDraft={setDraft}
        send={{ off: draft.trim() === '', onSend }} />;
    }
    render(<Harness />);
    const box = screen.getByRole('textbox', { name: '发给秘书' });
    const send = screen.getByRole('button', { name: '发送' });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    await user.click(send);
    expect(onSend).not.toHaveBeenCalled();
    await user.type(box, '你好');
    expect(screen.getByRole('textbox', { name: '发给秘书' })).toBe(box);
    expect(box).toHaveValue('你好');
    expect(send).toHaveAttribute('aria-disabled', 'false');
    await user.click(send);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('the card it is about, where it goes and each quote have their own ×; the notes sit in the foot (catches a × that clears the wrong part)', async () => {
    const user = userEvent.setup();
    const [onRef, onTo, onRemove] = [vi.fn(), vi.fn(), vi.fn()];
    render(<Composer id="plan-input" label="发给秘书" placeholder="" draft="" onDraft={() => undefined}
      reference={{ square: 'sq z8 s-decide', text: '引用：目标 2 和目标 1 冲突', clearLabel: '移除引用', onClear: onRef }}
      to={{ text: '在对话里修改：方案第 2 版', clearLabel: '不改了，作为普通消息发', onClear: onTo }}
      quotes={[{ key: 'q1', path: 'src/a.ts', lines: '第 3–8 行', snap: true, snip: 'const a = 1;', onRemove }]}
      notes={['将交给 秘书 1']} send={{ off: true, onSend: () => undefined }} />);
    await user.click(screen.getByRole('button', { name: '移除引用' }));
    expect([onRef, onTo, onRemove].map((spy) => spy.mock.calls.length)).toEqual([1, 0, 0]);
    await user.click(screen.getByRole('button', { name: '不改了，作为普通消息发' }));
    await user.click(screen.getByRole('button', { name: '移除这条引用' }));
    expect([onRef, onTo, onRemove].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1]);
    expect(screen.getByText('草稿快照')).toBeInTheDocument();
    expect(screen.getByText('将交给 秘书 1')).toBeInTheDocument();
  });
});

describe('ModeSwitch', () => {
  it('the chosen way is checked; an off way says so and choosing it does nothing (catches 直接干预 on an ended line)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const options = (off: boolean) => [
      { value: 'ask' as const, label: '问一问（只读）', icon: 'ask' as const },
      { value: 'act' as const, label: '直接干预', icon: 'intervene' as const, off },
    ];
    const { rerender } = render(<ModeSwitch label="怎么发给 秘书 1" value="ask" options={options(true)} onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: '怎么发给 秘书 1' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '问一问（只读）' })).toBeChecked();
    const act = screen.getByRole('radio', { name: '直接干预' });
    expect(act).toHaveAttribute('aria-disabled', 'true');
    await user.click(act);
    expect(onChange).not.toHaveBeenCalled();
    rerender(<ModeSwitch label="怎么发给 秘书 1" value="ask" options={options(false)} onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: '直接干预' }));
    expect(onChange).toHaveBeenCalledWith('act');
  });
});
