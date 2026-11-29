import { afterAll, describe, expect, it } from 'vitest';
import { findClass } from './helpers/boot-page.js';
import type { FakeElement } from './helpers/dom.js';
import { bootE3N, callsTo, countRoute, hasClass, textOf, type PageLog } from './helpers/E3N-page.js';
import { click } from './helpers/E3N-interact.js';
import { openW1, submitRequest } from './helpers/E3N-world.js';
import {
  bootMemberAt, bootMemberOnHost, buttonText, callsOf, memberSearch, metaOf, openMemberW4, press, settle, worldSlot,
} from './helpers/E3M-world.js';
import { openS7BWorld, readS7BWaits, runS7BWait } from '../helpers/S7B-fixture.js';
import { ready } from '../helpers/S7A-fixture.js';
import { archivedName, archivedRows, archivedToggle, decision } from './helpers/E3M-member-rail.js';
import { composerNote } from './helpers/GAPB-quote.js';
import { asRecord } from '../../src/web/view-model/values.js';
import { AG2B_SCOPE, plain } from '../helpers/AG2b-collaboration-fixture.js';
import { S6A_SCOPE } from '../helpers/S6A-request-fixture.js';

/**
 * GAPB-2 (B2, G1a): archiving a line from the Member page. The page's own line
 * carries the one 归档 button; opening it reads `sessions/read` and
 * `sessions/facts` and the confirmation writes `sessions/archive-line`.
 * Expected words are the book's; task/wait targets are hand-copied from the
 * public `sessions/read`/`sessions/facts` answers.
 */

const slot = worldSlot();
afterAll(async () => { await slot.close(); }, 180_000);

type W1 = Awaited<ReturnType<typeof openW1>>;
const w1 = (key: string): Promise<W1> => slot.use(key, () => openW1(), (opened) => opened.world.close());

const archiveButton = (root: FakeElement): FakeElement | undefined => buttonText(findClass(root, 'mh-acts'), '归档');
const confirmArchive = (root: FakeElement): FakeElement | undefined => buttonText(decision(root), '归档');

async function openConfirmation(root: FakeElement): Promise<void> {
  await settle(() => archiveButton(root) !== undefined, 10_000);
  press(archiveButton(root), '归档');
  await settle(() => decision(root) !== undefined && confirmArchive(root) !== undefined, 10_000);
}

/** The one `archive-line` call, its input and the Session pin the confirmation read. */
function archiveCall(log: PageLog) {
  const calls = callsTo(log, 'sessions/archive-line');
  expect(calls).toHaveLength(1);
  return calls[0]!;
}

