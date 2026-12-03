/**
 * Icons, hints, attention and teaching (polish 121-178 第 5 包 “图标和引导”) on the Main and Goals board scenes: an icon
 * button's words are a hint of its own (after a rest of the pointer, at once on keyboard focus, with the shortcut), the
 * shortcuts are one table that ? opens, one icon per thing (需要你决定 the same on the rail, the strip and the thread, warm
 * only while it waits for you), the empty conversation teaches with examples, a standing note goes with 知道了 and comes
 * back from the ? table. Expected words are polish.md's and the reviews' (WI-4, WI-6, WI-9, WI-10, MISSED 原生 title).
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { scene as GOALS } from '../scenes/Goals.scene.mjs';
import { scene as MAIN } from '../scenes/Main.scene.mjs';
import { scene as SETTINGS } from '../scenes/Settings.scene.mjs';
import { renderRoute } from '../helpers/render.js';
import { sceneHost } from '../helpers/scene-host.js';

type Reply = (route: string, input: unknown) => unknown;

function openMain(reply: Reply = () => undefined) {
  const host = sceneHost({ reply: (route, input, body) => reply(route, input) ?? MAIN.reply(route, input, body) });
  return { host, ...renderRoute('/main?goal=scene-goal', host.runtime()) };
}
/** Main with nothing said yet: no requests, cards or notices, nothing older. */
const emptyMain: Reply = (route, input) => {
  if (route !== 'main/read') return undefined;
  const read = structuredClone(MAIN.reply(route, input)) as { value: Record<string, unknown> };
  return { ...read, value: { ...read.value, requests: [], cards: [], notices: [], nodeReceipts: [], next: null } };
};
const shownHint = () => screen.queryByRole('tooltip');

beforeEach(() => {
  window.localStorage.clear();
});

