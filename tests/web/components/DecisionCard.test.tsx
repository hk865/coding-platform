/**
 * The decision card's blocks (shared components §14). Expected words and rules come from the boards: the head and the
 * dock card (Main:871-990, 4800-4860), the Decide card (Decide:312-479, 4338-4372), the node review body
 * (Main:887-930, 4616-4795; NRU-node-review: 通过并提交 / 认可 / 退回重做, its aria-disabled at :247).
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  DecisionCard, NodeReviewBody, nodeReviewFactsOf, type DecisionCardProps, type NodeReviewFacts,
} from '../../../src/web/components/DecisionCard/index.js';
import type { DecideCard } from '../../../src/web/view-model/decide.js';

const head = (over: Partial<DecisionCardProps['head']> = {}): DecisionCardProps['head'] => ({
  square: 'decide', level: '要决定', path: '目标 2 / 拆分', locate: { tip: '在任务图里看', onLocate: vi.fn() }, pos: '1 / 2',
  hasNext: true, onNext: vi.fn(), onClose: vi.fn(), ...over,
});
const ask = { onAsk: () => undefined };
const card = (props: Partial<DecisionCardProps>) => render(
  <MemoryRouter><DecisionCard placement="dock" head={head()} title="目标 2 和目标 1 冲突" line="两个目标都要改 3 个文件" foot={{ ask }} {...props} /></MemoryRouter>);

describe('DecisionCard', () => {
  it('the head: 下一条 and 稍后处理 act, wait while a write is in flight, and an off locate does nothing (catches a card switched under a write)', async () => {
    const user = userEvent.setup();
    const [onNext, onClose, onLocate] = [vi.fn(), vi.fn(), vi.fn()];
    const { rerender } = card({ head: head({ onNext, onClose, allTo: '/workbench/decide?goal=g1' }) });
    expect(screen.getByRole('region', { name: '要决定' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '全部' })).toHaveAttribute('href', '/workbench/decide?goal=g1');
    await user.click(screen.getByRole('button', { name: '下一条' }));
    await user.click(screen.getByRole('button', { name: '稍后处理' }));
    expect([onNext.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1]);
    rerender(<MemoryRouter><DecisionCard placement="dock" foot={{ ask }}
      head={head({ onNext, onClose, busy: true, locate: { tip: '这一条在图上没有对应的任务', off: true, onLocate } })} /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: '下一条' }));
    await user.click(screen.getByRole('button', { name: '稍后处理' }));
    await user.click(screen.getByRole('button', { name: '目标 2 / 拆分' }));
    expect([onNext.mock.calls.length, onClose.mock.calls.length, onLocate.mock.calls.length]).toEqual([1, 1, 0]);
  });

  it('A2 the head’s path keeps its whole text on hover, with what a click does', () => {
    card({});
    expect(screen.getByRole('button', { name: '目标 2 / 拆分' })).toHaveAttribute('title', '目标 2 / 拆分 · 在任务图里看');
  });

  it.each([
    ['dock', ['textbox', 'radiogroup']],
    ['page', ['radiogroup', 'textbox']],
  ] as const)('%s: the answer box and the options come in that board\'s order (Main:937-957, Decide:330-367)', (placement, order) => {
    card({ placement, options: { items: [{ id: 'wait', title: '等目标 1 做完', how: '目标 2 排在后面' }], picked: null, onPick: () => undefined },
      answer: { label: '你的话（可选）', placeholder: '', value: '', onChange: () => undefined } });
    const [first, second] = order.map((role) => screen.getByRole(role));
    expect(first!.compareDocumentPosition(second!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('picking an option checks it and shows its how; the recommended one says 推荐 (catches a pick that shows nothing)', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [picked, setPicked] = useState<string | null>(null);
      return <MemoryRouter><DecisionCard placement="page" head={head()} foot={{ ask }} options={{ picked, onPick: setPicked, items: [
        { id: 'wait', title: '等目标 1 做完', how: '目标 2 排在后面', recommended: true },
        { id: 'parallel', title: '一起做', how: '两个目标同时改' }] }} /></MemoryRouter>;
    }
    render(<Harness />);
    expect(screen.getByRole('radio', { name: '等目标 1 做完推荐' })).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: '一起做' }));
    expect(screen.getByRole('radio', { name: '一起做' })).toBeChecked();
    expect(screen.getByText('两个目标同时改')).toBeInTheDocument();
    expect(screen.queryByText('目标 2 排在后面')).toBeNull();
  });

  it('详情 opens as 收起详情; the page draws each file name and 恢复 (catches a recovery item with no button)', async () => {
    const user = userEvent.setup();
    const [onToggle, onRecover] = [vi.fn(), vi.fn()];
    const recover = { itemNo: 2, label: '恢复', path: 'docs/a.md', source: 'agent' };
    const rows = [{ k: '文件', v: '', files: [{ path: 'src/web/a.ts', parts: ['src/web/', 'a.ts'] }], recover }];
    const { rerender } = card({ facts: { rows, open: false, onToggle, onRecover } });
    await user.click(screen.getByRole('button', { name: '详情' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<MemoryRouter><DecisionCard placement="page" head={head()} foot={{ ask }} facts={{ rows, open: true, onToggle, onRecover }} /></MemoryRouter>);
    expect(screen.getByRole('button', { name: '收起详情' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTitle('src/web/a.ts')).toHaveTextContent('src/web/a.ts');
    await user.click(screen.getByRole('button', { name: '恢复' }));
    expect(onRecover).toHaveBeenCalledWith(recover);
  });

  it('Decide folds the per-object notes under 加批注（n）; Main draws them open (Y11)', async () => {
    const user = userEvent.setup();
    const onText = vi.fn();
    const items = [{ objectKey: 'file:a', label: 'src/a.ts', text: '' }];
    const answer = { label: '你的话（可选）', placeholder: '', value: '', onChange: () => undefined };
    const { rerender } = card({ answer: { ...answer, annotations: { items, onText } } });
    await user.type(screen.getByRole('textbox', { name: 'src/a.ts' }), '别');
    expect(onText).toHaveBeenLastCalledWith('file:a', '别');
    rerender(<MemoryRouter><DecisionCard placement="page" head={head()} foot={{ ask }}
      answer={{ ...answer, annotations: { items, onText, fold: { open: false, onToggle: () => undefined } } }} /></MemoryRouter>);
    expect(screen.getByRole('button', { name: '加批注（1）' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'src/a.ts' })).toBeNull();
  });

  it('the foot: an off act does nothing; the page groups five or more and lifts the primary; a step shows 返回 and its confirm', async () => {
    const user = userEvent.setup();
    const [onAct, onPrimary] = [vi.fn(), vi.fn()];
    const acts = ['延后', '取消', '修复', '记一笔'].map((label) => ({ label, onClick: onAct, off: label === '取消', tip: '' }));
    const { container, rerender } = card({ placement: 'page', foot: { ask, acts, primary: { label: '重新入队', onClick: onPrimary } } });
    await user.click(screen.getByRole('button', { name: '取消' }));
    await user.click(screen.getByRole('button', { name: '延后' }));
    await user.click(screen.getByRole('button', { name: '重新入队' }));
    expect([onAct.mock.calls.length, onPrimary.mock.calls.length]).toEqual([1, 1]);
    expect(container.querySelector('.dc-acts')).toHaveClass('dc-acts-many');
    rerender(<MemoryRouter><DecisionCard placement="page" head={head()} foot={{ ask, step: {
      back: { label: '返回', onBack: () => undefined }, confirm: { label: '确认延后', off: true, onConfirm: onPrimary } } }} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: '延后' })).toBeNull();
    expect(screen.getByRole('button', { name: '确认延后' })).toBeDisabled();
  });
});

describe('NodeReviewBody', () => {
  const facts = (over: Partial<NodeReviewFacts> = {}): NodeReviewFacts => ({
    title: '「拆分」做完了，等你审', line: '10-03 14:02 做完', path: '拆分', changed: false, allClean: false, readFailed: false,
    readError: '', noteLabel: '提交说明', draft: '', next: '', taskRef: null, reviewed: [],
    files: [{ path: 'src/a.ts', name: 'a.ts', dir: 'src', lines: '+3 −1', changed: false, note: '' }], ...over,
  });
  const body = (over: Partial<Parameters<typeof NodeReviewBody>[0]> = {}) => (
    <NodeReviewBody facts={facts()} note="" onNote={() => undefined} onOpenFile={() => undefined}
      rework={{ open: false, reason: '' }} onReason={() => undefined} onReworkStart={() => undefined}
      onReworkBack={() => undefined} onReworkGo={() => undefined} onPrimary={() => undefined} onAsk={() => undefined}
      busy={false} retry={null} error="" errorDetail="" onReadRetry={() => undefined} receiptsUnreadable={false} {...over} />);

  it.each([
    ['no note yet', {}, '通过并提交', 'true', '先写提交说明'],
    ['a note', { note: '拆成两个包' }, '通过并提交', 'false', ''],
    ['every file clean', { facts: facts({ allClean: true }) }, '认可', 'false', ''],
    ['a write in flight', { note: 'x', busy: true }, '提交中…', 'true', ''],
    ['the connection dropped', { note: 'x', busy: true, retry: 'commit' as const }, '再点一次', 'false', ''],
    ['the row not read', { note: 'x', facts: facts({ readFailed: true }) }, '通过并提交', 'true', ''],
  ])('%s: the primary says %s, off=%s, tip “%s” (catches a commit without its note)', (_case, over, label, off, tip) => {
    render(body(over));
    const primary = screen.getByRole('button', { name: label });
    expect(primary.getAttribute('aria-disabled') ?? 'false').toBe(off);
    expect(primary.getAttribute('title')).toBe(tip);
  });

  it('退回去改 opens 哪里不对; 退回重做 waits for a reason, then sends once (catches a rework with no reason)', async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    function Harness() {
      const [rework, setRework] = useState({ open: false, reason: '' });
      return body({ rework, onReworkStart: () => setRework({ open: true, reason: '' }), onReason: (reason) => setRework({ open: true, reason }), onReworkGo: onGo });
    }
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: '退回去改' }));
    const go = screen.getByRole('button', { name: '退回重做' });
    expect(go).toHaveAttribute('title', '先写哪里不对，才能退回重做');
    await user.click(go);
    expect(onGo).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '通过并提交' })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: '哪里不对' }), '漏了测试');
    await user.click(screen.getByRole('button', { name: '退回重做' }));
    expect(onGo).toHaveBeenCalledTimes(1);
  });

  it('a failed read shows why and 重试 reads again (截图审裁定乙 2)', async () => {
    const user = userEvent.setup();
    const onReadRetry = vi.fn();
    render(body({ facts: facts({ readFailed: true, readError: '读不到这一步的改动：busy', files: [] }), onReadRetry }));
    expect(screen.getByText('读不到这一步的改动：busy')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '提交说明' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(onReadRetry).toHaveBeenCalledTimes(1);
  });
});

describe('nodeReviewFactsOf (Main:4616-4685)', () => {
  type Review = NonNullable<DecideCard['nodeReview']>;
  const goals = [{ goalId: 'g1', name: '可靠性', ordinal: 1 }, { goalId: 'g2', name: '界面', ordinal: 2 }];
  const row: NonNullable<Review['row']> = {
    task: { taskId: 't1', title: '拆分', taskKind: 'work', requirementLevel: 'required', disposition: 'active', phase: 'done' },
    reduction: null, runs: [], review: null, pending: true,
    files: [{ path: 'src/a.ts', blob: 'b1', sharedWithGoalRefs: [{ projectId: 'p1', goalId: 'g2' }] }, { path: 'README.md', blob: 'b2', sharedWithGoalRefs: [] }],
    draft: { status: 'ready', text: '把 a 拆开', request: null, requestedAt: null, failureReason: null },
  };
  const review = (over: Partial<Review>): Review => ({
    row, error: null, loading: false, reducedAtText: '10-03 14:02', draftAtText: '14:05',
    files: [{ path: 'src/a.ts', state: 'uncommitted', lines: { added: 3, deleted: 1 } }, { path: 'README.md', state: 'clean' }], ...over,
  });

  it('a read row: the words, each file\'s change count and who else changes it, and what changed since the last send', () => {
    const got = nodeReviewFactsOf({ goalId: 'g1', nodeReviewNext: '写测试', nodeReview: review({}) }, goals, 'p1', [{ path: 'src/a.ts', blob: 'b0' }]);
    expect(got).toMatchObject({
      title: '「拆分」做完了，等你审', line: '10-03 14:02 做完，改动 2 个文件；平台只提交下面这 2 个文件，不推送', path: '拆分',
      allClean: false, readFailed: false, readError: '', changed: true, draft: '把 a 拆开',
      noteLabel: '提交说明 · 秘书 14:05 写的，可以改', next: '还有「写测试」等你审……审完这个就轮到它',
      taskRef: { projectId: 'p1', goalId: 'g1', taskId: 't1' },
    });
    expect(got.files.map((file) => [file.name, file.dir, file.lines, file.note, file.changed])).toEqual([
      ['a.ts', 'src', '+3 −1', '目标 2 也在改', true], ['README.md', '', '和最近一次提交一样', '', true]]);
  });

  it.each([
    ['still on its way', { row: null, loading: true }, '正在读这一步的改动…', ''],
    ['failed', { row: null, error: 'busy' }, '', '读不到这一步的改动：busy'],
    ['nothing waits', { row: null }, '', '这一步已经不在等你审了，重读一下。'],
  ])('no row (%s): line “%s”, error “%s”, and the Goal\'s number in the title', (_case, over, line, readError) => {
    const got = nodeReviewFactsOf({ goalId: 'g1', nodeReview: review(over) }, goals, 'p1', null);
    expect(got).toMatchObject({ title: '目标 1 有一步做完了，等你审', line, readError, readFailed: true, path: '可靠性', taskRef: null });
  });
});
