/**
 * NR-U 节点审核界面（`nru-work.md` §7 U1–U7、U11、U12；lead 裁定 `w2-lead-rulings.md` “NR-U” 第 4、9 条）：
 * 主对话底部的卡、通过并提交 / 认可 / 退回重做、主对话回执、改档后的卡片、一目标一张卡、读失败、草稿 ready。
 * 世界用真 Host（`openDNRPendingNode`、`openDNRWorld` 加 NR-B 的 `startNRBNode`/`acrossTheSwitch`）；
 * 页面走 `bootE3N` 的真实转发，只读假 DOM 与请求记录，不读库、不手造记录。
 *
 * 今天的红：生产代码还没有（NR-U 的另一半在别树施工），所以每格都在“卡里没有节点审核正文”处红；每格开头
 * 写明红在哪一句。GREEN 与具名变异要等生产落地后由合并方按每格的注释演示；本树不改 src，不能在这里改坏。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { bootE3N, count, quietPage, sysLines, textOf, waitFor } from './helpers/E3N-page.js';
import { click } from './helpers/E3N-interact.js';
import { callsOf, card, cardButton, cardPos, cardTitle, openFromGoalBar, writeOf } from './helpers/E3D-page.js';
import { findClass, findElement } from './helpers/boot-page.js';
import { nruBoxes, nruCardPath, nruFileRows, nruReasonBox, nruSysSentences, nruType } from './helpers/NRU-page.js';
import { createFile, dnrLine, gitOut, headCount, NRB_TICK, nrbRow, openDNRPendingNode, openDNRWorld,
  startNRBNode, acrossTheSwitch, type DNRWorld } from '../helpers/S7D2-DNR-node-world.js';
import { setS7AAutonomy } from '../helpers/S7A-fixture.js';
import { plain } from '../helpers/AG2b-collaboration-fixture.js';
import { S6A_SCOPE } from '../helpers/S6A-request-fixture.js';
import { startGoalDriver } from '../helpers/DRV-fixture.js';
import { waitFor as waitForRow } from '../scenarios/harness.js';

const SLOW = 240_000;
const worlds: DNRWorld[] = [];
afterEach(async () => { for (const w of worlds.splice(0)) await w.close().catch(() => undefined); });

/** Main on the Goal's own view (`?goal=`), its first reads and the stream-open reread landed. */
async function openMain(w: DNRWorld): Promise<Awaited<ReturnType<typeof bootE3N>>> {
  const opened = await bootE3N(w.world, 'Main', { search: '?goal=' + w.goal.goalId });
  await quietPage(opened.log);
  return opened;
}

