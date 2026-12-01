import { useCallback, useState, type SyntheticEvent } from 'react';

/** Just above the tallest rail card (221px): less room than this on the default side turns the card over. */
const CARD_ROOM = 240;

export type HoverBind = {
  onMouseEnter(event: SyntheticEvent<HTMLElement>): void;
  onMouseLeave(): void;
  onFocus(event: SyntheticEvent<HTMLElement>): void;
  onBlur(): void;
};

/**
 * Which way a row's card opens, read from where the row is when it is hovered or focused (the rail scrolls, so a
 * row's index says nothing about its place on screen; Main `lvCardUp`). The row's default stands while the card fits
 * on that side, else the card opens on the side with more room.
 */
export function cardUp(row: Element, box: string, defaultUp: boolean): boolean {
  const area = row.closest(box);
  if (area === null) return defaultUp;
  const at = row.getBoundingClientRect();
  const all = area.getBoundingClientRect();
  const below = all.bottom - at.bottom;
  const above = at.top - all.top;
  return defaultUp ? !(above < CARD_ROOM && below > above) : below < CARD_ROOM && above > below;
}

/**
 * One open hover card in a list: the mouse and the keyboard focus open it the same way, leaving or blurring closes
 * it. With `box` (`.rail`), the card's direction is measured inside that box when it opens.
 */
export function useHoverCard(box?: string) {
  const [shown, setShown] = useState<{ id: string; up: boolean } | null>(null);
  const bind = useCallback((id: string, defaultUp = false): HoverBind => {
    const open = (event: SyntheticEvent<HTMLElement>) => {
      setShown({ id, up: box === undefined ? defaultUp : cardUp(event.currentTarget, box, defaultUp) });
    };
    const close = () => setShown(null);
    return { onMouseEnter: open, onFocus: open, onMouseLeave: close, onBlur: close };
  }, [box]);
  return { openId: shown?.id ?? null, up: shown?.up ?? false, bind };
}