describe('hints and shortcuts (review MISSED 原生 title, WI-10)', () => {
  it('an icon button’s words are its own hint: after the pointer rests, at once on keyboard focus with its shortcut, not on a press, gone with Esc; no browser title (catches the title left, a hint at once on hover or on a click)', async () => {
    const { user } = openMain();
    const fold = await screen.findByRole('button', { name: '收起左栏' }, { timeout: 4000 });
    expect(fold).not.toHaveAttribute('title');
    expect(fold).toHaveAttribute('aria-keyshortcuts', 'Control+\\ Meta+\\');
    await user.hover(fold);
    expect(shownHint()).toBeNull();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('收起成图标边条Ctrl+\\');
    await user.unhover(fold);
    expect(shownHint()).toBeNull();
    act(() => fold.focus());
    expect(shownHint()).toHaveTextContent('收起成图标边条Ctrl+\\');
    await user.keyboard('{Escape}');
    expect(shownHint()).toBeNull();
    await user.click(screen.getByRole('button', { name: '切换到浅色' }));
    expect(shownHint()).toBeNull();
    act(() => screen.getByRole('button', { name: '发送' }).focus());
    expect(shownHint()).toHaveTextContent('发送Ctrl+Enter');
    const tab = screen.getByRole('tab', { name: '架构图' });
    act(() => tab.focus());
    expect([shownHint()?.textContent, tab.getAttribute('aria-describedby')]).toEqual(['架构图', null]); // named by it, not read twice (C12)
  });

  it('? opens the one table of shortcuts, not while typing; Esc closes it and the focus goes back; the rail’s ? opens it too (catches a ? typed into the box opening it, or a table that keeps the focus)', async () => {
    const { user } = openMain();
    const box = await screen.findByRole('textbox', { name: '发给秘书' }, { timeout: 4000 });
    await user.click(box);
    await user.keyboard('?');
    expect(box).toHaveValue('?');
    expect(screen.queryByRole('dialog', { name: '快捷键和说明' })).toBeNull();
    const fold = screen.getByRole('button', { name: '收起左栏' });
    act(() => fold.focus());
    await user.keyboard('?');
    const table = screen.getByRole('dialog', { name: '快捷键和说明' });
    expect([...table.querySelectorAll('dt')].map((keys) => keys.textContent)).toEqual(['?', 'Ctrl+\\', 'Ctrl+Enter', 'Esc', '← →', '↑ ↓', 'Enter', '↑ ↓', 'Enter', 'Esc']);
    expect(within(table).getByText('发送；单按 Enter 换行，中文输入法组字时不算')).toHaveTextContent(/发消息的输入框$/); // C8
    expect(within(table).getByText('调宽度，按住 Shift 一次调得多；Home 回到默认；正文的边和外框的分隔条按 End 到最宽')).toHaveTextContent(/选中的竖分隔条和正文两侧的边$/); // R-3
    expect(within(table).getByText('调高度，按住 Shift 一次调得多；Home 回到默认；外框的横分隔条按 End 到最高')).toHaveTextContent(/选中的横分隔条$/);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fold).toHaveFocus();
    await user.click(screen.getByRole('button', { name: '快捷键和说明' }));
    expect(screen.getByRole('dialog', { name: '快捷键和说明' })).toBeInTheDocument();
  });

  it('on 设置, Esc closes the open ? table and only the table, whether the focus is in it or not (review C1, X1; catches 设置 left behind the table, or a table that only its own box closes)', async () => {
    const { router, user } = renderRoute('/settings?from=main&goal=scene-goal', sceneHost(SETTINGS).runtime());
    await screen.findByRole('radiogroup', { name: '字号' }, { timeout: 4000 });
    await user.keyboard('?');
    expect(screen.getByRole('dialog', { name: '快捷键和说明' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect([screen.queryByRole('dialog'), router.state.location.pathname]).toEqual([null, '/settings']);
    await user.keyboard('?');
    act(() => screen.getByRole('dialog', { name: '快捷键和说明' }).blur());
    await user.keyboard('{Escape}');
    expect([screen.queryByRole('dialog'), router.state.location.pathname]).toEqual([null, '/settings']);
  });
});

describe('one icon per thing, warm only for what waits for you (WI-4, WI-5, WI-6)', () => {
  it('需要你决定 is the same icon on the rail and on the thread’s waiting row, which says 要你决定 and stands out; the notices and the answered card stay quiet; the Goal row’s count is warm (catches the checklist icon on every row or a grey count)', async () => {
    openMain();
    const waiting = (await screen.findAllByText('要你决定', {}, { timeout: 4000 }))[0]!.parentElement!;
    const decideIcon = within(screen.getByRole('group', { name: '需要你处理' })).getByRole('button', { name: /需要你决定/ }).querySelector('svg')!;
    expect(waiting).toHaveClass('is-waits');
    expect(waiting.querySelector('svg')!.innerHTML).toBe(decideIcon.innerHTML);
    expect(decideIcon).toHaveClass('tx-decide');
    /* wave-2 C3: the Goal bar's 需要你决定 too */
    const barIcon = within(screen.getByRole('group', { name: '目标状态' })).getByRole('button', { name: /需要你决定/ }).querySelector('svg');
    expect([barIcon?.innerHTML, barIcon?.classList.contains('tx-decide')]).toEqual([decideIcon.innerHTML, true]);
    const notice = screen.getByText('请知悉：2 条自动返工').parentElement!;
    const answered = screen.getByText('你答了：只重跑没过的两项 · 已落实').parentElement!;
    expect([notice, answered].map((row) => [row.classList.contains('is-waits'), row.textContent?.includes('要你决定')])).toEqual([[false, false], [false, false]]);
    expect(answered.querySelector('svg')!.innerHTML).toBe(decideIcon.innerHTML);
    expect(notice.querySelector('svg')!.innerHTML).not.toBe(decideIcon.innerHTML);
    const goalRow = screen.getByRole('button', { name: /场景目标/, current: true });
    expect(goalRow.querySelector('.row-meta')).toHaveTextContent('5');
    expect(goalRow.querySelector('.row-meta')).toHaveClass('is-warm');
  });

  it('稍后处理 is not the boards’ ×, which stays for closing and removing (catches the close icon on a card that only waits)', async () => {
    const { user } = openMain();
    await user.click((await screen.findAllByText('要你决定', {}, { timeout: 4000 }))[0]!.parentElement!.querySelector('button')!);
    const later = await screen.findByRole('button', { name: '稍后处理' });
    expect([...later.querySelectorAll('path')].map((path) => path.getAttribute('d'))).not.toContain('m4.5 4.5 7 7M11.5 4.5l-7 7');
  });
});

describe('teaching where it is needed (WI-9)', () => {
  it('the empty conversation says how it works and offers examples; a click puts one into the composer and sends nothing (catches a blank thread or an example that is sent)', async () => {
    const { user, host } = openMain(emptyMain);
    const start = await screen.findByRole('region', { name: '怎么开始' }, { timeout: 4000 });
    expect(start).toHaveTextContent('说出你要做的事，秘书会起草目标和 2–3 个方案');
    await user.click(within(start).getByRole('button', { name: '“现在进展到哪了？有没有要我决定的事？”' }));
    const box = screen.getByRole('textbox', { name: '发给秘书' });
    expect(box).toHaveValue('现在进展到哪了？有没有要我决定的事？');
    expect(box).toHaveFocus();
    expect(host.calls.filter((call) => call.route === 'requests/submit')).toHaveLength(0);
    await user.click(within(start).getByRole('button', { name: '“把 README 的安装步骤改成现在的命令”' })); // takes an example's place (C14)
    expect(box).toHaveValue('把 README 的安装步骤改成现在的命令');
    await user.clear(box);
    await user.type(box, '先看测试');
    await user.click(within(start).getByRole('button', { name: '“现在进展到哪了？有没有要我决定的事？”' }));
    expect(box).toHaveValue('先看测试\n现在进展到哪了？有没有要我决定的事？');
  });

  it('wave-2 W8: with no Goal the empty conversation says how to start, and no Goal bar shows empty numbers (catches 状态未读 0/0 已满足)', async () => {
    renderRoute('/main', sceneHost({ reply: (route, input, body) => (route === 'goals/list' ? { status: 'ready', value: { goals: [], sourceCursor: null } }
      : emptyMain(route, input) ?? MAIN.reply(route, input, body)) }).runtime());
    await screen.findByRole('region', { name: '怎么开始' });
    expect(screen.queryByRole('group', { name: '目标状态' })).toBeNull();
  });

  it('a standing note is one line with 知道了: it goes, stays gone on the next visit, and comes back from the ? table (catches a note that returns or cannot return)', async () => {
    const NOTE = '排在前面的先改共享的文件、先开工；悬停一行可以调整';
    const host = sceneHost({ now: GOALS.now, reply: (route, input) => GOALS.reply(route, input) });
    const { user, unmount } = renderRoute('/goals?goal=scene-goal', host.runtime());
    await user.click(within((await screen.findByText(NOTE, {}, { timeout: 4000 })).parentElement!).getByRole('button', { name: '知道了' }));
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(within(screen.getByRole('list', { name: '目标，按顺序排列' })).getAllByRole('button')[0]).toHaveFocus(); // the next control (E5)
    unmount();
    const again = renderRoute('/goals?goal=scene-goal', sceneHost({ now: GOALS.now, reply: (route, input) => GOALS.reply(route, input) }).runtime());
    await screen.findByRole('list', { name: '目标，按顺序排列' }, { timeout: 4000 });
    expect(screen.queryByText(NOTE)).toBeNull();
    await again.user.keyboard('?');
    const table = screen.getByRole('dialog', { name: '快捷键和说明' });
    await again.user.click(within(within(table).getByText(NOTE).closest('li')!).getByRole('button', { name: '再显示' }));
    await waitFor(() => expect(screen.getAllByText(NOTE)).toHaveLength(1));
    expect(screen.getByText(NOTE).closest('.gx-label')).not.toBeNull();
  });
});
