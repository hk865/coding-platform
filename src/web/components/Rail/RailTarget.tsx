import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { HoverBind } from '../HoverCard/index.js';
import type { RailTarget } from './rail-view.js';

/** A rail row as a button (the page does it) or a router link (another page does it), with the same content. */
export function RailRowControl({ target, className, title, current, hover, children }: {
  target: RailTarget;
  className: string;
  title?: string | null | undefined;
  /** `aria-current`: `true` on the list rails, `page` on Chain's and Member's. */
  current?: 'true' | 'page' | undefined;
  hover?: HoverBind | undefined;
  children: ReactNode;
}) {
  const shared = { className, title: title ?? undefined, 'aria-current': current, ...hover };
  return target.kind === 'button'
    ? <button {...shared} type="button" onClick={target.onClick}>{children}</button>
    : <Link {...shared} to={target.to}>{children}</Link>;
}