describe('NR-U U1–U7 主对话的节点审核卡', () => {
  it('U1 the Goal bar 需要你决定 1 opens the node card with its title, one file row and +1, and no composer', async () => {
    /* 今天红：卡片标题是通用卡的（`dc-title` 不是「…」做完了，等你审），也没有 `.frow` 文件行；
       具名变异：去掉 `src/web/view-model/decide.ts` 的 `view.nodeReview` 正文，本格标题红。 */
    const w = await openDNRPendingNode('nru1');
    worlds.push(w);
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      expect(cardTitle(page.root)).toBe('「Independent work nru1-a」做完了，等你审');
      /* lead 11-29（w2-shot-rulings 乙组第 7 条）：文件行照右栏写“文件名 目录”，整条路径是行的悬停字。 */
      expect(nruFileRows(page.root).map((row) => row.getAttribute('title'))).toEqual(['src/module.ts']);
      const rows = nruFileRows(page.root).map((row) => textOf(row)).join('\n');
      expect(rows).toContain('module.tssrc');
      expect(rows).toContain('+1');
      expect(findElement(page.root, (element) => element.getAttribute('id') === 'composer-input')).toBeUndefined();
      expect(count(log, 'decisions/card')).toBe(0);
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U2 DRAFT goes out as one commit with the row files and its two pins; the card closes and the receipt stays', async () => {
    /* 今天红：卡里没有说明框，也没有“通过并提交”按钮，本格在 `cardButton` 前就红；
       具名变异：把发出的 `reviewed` 改成 `[]`，本格的 `reviewed` 断言红。 */
    const w = await openDNRPendingNode('nru2');
    worlds.push(w);
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      const boxes = nruBoxes(page.root);
      expect(boxes.length).toBeGreaterThan(0);
      nruType(boxes[0]!, 'DRAFT');
      const submit = cardButton(page.root, '通过并提交');
      expect(submit).toBeDefined();
      click(submit!);
      await waitFor(() => count(log, 'nodes/commit') === 1);
      const sent = writeOf(callsOf(log, 'nodes/commit')[0]!);
      expect(sent.input.decision).toBe('commit');
      expect(sent.input.message).toBe('DRAFT');
      expect(sent.input.reviewed).toEqual((await nrbRow(w, 'nru2-a')).files.map(({ path, blob }) => ({ path, blob })));
      expect(sent.meta.expected).toHaveLength(2);
      await waitFor(() => card(page.root) === undefined);
      await waitFor(() => nruSysSentences(page.root).some((line) =>
        line.startsWith('已提交「Independent work nru2-a」：1 个文件，提交 ') && line.endsWith('，没有推送')));
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U3 a clean working tree turns the main action into 认可, which sends acknowledge with message null', async () => {
    /* 今天红：卡里没有“认可”按钮（通用卡只有答复动作），本格在 `cardButton(page.root,'认可')` 红；
       具名变异：把 `decision:'acknowledge'` 发成 `'commit'`，本格 `decision` 断言红。 */
    const w = await openDNRPendingNode('nru3');
    worlds.push(w);
    gitOut(w, 'checkout', '--', 'src/module.ts');
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      const acknowledge = cardButton(page.root, '认可');
      expect(acknowledge).toBeDefined();
      expect(cardButton(page.root, '在 Diff 里看')).toBeUndefined();
      click(acknowledge!);
      await waitFor(() => count(log, 'nodes/commit') === 1);
      const sent = writeOf(callsOf(log, 'nodes/commit')[0]!);
      expect(sent.input.decision).toBe('acknowledge');
      expect(sent.input.message).toBeNull();
      /* lead 11-29（w2-shot-rulings 乙组第 8 条，改 w2-lead-rulings“NR-U”第 4 条）：认可没有新提交，
         回执写“已认可「…」：n 个文件和最近一次提交一样，不用再提交”。 */
      await waitFor(() => nruSysSentences(page.root).includes(
        '已认可「Independent work nru3-a」：1 个文件和最近一次提交一样，不用再提交'));
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U4 退回去改 sends the reason, leaves no commit and writes the exact return receipt', async () => {
    /* 今天红：卡里没有“退回去改”的展开，也没有“哪里不对”框，本格在 `cardButton(page.root,'退回去改')` 红；
       具名变异：把 `reason` 截成前两个字，本格 `reason` 断言红。 */
    const w = await openDNRPendingNode('nru4');
    worlds.push(w);
    const before = headCount(w);
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      const open = cardButton(page.root, '退回去改');
      expect(open).toBeDefined();
      click(open!);
      await waitFor(() => nruReasonBox(page.root) !== undefined);
      nruType(nruReasonBox(page.root)!, '这里不对');
      const rework = cardButton(page.root, '退回重做');
      expect(rework).toBeDefined();
      click(rework!);
      await waitFor(() => count(log, 'nodes/rework') === 1);
      const sent = writeOf(callsOf(log, 'nodes/rework')[0]!);
      expect(sent.input.reason).toBe('这里不对');
      expect((sent.input.taskRef as { taskId?: string }).taskId).toBe('nru4-a');
      expect(sent.meta.expected).toHaveLength(2);
      await waitFor(() => card(page.root) === undefined);
      await waitFor(() => sysLines(page.root).some((line) =>
        line.includes('已退回「Independent work nru4-a」重做：这里不对。这次的改动留在工作区。')));
      expect(headCount(w)).toBe(before);
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U5 the commit receipt is on the main conversation again after closing and reopening the page', async () => {
    /* 今天红：页面不画 `data.receipts`，重开后主对话没有这一行；
       具名变异：删掉 `receiptRowsOf` 的 join，本格重开后的回执行红。 */
    const w = await openDNRPendingNode('nru5');
    worlds.push(w);
    const first = await openMain(w);
    try {
      await openFromGoalBar(first.page, 1);
      await quietPage(first.log);
      const box = nruBoxes(first.page.root)[0];
      expect(box).toBeDefined();
      nruType(box!, 'DRAFT');
      const submit = cardButton(first.page.root, '通过并提交');
      expect(submit).toBeDefined();
      click(submit!);
      await waitFor(() => count(first.log, 'nodes/commit') === 1);
      await waitFor(() => nruSysSentences(first.page.root).some((line) =>
        line.startsWith('已提交「Independent work nru5-a」')));
    } finally {
      await first.page.restore();
    }
    const second = await openMain(w);
    try {
      expect(nruSysSentences(second.page.root).some((line) =>
        line.startsWith('已提交「Independent work nru5-a」：1 个文件，提交 ') && line.endsWith('，没有推送')))
        .toBe(true);
    } finally {
      await second.page.restore();
    }
  }, SLOW);

  it('U6 after the switch only the node finished afterwards is on the card; 2-5 keeps the earlier one out', async () => {
    /* 今天红：卡里没有 `goals/delivery` 的待审行正文，标题不是 b 的；目标计数今天已是 1（队列的 counts）。
       具名变异：把 `facts.reducedAt` 换成 `facts.startedAt`，b 的 startedAt 也在切档前，本格会错误地排除 b → 红。 */
    const w = await openDNRWorld({ label: 'nru6', autonomy: 'after_plan_confirmation',
      taskIds: ['nru6-a', 'nru6-b'] });
    worlds.push(w);
    const a = await startNRBNode(w, await dnrLine(w, 'nru6-a-line', ['nru6-a']), 'nru6-a',
      [createFile('nru6-a-edit', 'src/nru6-a.ts', 'export const nru6_a = 1;\n')]);
    const b = await startNRBNode(w, await dnrLine(w, 'nru6-b-line', ['nru6-b']), 'nru6-b',
      [createFile('nru6-b-edit', 'src/nru6-b.ts', 'export const nru6_b = 1;\n')]);
    await a.finish();
    w.world.clock.advance(NRB_TICK);
    await setS7AAutonomy(w.world, w.goal, 'every_step');
    w.world.clock.advance(NRB_TICK);
    await b.finish();
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      expect(cardTitle(page.root)).toBe('「Independent work nru6-b」做完了，等你审');
      /* lead 11-29（w2-shot-rulings 乙组第 7 条）：文件行写“文件名 目录”，整条路径在行的悬停字里。 */
      const rows = nruFileRows(page.root).map((row) => row.getAttribute('title'));
      expect(rows).toContain('src/nru6-b.ts');
      expect(rows).not.toContain('src/nru6-a.ts');
      expect(textOf(findClass(page.root, 'gb-decide'))).toContain('1');
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U7 one Goal keeps one card: an empty pos, the next node sentence, and the second node after the first commit', async () => {
    /* 今天红：卡里没有“还有「…」等你审”一句，提交后也不会换到 b；
       具名变异：取 pending 只取第一行、不换下一个，本格提交后的 b 标题红。 */
    const w = await openDNRWorld({ label: 'nru7', autonomy: 'after_plan_confirmation',
      taskIds: ['nru7-a', 'nru7-b'] });
    worlds.push(w);
    await acrossTheSwitch(w, [{ taskId: 'nru7-a', path: 'src/nru7-a.ts' },
      { taskId: 'nru7-b', path: 'src/nru7-b.ts' }]);
    const { page, log } = await openMain(w);
    try {
      await openFromGoalBar(page, 1);
      await quietPage(log);
      expect(cardPos(page.root)).toBe('');
      expect(textOf(card(page.root))).toContain('还有「Independent work nru7-b」等你审');
      nruType(nruBoxes(page.root)[0]!, 'DRAFT');
      click(cardButton(page.root, '通过并提交')!);
      await waitFor(() => count(log, 'nodes/commit') === 1);
      await waitFor(() => cardTitle(page.root) === '「Independent work nru7-b」做完了，等你审');
      expect(textOf(findClass(page.root, 'gb-decide'))).toContain('1');
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U11 a failed goals/delivery read says 读不到这一步的改动 and leaves both review actions disabled', async () => {
    /* 今天红：没有节点审核正文，也没有“读不到这一步的改动”和“重试”；
       具名变异：把读失败折成空卡（不写 error），本格红字断言红。 */
    const w = await openDNRPendingNode('nru11');
    worlds.push(w);
    const { page, log } = await bootE3N(w.world, 'Main',
      { search: '?goal=' + w.goal.goalId, unavailableOnce: 'goals/delivery' });
    try {
      await quietPage(log);
      await openFromGoalBar(page, 1);
      await quietPage(log);
      /* 卡头路径是目标名（§7 U11）：左栏的目标名“目标 1 · …”，冻结原型里目标级卡的卡头也这样拼
         （`docs/ui-reference/workbench-2026-10/Main.dc.html` 的 q2 “目标 2 · 工作台界面改版”）。 */
      expect(nruCardPath(page.root)).toBe('目标 1 · S6A goal one');
      expect(cardTitle(page.root)).toBe('目标 1 有一步做完了，等你审');
      expect(textOf(card(page.root))).toContain('读不到这一步的改动');
      expect(cardButton(page.root, '通过并提交')?.getAttribute('aria-disabled')).toBe('true');
      expect(cardButton(page.root, '退回去改')?.getAttribute('aria-disabled')).toBe('true');
      expect(cardButton(page.root, '重试')).toBeDefined();
    } finally {
      await page.restore();
    }
  }, SLOW);

  it('U12 a ready secretary draft is the box value, marked 秘书, editable, with no 请秘书重写 button', async () => {
    /* 今天红：卡里没有草稿框，本格 `nruBoxes(...)[0].value` 红；
       具名变异：不把 `draft` 传进 `view.nodeReview`，说明框为空，本格的 `DRAFT` 红。 */
    const taskId = 'nru12-a';
    const w = await openDNRWorld({ label: 'nru12', autonomy: 'every_step', taskIds: [taskId] });
    worlds.push(w);
    try {
      w.world.clock.advance(NRB_TICK);
      await w.world.createSecretary('nru12-secretary');
      w.world.scriptReplies([{ kind: 'text', text: 'DRAFT' }]);
      const line = await dnrLine(w, 'nru12-line', [taskId]);
      await w.world.scripted.script(line, [{ kind: 'calls', calls: [
        createFile('nru12-a-edit', 'src/nru12-a.ts', 'export const nru12_a = 1;\n')] },
      { kind: 'text', text: 'NRB nru12-a done' }]);
      await startGoalDriver(w.world, w.goal, 'nru12');
      await waitForRow(() => nrbRow(w, taskId), (row) => row.draft?.status === 'ready', 'N-2a 的 ready 草稿');
      const { page, log } = await openMain(w);
      try {
        await openFromGoalBar(page, 1);
        await quietPage(log);
        const box = nruBoxes(page.root)[0];
        expect(box).toBeDefined();
        expect(box!.value).toBe('DRAFT');
        expect(textOf(card(page.root))).toContain('秘书');
        expect(box!.disabled).toBe(false);
        expect(box!.getAttribute('readonly')).toBeNull();
        expect(cardButton(page.root, '请秘书重写')).toBeUndefined();
      } finally {
        await page.restore();
      }
    } finally {
      await w.world.post('workflow/driver-stop', plain(S6A_SCOPE, { goalRef: w.goal })).catch(() => undefined);
    }
  }, SLOW);
});
