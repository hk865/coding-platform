/**
 * NR-U U8（`nru-work.md` §7 U8；HANDOFF 121-173 的 2-4 甲）：任务图上等审的方格照“已满足”画，
 * 选中它时详情多一行“做完了，等你审”，任务状态不改。世界是真 Host（`openNRBPendingNode`），页面
 * 走 `bootE3N` 的 TaskMap 工作副本，只读假 DOM 与公开读。
 *
 * 今天的红：方格本来就是 `s-satisfied`，但详情没有“等你审”这一行 —— 本格在详情文本处红。
 * 具名变异：把方格状态改成待审（不是 `s-satisfied`），本格第一句红。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { findClass } from './helpers/boot-page.js';
import { bootE3N, count, descendants, hasClass, quietPage, textOf, waitFor } from './helpers/E3N-page.js';
import { click } from './helpers/E3N-interact.js';
import { openNRBPendingNode, type NRBPending } from '../helpers/S7D2-DNR-node-world.js';
import type { FakeElement } from './helpers/dom.js';

const SLOW = 240_000;
const TITLE = 'Independent work nru8-a';

const worlds: NRBPending[] = [];
afterEach(async () => { for (const w of worlds.splice(0)) await w.close().catch(() => undefined); });

/** The DAG node button (not a rail row of the same name), as `E34-CLKA-click.test.ts:48` reads it. */
function dagNode(root: FakeElement, title: string): FakeElement | undefined {
  return descendants(root).find((element) => element.tagName.toLowerCase() === 'button'
    && hasClass(element, 'dg-node') && element.textContent.includes(title));
}

describe('NR-U U8 任务图的等审节点', () => {
  it('U8 the pending node keeps s-satisfied and its detail says 做完了，等你审', async () => {
    /* 今天红：方格已是 `s-satisfied`，但详情没有“做完了，等你审”这一行（`graph/detail` 照常读）。
       具名变异：把方格状态改成待审，本格第一句红。 */
    const w = await openNRBPendingNode('nru8');
    worlds.push(w);
    const { page, log } = await bootE3N(w.world, 'TaskMap', { search: '?goal=' + w.goal.goalId });
    try {
      await waitFor(() => dagNode(page.root, TITLE) !== undefined, 30_000);
      const node = dagNode(page.root, TITLE)!;
      const square = descendants(node).find((element) => hasClass(element, 'sq'));
      expect(square?.getAttribute('class') ?? '').toContain('s-satisfied');
      click(node);
      /* The click really reads this Task's detail: the red below is the missing sentence, not a missing read. */
      await waitFor(() => count(log, 'graph/detail') > 0, 10_000);
      await waitFor(() => textOf(findClass(page.root, 'detail')).includes('做完了，等你审'), 10_000);
      await quietPage(log);
      expect(textOf(findClass(page.root, 'detail'))).toContain('做完了，等你审');
    } finally {
      await page.restore();
    }
  }, SLOW);
});