describe('GAPB-2 archiving a line', () => {
  it('B2-1 an idle line: one read and one facts read, then archive-line with no tasks and no wait', async () => {
    /* 今天红：`.mh-acts` 还没有“归档”和确认框；Astra 落地后点击读两样、确认写一条 archive-line。 */
    const w = await w1('W1-idle');
    const { page, log } = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true,
    });
    try {
      await settle(() => archiveButton(page.root) !== undefined, 10_000);
      const facts = callsOf(log, 'sessions/facts').length;
      press(archiveButton(page.root), '归档');
      await settle(() => decision(page.root) !== undefined && confirmArchive(page.root) !== undefined, 10_000);
      const reads = callsOf(log, 'sessions/read');
      /* 具名改坏: 打开确认框只读 `sessions/read`、不读 `sessions/facts`；本行的 facts 次数红。 */
      expect(reads).toHaveLength(1);
      expect(reads[0]!.input).toEqual(w.work.ref);
      expect(callsOf(log, 'sessions/facts')).toHaveLength(facts + 1);
      expect(callsOf(log, 'sessions/facts').at(-1)!.input).toEqual(w.work.ref);
      press(confirmArchive(page.root), '归档');
      await settle(() => callsTo(log, 'sessions/archive-line').some((call) => call.reply !== undefined), 10_000);
      const call = archiveCall(log);
      expect(call.input).toEqual({
        sessionRef: w.work.ref, reason: '在工作线页面归档', tasks: [], wait: null, confirmUnknownStopped: false,
      });
      /* 具名改坏: `meta.expected` 用页面首读的版本或不带版本；本行红。 */
      const record = asRecord(asRecord(asRecord(reads[0]!.reply)['value'])['record']);
      expect(metaOf(call).expected).toEqual([{ ref: record['ref'], revision: record['revision'] }]);
      const value = ready<Record<string, unknown>>(call.reply, 'sessions/archive-line');
      expect(value['state']).toBe('archived');
      await settle(() => archivedName(page.root) === '已归档 1');
      expect(archivedName(page.root)).toBe('已归档 1');
      press(archivedToggle(page.root), '已归档');
      await settle(() => archivedRows(page.root).length === 1);
      expect(archivedRows(page.root)).toHaveLength(1);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('B2-2 a paused line with one task: the card lists it with 放下 and the write drops that link', async () => {
    /* 今天红：没有归档按钮和确认框；Astra 落地后确认框列出任务，写口带 drop 的 target。 */
    const w4 = await slot.use('W4', () => openMemberW4(), (opened) => opened.h.dispose());
    const read = ready<Record<string, unknown>>(await w4.h.answer('sessions/read', plain(AG2B_SCOPE, w4.line)), 'sessions/read');
    const links: Array<Record<string, unknown>> = [];
    const rawLinks = read['links'];
    if (Array.isArray(rawLinks)) for (const entry of rawLinks) links.push(asRecord(entry));
    const taskLink = links.find((link) => asRecord(link['ref'])['relation'] === 'responsible' && link['until'] === null
      && asRecord(asRecord(link['ref'])['target'])['kind'] === 'task');
    expect(taskLink, 'the responsible task link').toBeDefined();
    const target = asRecord(asRecord(taskLink!['ref'])['target']);
    const booted = await bootMemberOnHost(w4.h, memberSearch('ag2b-goal', w4.line));
    try {
      await openConfirmation(booted.page.root);
      const card = decision(booted.page.root)!;
      expect(textOf(card)).toContain('Independent work ag2b-work');
      expect(textOf(card)).toContain('放下');
      const handOver = buttonText(card, '交给…');
      /* 具名改坏: “交给…”接上选线并绑定 click；本行的 title/零请求红。 */
      expect(handOver).toBeDefined();
      expect(handOver!.getAttribute('title')).toBe('还没接通');
      expect(hasClass(handOver!, 'is-off')).toBe(true);
      expect(handOver!.getAttribute('aria-disabled')).toBe('true');
      const calls = booted.log.calls.length;
      click(handOver!);
      expect(booted.log.calls.length).toBe(calls);
      press(confirmArchive(booted.page.root), '归档');
      await settle(() => callsTo(booted.log, 'sessions/archive-line').some((call) => call.reply !== undefined), 15_000);
      const call = archiveCall(booted.log);
      expect(call.input).toEqual({
        sessionRef: w4.line, reason: '在工作线页面归档',
        tasks: [{ target, disposition: { kind: 'drop' } }], wait: null, confirmUnknownStopped: false,
      });
      const record = asRecord(asRecord(asRecord(callsOf(booted.log, 'sessions/read')[0]!.reply)['value'])['record']);
      expect(metaOf(call).expected).toEqual([{ ref: record['ref'], revision: record['revision'] }]);
      /* 暂停在安全点的 Run 没有在飞的调用，投递 cancel 时进程内停下（RUN-23），任务未结束写异常锚，
         再放下责任并归档，所以回执是 archived。 */
      expect(ready<Record<string, unknown>>(call.reply, 'sessions/archive-line')['state']).toBe('archived');
      await settle(() => archivedName(booted.page.root) === '已归档 1');
      expect(archivedName(booted.page.root)).toBe('已归档 1');
    } finally {
      await booted.page.restore();
    }
  }, 240_000);

  it('B2-3 a waiting line: the card offers 取消等待 and the write cancels the facts’ wait', async () => {
    /* 今天红：归档按钮和确认框都不存在；Astra 落地后确认框有“取消等待”，写口带 facts.wait 的两个 ref。 */
    const { world, wait } = await slot.use('S7B-wait', async () => {
      const opened = await openS7BWorld({ backend: 'memory' });
      try {
        return { world: opened.world, wait: await runS7BWait(opened.world, { label: 'gapb2-wait' }) };
      } catch (error) {
        await opened.world.close().catch(() => undefined);
        throw error;
      }
    }, async (opened) => { await opened.world.close(); });
    const facts = await readS7BWaits(world, { session: wait.sender, messageRef: wait.message });
    expect(facts.wait, 'the open wait').not.toBeNull();
    const booted = await bootMemberAt(world, memberSearch(wait.goal.goalId, wait.sender.ref));
    try {
      await openConfirmation(booted.page.root);
      const card = decision(booted.page.root)!;
      expect(textOf(card)).toContain('取消等待');
      const forward = buttonText(card, '转给…');
      /* 具名改坏: “转给…”接上转发并绑定 click；本行的 title/零请求红。 */
      expect(forward).toBeDefined();
      expect(forward!.getAttribute('title')).toBe('还没接通');
      expect(hasClass(forward!, 'is-off')).toBe(true);
      const calls = booted.log.calls.length;
      click(forward!);
      expect(booted.log.calls.length).toBe(calls);
      press(confirmArchive(booted.page.root), '归档');
      await settle(() => callsTo(booted.log, 'sessions/archive-line').some((call) => call.reply !== undefined), 15_000);
      const call = archiveCall(booted.log);
      /* facts.wait 还带 task；写口的 wait 只有这三个键，形状不等。 */
      expect(asRecord(call.input)['wait']).toEqual({
        kind: 'cancel', runRef: facts.wait!.runRef, messageRef: facts.wait!.messageRef,
      });
      expect(call.input).toMatchObject({ sessionRef: wait.sender.ref, reason: '在工作线页面归档' });
      expect(ready<Record<string, unknown>>(call.reply, 'sessions/archive-line')['state']).toBe('archived');
    } finally {
      await booted.page.restore();
    }
  }, 240_000);

  it.each([
    { code: 'busy', reason: 'archive_unknown_confirmation_required: GAPB-2', sentence: '这次执行的结果未知，刷新后在确认框里确认它已停下。' },
    { code: 'busy', reason: 'archive_wait_disposal_required: GAPB-2', sentence: '它刚开始等回复，刷新后选怎么处理这个等待。' },
    { code: 'invalid', reason: 'archive_disposal_required: GAPB-2', sentence: '它手上又多了没做完的任务，刷新后再选。' },
    { code: 'revision_conflict', reason: 'GAPB-2: the line changed', sentence: '这条工作线的版本已变化，请重读后再试。' },
  ])('B2-5 an archive rejection ($reason) writes its sentence and the line does not move', async ({ code, reason, sentence }) => {
    /* 今天红：没有归档按钮；Astra 落地后这四种拒绝各写自己那句，线仍在活跃行里。 */
    const w = await w1('W1-rejects');
    const { page, log } = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true,
      rejectOnce: { route: 'sessions/archive-line', code, reason },
    });
    try {
      await settle(() => archiveButton(page.root) !== undefined, 10_000);
      const lists = countRoute(log, 'lines/list');
      await openConfirmation(page.root);
      press(confirmArchive(page.root), '归档');
      await settle(() => composerNote(page) === sentence, 15_000);
      /* 具名改坏: 四种拒绝都走通用 `writeTextOf`，或写失败后又重读一次；本行的句子和次数红。 */
      expect(composerNote(page)).toBe(sentence);
      expect(callsTo(log, 'sessions/archive-line')).toHaveLength(1);
      expect(countRoute(log, 'lines/list')).toBe(lists);
      const values = asRecord(asRecord((await w.world.post('lines/list', plain(S6A_SCOPE, { workspace: S6A_SCOPE }))).body)['value']);
      expect(asRecord(values['counts'])['archived']).toMatchObject({ status: 'exact', value: 0 });
      const rows = Array.isArray(values['rows']) ? values['rows'] : [];
      expect(rows.some((row: unknown) => asRecord(asRecord(row)['key'])['sessionId'] === w.work.ref.sessionId)).toBe(true);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('B2-6 a secretary line: the card promises the platform reassigns its requests and the request loses its owner', async () => {
    /* 今天红：秘书线作为自己的线打开时也没有归档按钮；Astra 落地后确认框是“等平台另派”，写口 tasks/wait 都空。 */
    const w = await w1('W1-secretary');
    const request = await submitRequest(w.world, {
      commandId: 'gapb2-secretary-request', text: 'GAPB-2: a request for the secretary',
    });
    const before = ready<Record<string, unknown>>((await w.world.post('requests/read', plain(S6A_SCOPE, {
      requestRoot: request.requestRoot,
    }))).body, 'requests/read');
    expect(before['owner']).toEqual(w.secretary.ref);
    const { page, log } = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.secretary.ref), mode: 'controlled', gate: true,
    });
    try {
      await openConfirmation(page.root);
      /* 具名改坏: 秘书线也画“放下”行；本行的“请求等平台另派一位秘书接手”红。 */
      expect(textOf(decision(page.root))).toContain('归档后，它没办完的请求等平台另派一位秘书接手。');
      press(confirmArchive(page.root), '归档');
      await settle(() => callsTo(log, 'sessions/archive-line').some((call) => call.reply !== undefined), 15_000);
      const call = archiveCall(log);
      expect(call.input).toEqual({
        sessionRef: w.secretary.ref, reason: '在工作线页面归档', tasks: [], wait: null, confirmUnknownStopped: false,
      });
      expect(ready<Record<string, unknown>>(call.reply, 'sessions/archive-line')['state']).toBe('archived');
      const after = ready<Record<string, unknown>>((await w.world.post('requests/read', plain(S6A_SCOPE, {
        requestRoot: request.requestRoot,
      }))).body, 'requests/read');
      /* owner_archived 让请求回到等平台另派：owner 为空，不是这条已归档的线。 */
      expect(after['owner']).toBeNull();
      expect(after['ownerState']).toBe('owner_archived');
    } finally {
      await page.restore();
    }
  }, 240_000);
});
