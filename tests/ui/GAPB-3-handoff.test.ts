import { afterAll, describe, expect, it } from 'vitest';
import { findClass } from './helpers/boot-page.js';
import type { FakeElement } from './helpers/dom.js';
import { bootE3N, callsTo, lineHeadTitle, lineRows, textOf } from './helpers/E3N-page.js';
import { openW1 } from './helpers/E3N-world.js';
import {
  buttonText, memberSearch, press, railRowOf, settle, UUID_V4, worldSlot,
} from './helpers/E3M-world.js';
import { archivedName, archivedRows, archivedToggle, decision } from './helpers/E3M-member-rail.js';
import { composerNote } from './helpers/GAPB-quote.js';
import { asRecord } from '../../src/web/view-model/values.js';
import { ready } from '../helpers/S7A-fixture.js';
import { plain } from '../helpers/AG2b-collaboration-fixture.js';
import { S6A_SCOPE } from '../helpers/S6A-request-fixture.js';

/**
 * GAPB-3 (B3): handing a secretary line to a new secretary. W1 has one active
 * secretary line and one executor line; the handoff route opens exactly one
 * successor and archives the source.
 */

const slot = worldSlot();
afterAll(async () => { await slot.close(); }, 180_000);

type W1 = Awaited<ReturnType<typeof openW1>>;
const w1 = (key: string): Promise<W1> => slot.use(key, () => openW1(), (opened) => opened.world.close());

const handoffButton = (root: FakeElement): FakeElement | undefined => buttonText(findClass(root, 'lv-acts'), '换手');

/** The rail row of `key`, opened and settled on its line view. */
async function openMemberLine(root: FakeElement, world: W1['world'], key: Parameters<typeof railRowOf>[2]): Promise<void> {
  press(await railRowOf(root, world, key), 'the line row');
  await settle(() => findClass(root, 'lv-acts') !== undefined, 10_000);
}

async function openHandoff(root: FakeElement): Promise<void> {
  await settle(() => handoffButton(root) !== undefined, 10_000);
  press(handoffButton(root), '换手');
  await settle(() => decision(root) !== undefined && buttonText(decision(root), '换手') !== undefined, 10_000);
}

async function activeLines(world: W1['world']): Promise<Record<string, unknown>[]> {
  const list = asRecord(asRecord((await world.post('lines/list', plain(S6A_SCOPE, { workspace: S6A_SCOPE }))).body)['value']);
  return (Array.isArray(list['rows']) ? list['rows'] : []).map(asRecord);
}

/** The first archived page as the page reads it: page one carries no `cursor` (the route refuses `cursor: null`). */
async function archivedLines(world: W1['world']): Promise<Record<string, unknown>[]> {
  const page = ready<Record<string, unknown>>((await world.post('lines/archived', plain(S6A_SCOPE, {
    workspace: S6A_SCOPE, page: { limit: 100 },
  }))).body, 'lines/archived');
  return (Array.isArray(page['rows']) ? page['rows'] : []).map(asRecord);
}

const secretaryRows = (rows: Record<string, unknown>[]): Record<string, unknown>[] =>
  rows.filter((row) => row['duty'] === 'secretary');
const sessionKeyOfRow = (row: Record<string, unknown>): unknown => asRecord(row['key']);

