import type { ReactNode } from 'react';

export type MenuItemProps = {
  /** Set for a choice among several (a density level, an autonomy level): `menuitemradio`, `aria-checked`, `.is-on`. */
  checked?: boolean | undefined;
  /** The row cannot be chosen now (a write is in flight): `aria-disabled`, a click does nothing. */
  disabled?: boolean | undefined;
  title?: string | undefined;
  /** Extra classes: `two` (a two-line row), `is-on` (a tab that is already open). */
  className?: string | undefined;
  onSelect(): void;
  children: ReactNode;
};

/** One row of a `Menu` (kit.css §4 `.menu-item`). */
export function MenuItem({ checked, disabled = false, title, className, onSelect, children }: MenuItemProps) {
  const radio = checked !== undefined;
  return (
    <button
      className={'menu-item' + (className ? ' ' + className : '') + (checked ? ' is-on' : '')}
      type="button"
      role={radio ? 'menuitemradio' : 'menuitem'}
      aria-checked={radio ? checked : undefined}
      aria-disabled={disabled ? 'true' : undefined}
      title={title}
      onClick={() => { if (!disabled) onSelect(); }}
    >
      {children}
    </button>
  );
}
