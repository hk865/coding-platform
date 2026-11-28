import { findClass } from './boot-page.js';
import type { FakeElement } from './dom.js';
import { elementsOf } from './E3M-world.js';
import { hasClass, textOf } from './E3N-page.js';

/**
 * The Member rail's archived expansion and the dock's one decision card, as
 * GAPB-1/2/3 read them (the archived-line row and the confirmation share these
 * nodes). The rail's rows are the buttons under `rail`.
 */

/** The 已归档 row button (it carries `aria-expanded`, no other rail button does). */
export function archivedToggle(root: FakeElement): FakeElement | undefined {
  return elementsOf(findClass(root, 'rail'), 'button').find((element) => element.getAttribute('aria-expanded') !== null);
}

/** The archived line rows inside the expansion. */
export function archivedRows(root: FakeElement): FakeElement[] {
  return elementsOf(findClass(root, 'rail'), 'button').filter((element) => hasClass(element, 'is-arch'));
}

/** The expansion's own name: `已归档 n` or `没有已归档的工作线`. */
export function archivedName(root: FakeElement): string {
  const toggle = archivedToggle(root);
  return toggle === undefined ? '' : textOf(findClass(toggle, 'row-name'));
}

/** The dock's one `.decision` card (cancel, attest, archive or handoff). */
export function decision(root: FakeElement): FakeElement | undefined {
  return findClass(root, 'decision');
}
