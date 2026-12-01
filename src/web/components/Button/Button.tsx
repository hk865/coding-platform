import type { ComponentProps, MouseEvent } from 'react';
import { Icon, type IconName, type IconSize } from '../Icon/index.js';

export type ButtonSize = 'md' | 'sm' | 'xs';
export type ButtonKind = 'plain' | 'line' | 'primary' | 'text' | 'icon';

export type ButtonLook = {
  /** md = `.btn` (28px), sm = `.btn-sm` (24px), xs = `.btn-xs` (20px, icon buttons only). */
  size?: ButtonSize | undefined;
  /** plain `.btn`; `.btn-line`; `.btn-primary`; `.btn-text` (a quiet text button, no `.btn`); `.btn-icon` (square). */
  kind?: ButtonKind | undefined;
  /** A write is in flight: `.is-off` and `aria-disabled="true"`; a click (or Enter) does nothing. */
  busy?: boolean | undefined;
  /** Extra classes the boards put on a button (`first`, `plink`, `wl-stale`, …). */
  className?: string | undefined;
};

/**
 * The class list the boards build in their scripts (`'btn btn-sm' + (busy ? ' is-off' : '')`, Main:4015-4027), as one
 * rule: also for a router link that looks like a button (`<Link className={buttonClass({ size: 'sm' })}>`).
 */
export function buttonClass({ size = 'md', kind = 'plain', busy = false, className }: ButtonLook): string {
  const base = kind === 'text' ? 'btn-text'
    : 'btn' + (kind === 'icon' ? ' btn-icon' : '') + (size === 'sm' ? ' btn-sm' : size === 'xs' ? ' btn-xs' : '')
      + (kind === 'line' ? ' btn-line' : kind === 'primary' ? ' btn-primary' : '');
  return base + (busy ? ' is-off' : '') + (className ? ' ' + className : '');
}

export type ButtonProps = Omit<ComponentProps<'button'>, 'className'> & ButtonLook & {
  /** An icon before the label; an icon-only button (`kind: 'icon'`) needs an `aria-label`. */
  icon?: IconName | undefined;
  /** Defaults to the button's own size: xs for an xs button, sm otherwise. */
  iconSize?: IconSize | undefined;
};

export function Button({ size, kind, busy, className, icon, iconSize, onClick, type = 'button', children, ...rest }: ButtonProps) {
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      {...rest}
      type={type}
      className={buttonClass({ size, kind, busy, className })}
      aria-disabled={busy ? 'true' : rest['aria-disabled']}
      onClick={click}
    >
      {icon ? <Icon name={icon} size={iconSize ?? (size === 'xs' ? 'xs' : 'sm')} /> : null}
      {children}
    </button>
  );
}
