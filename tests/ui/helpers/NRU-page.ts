/**
 * NR-U 节点审核界面的共用读法（施工说明 `nru-work.md` §3 第 9–11 条、§7）。
 * 卡仍走 Decide 的 `card`（`E3D-page.ts:176`）：正文由 `dc.nr` 画进同一张
 * `section.decision`；这里只补三样现成 helper 没有的读法 —— 卡里的文本框
 * （说明/草稿在前，展开后的“哪里不对”在后）、文件行（`.frow`，§3 第 9 条点
 * 名）和卡头路径（`dc.path` 落在 `.dc-head` 的 `button.btn-text`，没有类名）。
 * 主对话回执是 `.sys-line`（现有系统行见 `src/ui/boards/Main.dc.html:283`），和它同一类；
 * 回执的时刻另占一格（`.t`），所以对回执原话的“开头 / 结尾”断言用 `nruSysSentences`。
 */
import { findAllClass, findClass } from './boot-page.js';
import { descendants, hasClass, textOf } from './E3N-page.js';
import { card } from './E3D-page.js';
import type { FakeElement } from './dom.js';

/** 打开的卡里的文本框，按文档顺序。 */
export function nruBoxes(root: FakeElement): FakeElement[] {
  const open = card(root);
  return open === undefined ? []
    : descendants(open).filter((element) => element.tagName.toLowerCase() === 'textarea');
}

/** 展开“退回去改”后的“哪里不对”框：说明文字和框在同一个 `.dc-field` 里（§7 U4 的操作原文）。 */
export function nruReasonBox(root: FakeElement): FakeElement | undefined {
  return nruBoxes(root).find((box) => (box.parent?.textContent ?? '').includes('哪里不对'));
}

/** 往文本框里打字，走页面监听的事件（和 `E3D-page.ts:253` 的 `typeInto` 同一写法）。 */
export function nruType(box: FakeElement, text: string): void {
  box.value = text;
  box.dispatch('input', { target: box, currentTarget: box });
}

/** 卡片正文的文件行；一张卡一行一个文件。 */
export function nruFileRows(root: FakeElement): FakeElement[] {
  const open = card(root);
  return open === undefined ? [] : findAllClass(open, 'frow');
}

/** 主对话系统行里的那句话，按文档顺序。行右边的时刻是另一格 `.t`（回执行的 `time`，`nru-work.md` §3 第 7 条），
 *  不算进这句话；整行的 `textContent` 会把时刻接在“，没有推送”后面。 */
export function nruSysSentences(root: FakeElement): string[] {
  return findAllClass(root, 'sys-line').map((line) => textOf(descendants(line)
    .find((element) => element.tagName.toLowerCase() === 'span' && !hasClass(element, 't'))));
}

/** 卡头的路径：`dc.path` 在 `.dc-head` 的 `button.btn-text` 上，没有单独的类名。 */
export function nruCardPath(root: FakeElement): string {
  const open = card(root);
  const head = open === undefined ? undefined : findClass(open, 'dc-head');
  const path = head === undefined ? undefined
    : descendants(head).find((element) => element.tagName.toLowerCase() === 'button'
      && (element.getAttribute('class') ?? '').split(/\s+/).includes('btn-text'));
  return textOf(path);
}