describe('GAPB-3 handing a secretary line to a new secretary', () => {
  it('B3-1 one handoff names the line, the one successor replaces it and the source moves to 已归档', async () => {
    /* 今天红：`.lv-acts` 还没有“换手”，选线后找不到按钮；Astra 落地后写一条 handoff 并重读左栏。 */
    const w = await w1('W1-handoff');
    const { page, log } = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true,
    });
    try {
      await openMemberLine(page.root, w.world, w.secretary.ref);
      await openHandoff(page.root);
      expect(textOf(decision(page.root))).toContain('平台新开一位秘书，接手它没办完的请求');
      press(buttonText(decision(page.root), '换手'), '换手');
      await settle(() => callsTo(log, 'secretaries/handoff').some((call) => call.reply !== undefined), 30_000);
      const calls = callsTo(log, 'secretaries/handoff');
      expect(calls).toHaveLength(1);
      /* 具名改坏: 页面发送原线的 Session 或固定 commandId；本行的 UUID/线键红。 */
      expect(calls[0]!.input).toEqual({ commandId: expect.stringMatching(UUID_V4), session: w.secretary.ref });
      const value = asRecord(asRecord(calls[0]!.reply)['value']);
      expect(value['archived']).toBe(true);
      const rows = await activeLines(w.world);
      const secretaries = secretaryRows(rows);
      /* 手算：正好一个接任者；它的键不是原线。 */
      expect(secretaries).toHaveLength(1);
      expect(sessionKeyOfRow(secretaries[0]!)).toEqual(value['successor']);
      expect(sessionKeyOfRow(secretaries[0]!)).not.toEqual(w.secretary.ref);
      const archived = await archivedLines(w.world);
      expect(archived).toHaveLength(1);
      expect(sessionKeyOfRow(archived[0]!)).toEqual(w.secretary.ref);
      await settle(() => lineRows(page.root).length === 3 && archivedName(page.root) === '已归档 1');
      expect(lineRows(page.root)).toHaveLength(3);
      expect(archivedName(page.root)).toBe('已归档 1');
      press(archivedToggle(page.root), '已归档');
      await settle(() => archivedRows(page.root).length === 1);
      expect(archivedRows(page.root)).toHaveLength(1);
    } finally {
      await page.restore();
    }
  }, 240_000);

  it('B3-2 a busy refusal writes the handoff sentence and leaves the line where it was', async () => {
    /* 今天红：没有“换手”按钮；Astra 落地后 busy 走 `handoffWriteTextOf` 那一句，线不动。 */
    const w = await w1('W1-busy');
    const { page, log } = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true,
      rejectOnce: { route: 'secretaries/handoff', code: 'busy', reason: 'GAPB-3: one open archive' },
    });
    try {
      await openMemberLine(page.root, w.world, w.secretary.ref);
      await openHandoff(page.root);
      press(buttonText(decision(page.root), '换手'), '换手');
      await settle(() => composerNote(page) === '这条线上还有一项交接或归档没做完，等它做完。', 15_000);
      /* 具名改坏: busy 走通用 `writeTextOf`；本行的句子红。 */
      expect(composerNote(page)).toBe('这条线上还有一项交接或归档没做完，等它做完。');
      expect(callsTo(log, 'secretaries/handoff')).toHaveLength(1);
      const secretaries = secretaryRows(await activeLines(w.world));
      expect(secretaries).toHaveLength(1);
      expect(sessionKeyOfRow(secretaries[0]!)).toEqual(w.secretary.ref);
      expect(await archivedLines(w.world)).toHaveLength(0);
      expect(lineRows(page.root)).toHaveLength(3);
    } finally {
      await page.restore();
    }
  }, 180_000);

  it('B3-3 an executor line draws no 换手, either as the page’s own line or opened from the rail', async () => {
    /* 今天绿：按钮还不存在，所以“执行者线没有换手”两处都成立；Astra 落地后只有按秘书职责画才会继续绿，
       把换手画到所有活跃线上这一格就红。 */
    const w = await w1('W1-executor');
    const own = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.work.ref), mode: 'controlled', gate: true,
    });
    try {
      await settle(() => findClass(own.page.root, 'mh-acts') !== undefined, 10_000);
      /* 具名改坏: 按“所有活跃线”画换手；本行的 `.mh-acts` 断言红。 */
      expect(buttonText(findClass(own.page.root, 'mh-acts'), '换手')).toBeUndefined();
    } finally {
      await own.page.restore();
    }
    const other = await bootE3N(w.world, 'Member', {
      search: memberSearch('ag2b-goal', w.secretary.ref), mode: 'controlled', gate: true,
    });
    try {
      await openMemberLine(other.page.root, w.world, w.work.ref);
      await settle(() => lineHeadTitle(other.page.root) === '执行者', 10_000);
      /* 具名改坏: 线视图按 `lv-acts` 可写就画换手；本行的 `.lv-acts` 断言红。 */
      expect(buttonText(findClass(other.page.root, 'lv-acts'), '换手')).toBeUndefined();
    } finally {
      await other.page.restore();
    }
  }, 180_000);
});
