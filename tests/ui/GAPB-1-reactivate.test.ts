import { afterAll, describe, expect, it } from 'vitest';
import { findClass } from './helpers/boot-page.js';
import type { FakeElement } from './helpers/dom.js';
import {
  bootE3N, callsTo, countRoute, hasClass, lineHeadTitle, type PageLog,
} from './helpers/E3N-page.js';
import { openW2 } from './helpers/E3N-world.js';
import {
  buttonText, callsOf, memberSearch, metaOf, press, railRowOf, settle, worldSlot,
} from './helpers/E3M-world.js';
import { archivedName, archivedRows, archivedToggle } from './helpers/E3M-member-rail.js';
import { composerNote } from './helpers/GAPB-quote.js';
import { asRecord } from '../../src/web/view-model/values.js';
import { plain } from '../helpers/AG2b-collaboration-fixture.js';
import { S6A_SCOPE } from '../helpers/S6A-request-fixture.js';

/**
 * GAPB-1 (B1): reactivating an archived line from the Member page. W2 is the
 * real Host world with one archived executor line. Expected words are the
 * book's literals; the archived count is hand-computed (W2 has exactly one).
 */

const slot = worldSlot();
afterAll(async () => { await slot.close(); }, 180_000);

type W2 = Awaited<ReturnType<typeof openW2>>;
const w2 = (key: string): Promise<W2> => slot.use(key, () => openW2(), (opened) => opened.world.close());

const ACTS = 'lv-acts';

/** The rail's 已归档 expansion, then the one archived row (`e3n-archived`), the way the archived-line row opens it. */
async function openArchivedLine(root: FakeElement, log: PageLog): Promise<void> {
  expect(archivedName(root)).toBe('已归档 1');
  press(archivedToggle(root), '已归档');
  await settle(() => archivedRows(root).length === 1 && countRoute(log, 'lines/archived') > 0);
  press(archivedRows(root)[0], 'the archived line row');
  await settle(() => lineHeadTitle(root) === '执行者' && findClass(root, ACTS) !== undefined);
}

const boot = (w: W2, options: Parameters<typeof bootE3N>[2] = {}) =>
  bootE3N(w.world, 'Member', { search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true, ...options });

