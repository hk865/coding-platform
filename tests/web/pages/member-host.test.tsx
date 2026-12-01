/**
 * The Member page's writes on a real Host (fe2e2; fe2cut §3 row 24): the page in jsdom, every request sent to an
 * in-process Host (`tests/web/helpers/real-page.ts`). Worlds are E3N's W1 (one secretary and one executor line) and W2
 * (plus one archived executor). Each row clicks, checks what was sent against the old E3M-3 and GAPB-1/2/3 rows
 * (`git show 9af8b97c:tests/ui/<file>`), that the Host took it, and what the page shows after it reread.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openW1, openW2, type E3NWorld } from '../helpers/E3N-world.js';
import { lineSearch, openOnHost, type HostPage } from '../helpers/real-page.js';

const SLOW = { timeout: 20_000 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Session = E3NWorld['work'];

async function withMember<W extends E3NWorld>(open: () => Promise<W>, line: (world: W) => Session,
  row: (opened: { world: W; page: HostPage; user: HostPage['user'] }) => Promise<void>): Promise<void> {
  const world = await open();
  const page = openOnHost(world.world, '/member' + lineSearch(world.world.goals.first.goalId, line(world).ref));
  try {
    await screen.findByRole('navigation', { name: '项目、目标与工作线' }, SLOW);
    await row({ world, page, user: page.user });
  } finally {
    page.close();
    await world.world.close();
  }
}

const reread = (page: HostPage, route: string) => page.callsTo(route).at(-1)?.reply;

describe('Member on a real Host: asking, intervening and the line’s own writes', () => {
  it('R22/R24 问一问 queues one copy with a UUID; 直接干预 sends one person_intervention the Host commits and the line shows', async () => {
    await withMember(openW1, (w) => w.work, async ({ world, page, user }) => {
      await user.type(await screen.findByRole('textbox', { name: /问一问/ }, SLOW), '为什么停了');
      await user.click(screen.getByRole('button', { name: '开只读副本来问' }));
      await waitFor(() => expect(page.callsTo('queries/ask').map(page.status)).toEqual(['queued']), SLOW);
      expect(page.callsTo('queries/ask')[0]!.input).toEqual({ sessionRef: world.work.ref, question: '为什么停了',
        commandId: expect.stringMatching(UUID) });
      await user.click(screen.getByRole('radio', { name: /直接干预/ }));
      await user.type(screen.getByRole('textbox', { name: /直接干预/ }), '先跑测试');
      await user.click(screen.getByRole('button', { name: '发出直接干预' }));
      await waitFor(() => expect(page.callsTo('messages/send').map(page.status)).toEqual(['committed']), SLOW);
      /* 具名改坏: 不带 entry 或把 recipient 写成秘书线；Host 照收但存成别的条目，本行红。 */
      expect(page.callsTo('messages/send')[0]!.input).toMatchObject({ recipient: world.work.ref, text: '先跑测试',
        needsReply: true, entry: 'person_intervention' });
      /* The stream's notice rereads the line; the message is now one of its records. */
      expect(await screen.findAllByText('先跑测试', {}, SLOW)).not.toHaveLength(0);
    });
  }, 180_000);

  it('GAPB-2 B2-1 归档 an idle line: the confirmation reads the session, archive-line carries its revision, the Host archives it', async () => {
    await withMember(openW1, (w) => w.work, async ({ world, page, user }) => {
      await user.click(await screen.findByRole('button', { name: '归档' }, SLOW));
      const card = within(await screen.findByRole('alertdialog', { name: '归档这条工作线？' }, SLOW));
      await user.click(await card.findByRole('button', { name: '归档' }, SLOW));
      await waitFor(() => expect(page.callsTo('sessions/archive-line').map(page.status)).toEqual(['ready']), SLOW);
      const [call] = page.callsTo('sessions/archive-line');
      expect(call!.input).toEqual({ sessionRef: world.work.ref, reason: '在工作线页面归档', tasks: [], wait: null,
        confirmUnknownStopped: false });
      const record = (reread(page, 'sessions/read') as { value: { record: { ref: unknown; revision: number } } }).value.record;
      /* 具名改坏: meta.expected 用页面首读的版本或不带版本；Host 拒 stale，本行红。 */
      expect(call!.meta.expected).toEqual([{ ref: record.ref, revision: record.revision }]);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
      expect(await screen.findByText('已归档 1', {}, SLOW)).toBeInTheDocument();
    });
  }, 180_000);

  it('GAPB-3 B3-1 换手 on the secretary line sends one handoff with a UUID; the Host opens the successor and the page names it', async () => {
    await withMember(openW1, (w) => w.secretary, async ({ world, page, user }) => {
      await user.click(await screen.findByRole('button', { name: '换手' }, SLOW));
      await user.click(within(await screen.findByRole('alertdialog', {}, SLOW)).getByRole('button', { name: '换手' }));
      await waitFor(() => expect(page.callsTo('secretaries/handoff').map(page.status)).toEqual(['ready']), { timeout: 40_000 });
      /* 具名改坏: 发原线以外的 Session 或固定 commandId；本行红。 */
      expect(page.callsTo('secretaries/handoff')[0]!.input).toEqual({ commandId: expect.stringMatching(UUID), session: world.secretary.ref });
      expect(await screen.findByText(/^已换手给 秘书 \d/, {}, SLOW)).toBeInTheDocument();
    });
  }, 180_000);

  it('GAPB-1 B1-1 重新启用 an archived line reads its session once and writes once with that revision; the Host reactivates it', async () => {
    await withMember(openW2, (w) => w.archived, async ({ world, page, user }) => {
      await user.click(await screen.findByRole('button', { name: '重新启用' }, SLOW));
      await waitFor(() => expect(page.callsTo('sessions/reactivate').map(page.status)).toEqual(['committed']), SLOW);
      expect(page.callsTo('sessions/read').map((call) => call.input)).toEqual([world.archived.ref]);
      const [call] = page.callsTo('sessions/reactivate');
      expect(call!.input).toEqual({ sessionRef: world.archived.ref, reason: '在工作线页面重新启用' });
      const record = (reread(page, 'sessions/read') as { value: { record: { ref: unknown; revision: number } } }).value.record;
      expect(call!.meta.expected).toEqual([{ ref: record.ref, revision: record.revision }]);
      expect(await screen.findByText('已重新启用', {}, SLOW)).toBeInTheDocument();
      /* The reread rail no longer counts it archived. */
      await waitFor(() => expect(screen.queryByText('已归档 1')).toBeNull(), SLOW);
    });
  }, 180_000);
});
