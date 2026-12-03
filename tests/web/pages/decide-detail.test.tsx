/**
 * The decision card's 详情 (polish 121-178 第 4 包) on the Decide scene: in the pane's 详情 tab while the panes are
 * beside the page, in the card when the right panel is hidden; its sections; a failed check's command in `Code`, apart
 * from its range, in the step forms too.
 */
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cardButton, openDecide, type Extra } from './decide-scene.js';

const codeIn = (box: Element) => [...box.querySelectorAll('.code-box code')].map((code) => code.textContent);
/** The scene's stop cards stopped at the automatic rework cap: they offer 添加修复任务. */
const atCap = { 'tasks/query': (_: unknown, reply: unknown) => JSON.parse(JSON.stringify(reply).replaceAll('no_new_basis', 'auto_rework_cap_reached')) };
const row = (text: string, index = 0) => [...document.querySelectorAll<HTMLElement>('.dq .row')].filter((each) => each.textContent?.includes(text))[index]!;
const tab = (name: string) => screen.getByRole('tab', { name });
const paneDetail = () => screen.getByRole('region', { name: '决定卡详情' });
const section = (box: Element, name: string) => box.querySelector(`section[aria-label="${name}"]`)!;
const cell = (box: Element, k: string) => within(box as HTMLElement).getAllByText(k, { selector: 'dt' })[0]!.nextElementSibling!;
const inCard = () => within(document.querySelector('section.decision') as HTMLElement);

afterEach(() => window.localStorage.clear());

describe('a failed check’s command apart from its range (C-X1, P2b 1)', () => {
  it('添加修复任务 names each box by its command; the command is in Code, the range words beside the box', async () => {
    const { user } = await openDecide('/decide', atCap);
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(row('ag2b-work', 1));
    await user.click(cardButton('添加修复任务'));
    const box = screen.getByRole('checkbox', { name: 'false · 全部任务' }).closest('.dc-check-row') as HTMLElement;
    expect([box.querySelector('label')!.textContent, codeIn(box)]).toEqual(['全部任务', ['false']]);
  });
});

/** The live candidate asked for by request 1, its changes from the current plan, four review findings, a Goal with 完成标准. */
const candidate: Extra = {
  'decisions/queue': (_, reply) => {
    const out = structuredClone(reply) as { value: { waitingAnswer: Array<{ candidateStatus?: string; requestRef: unknown }> } };
    for (const card of out.value.waitingAnswer) if (card.candidateStatus === 'candidate') card.requestRef = { aggregateType: 'QueryJob', queryJobId: 'req-1' };
    return out;
  },
  'plans/request-candidate': () => ({ status: 'ready', value: { head: null, status: 'candidate', impact: { marks: [
    { taskId: 'report-check', change: 'changed', after: { task: { title: '核对报告目录' } } },
    { taskId: 'old-check', change: 'cancelled', after: { task: { title: '旧的检查' } } }] } } }),
  'decisions/candidate-card': (_, reply) => {
    const out = structuredClone(reply) as { value: Record<string, unknown> };
    out.value.exactReview = { status: 'ready', value: { status: 'decided', verdict: 'revise',
      findings: ['一', '二', '三', '四'].map((text) => ({ taskId: 'report-check', text })) } };
    return out;
  },
  'goals/list': (_, reply) => JSON.parse(JSON.stringify(reply).replace('"objective":"S6A goal one"', '"objective":"S6A goal one\\n\\n完成标准：\\n- 报告写进 `reports/`"')),
};

describe('the 详情 in the pane (3a-6, user 12-03: A)', () => {
  it('opening a card turns the pane to 详情, the card keeps no 详情 of its own, and 任务图 still selects the card’s task', async () => {
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(tab('任务图'));
    await user.click(row('ag2b-work', 1));
    expect(tab('详情')).toHaveAttribute('aria-selected', 'true');
    expect(inCard().queryByRole('button', { name: '详情' })).toBeNull();
    const failed = cell(section(paneDetail(), '检查'), '没过');
    expect([failed.firstChild?.textContent, codeIn(failed)]).toEqual(['全部任务', ['false']]);
    await user.click(tab('任务图'));
    expect(await screen.findByRole('region', { name: '节点详情' })).toHaveTextContent('ag2b-work');
  });

  it('a plan candidate: 变化 says what changes in the current plan, 检查 has its command, 原文 the Goal’s whole text as Markdown', async () => {
    const { user } = await openDecide('/decide', candidate);
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(row('改计划'));
    const detail = await screen.findByRole('region', { name: '决定卡详情' });
    await within(detail).findByText('改动');
    expect([...detail.querySelectorAll('section.dc-sec')].map((each) => each.getAttribute('aria-label'))).toEqual(['变化', '理由', '检查', '审阅意见', '原文']);
    expect([...cell(section(detail, '变化'), '改动').querySelectorAll('li')].map((li) => li.textContent)).toEqual(['改了「核对报告目录」', '去掉「旧的检查」']);
    expect(codeIn(cell(section(detail, '检查'), '会装上的检查'))).toEqual(['npm run check:reports']);
    const goal = cell(section(detail, '原文'), '目标');
    expect([goal.querySelector('li')?.textContent, goal.querySelector('li code')?.textContent]).toEqual(['报告写进 reports/', 'reports/']);
  });

  it('with the right panel hidden the 详情 opens in the card, in its sections, and the pane has no 详情 tab', async () => {
    window.localStorage.setItem('workbench.panel', 'hidden');
    const { user } = await openDecide();
    await screen.findByRole('group', { name: '要决定' }, { timeout: 5000 });
    await user.click(inCard().getByRole('button', { name: '详情' }));
    const failed = cell(section(inCard().getByRole('group', { name: '详情' }), '检查'), '没过');
    expect([failed.firstChild?.textContent, codeIn(failed)]).toEqual(['全部任务', ['false']]);
    expect(screen.queryByRole('tab', { name: '详情' })).toBeNull();
  });

  it('wave-2 W5: the 详情 tab closed by its ×, the card offers a quiet 详情 that opens it again', async () => {
    const { user } = await openDecide();
    await user.click(await screen.findByRole('button', { name: '关闭 决定卡的详情' }));
    await user.click(inCard().getByRole('button', { name: '详情' }));
    expect([tab('详情').getAttribute('aria-selected'), inCard().queryByRole('button', { name: '详情' })]).toEqual(['true', null]);
  });
});