describe('GAPB-1 reactivating an archived line', () => {
  it('B1-1 重新启用 reads the Session once and writes one reactivation with that record version', async () => {
    /* 今天红：`.lv-acts` 还没有“重新启用”，press 在这里找不到按钮；Astra 落按钮和 sessions/reactivate 后，
       这一格才会走到读一次、写一次、线回左栏。 */
    const w = await w2('W2-reactivate');
    const { page, log } = await boot(w);
    try {
      await openArchivedLine(page.root, log);
      press(buttonText(findClass(page.root, ACTS), '重新启用'), '重新启用');
      await settle(() => callsTo(log, 'sessions/reactivate').some((call) => call.reply !== undefined), 10_000);
      const reads = callsOf(log, 'sessions/read');
      expect(reads).toHaveLength(1);
      expect(reads[0]!.input).toEqual(w.archived.ref);
      const written = callsTo(log, 'sessions/reactivate');
      expect(written).toHaveLength(1);
      expect(written[0]!.input).toEqual({ sessionRef: w.archived.ref, reason: '在工作线页面重新启用' });
      /* 具名改坏: 页面不读 `sessions/read`、把 `meta.expected` 写成 1；本行的版本断言红。 */
      const record = asRecord(asRecord(asRecord(reads[0]!.reply)['value'])['record']);
      expect(metaOf(written[0]).expected).toEqual([{ ref: record['ref'], revision: record['revision'] }]);
      await settle(() => archivedName(page.root) === '没有已归档的工作线');
      /* 具名改坏: 成功后不 `refresh.reread()`；已归档计数停在“已归档 1”，本行红。 */
      expect(archivedName(page.root)).toBe('没有已归档的工作线');
      expect(await railRowOf(page.root, w.world, w.archived.ref)).toBeDefined();
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('B1-2 a double click sends one request and the button is grey while it is in flight', async () => {
    /* 今天红：没有“重新启用”按钮；Astra 的 `lineWrites`/`mBusy` 落地后，第二次点击不会发第二次读或写。 */
    const w = await w2('W2-inflight');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    /* `before` runs ahead of the page log, so a held write is not in `log` yet: count what the page sends here. */
    let sent = 0;
    const { page, log } = await boot(w, {
      before: { 'sessions/reactivate': async () => { sent += 1; if (sent === 1) await gate; } },
    });
    try {
      await openArchivedLine(page.root, log);
      const button = (): FakeElement | undefined => buttonText(findClass(page.root, ACTS), '重新启用');
      press(button(), '重新启用');
      press(button(), '重新启用');
      await settle(() => sent === 1, 5_000);
      await settle(() => button()?.getAttribute('aria-disabled') === 'true');
      /* 具名改坏: 在途按钮不接 `mBusy`；第二次点击会再发一次，本行的两个 1 红。 */
      expect(sent).toBe(1);
      expect(callsOf(log, 'sessions/read')).toHaveLength(1);
      expect(hasClass(button()!, 'is-off')).toBe(true);
      expect(button()!.getAttribute('aria-disabled')).toBe('true');
      release();
      await settle(() => callsTo(log, 'sessions/reactivate').some((call) => call.reply !== undefined), 10_000);
      await settle(() => archivedRows(page.root).length === 0);
      expect(sent).toBe(1);
      expect(callsTo(log, 'sessions/reactivate')).toHaveLength(1);
    } finally {
      release();
      await page.restore();
    }
  }, 180_000);

  it('B1-3 at the executor open cap the failure line is the capacity sentence and the line stays archived', async () => {
    /* 今天红：没有“重新启用”，也还没有 `reactivateWriteTextOf` 的 capacity 句；Astra 落地后这次写会回 capacity。 */
    const w = await w2('W2-cap');
    const limits = asRecord(asRecord((await w.world.post('projects/role-limits',
      plain(S6A_SCOPE, { projectRef: { projectId: S6A_SCOPE.projectId } }))).body)['value']);
    /* W2 现有的活跃执行者正好一条（`e3n-work`；`e3n-archived` 已归档），上限设成 1。 */
    const set = await w.world.post('projects/role-limits/set', plain(S6A_SCOPE, {
      commandId: 'gapb1-cap', expectedRevision: limits['revision'], open: { executor: 1 },
    }));
    expect(asRecord(set.body)['status']).toBe('committed');
    const { page, log } = await boot(w);
    try {
      await openArchivedLine(page.root, log);
      press(buttonText(findClass(page.root, ACTS), '重新启用'), '重新启用');
      await settle(() => callsTo(log, 'sessions/reactivate').some((call) => call.reply !== undefined), 10_000);
      expect(asRecord(callsTo(log, 'sessions/reactivate')[0]!.reply)['code']).toBe('capacity');
      /* 具名改坏: capacity 走通用 `writeTextOf`；本行的“执行者工作线已到上限…”红。 */
      await settle(() => composerNote(page) === '执行者工作线已到上限。先归档一条，或到设置里调高上限。');
      expect(composerNote(page)).toBe('执行者工作线已到上限。先归档一条，或到设置里调高上限。');
      expect(archivedRows(page.root)).toHaveLength(1);
      expect(archivedName(page.root)).toBe('已归档 1');
      expect(await railRowOf(page.root, w.world, w.archived.ref)).toBeUndefined();
    } finally {
      await page.restore();
    }
  }, 180_000);

  it.each([
    { code: 'invalid', sentence: '这条线已经回到活跃的工作线里。', rereads: true },
    { code: 'revision_conflict', sentence: '这条工作线的版本已变化，请重读后再试。', rereads: false },
  ])('B1-4 a rejected reactivation ($code) writes its sentence and the line does not move', async ({ code, sentence, rereads }) => {
    /* 今天红：没有“重新启用”按钮；Astra 落地后 invalid 另写一句并重读，revision_conflict 走 `writeTextOf`。 */
    const w = await w2(`W2-reject-${code}`);
    const { page, log } = await boot(w, {
      rejectOnce: { route: 'sessions/reactivate', code, reason: `GAPB-1: a ${code} reactivation` },
    });
    try {
      await openArchivedLine(page.root, log);
      const lists = countRoute(log, 'lines/list');
      press(buttonText(findClass(page.root, ACTS), '重新启用'), '重新启用');
      await settle(() => composerNote(page) === sentence, 10_000);
      /* 具名改坏: invalid 不 `refresh.reread()`，或 revision_conflict 也重读；本行的次数红。 */
      if (rereads) await settle(() => countRoute(log, 'lines/list') === lists + 1);
      expect(composerNote(page)).toBe(sentence);
      expect(countRoute(log, 'lines/list')).toBe(lists + (rereads ? 1 : 0));
      expect(archivedRows(page.root)).toHaveLength(1);
      expect(archivedName(page.root)).toBe('已归档 1');
      expect(await railRowOf(page.root, w.world, w.archived.ref)).toBeUndefined();
    } finally {
      await page.restore();
    }
  }, 180_000);
});
