import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../Icon/index.js';

/** Which page the bar is on: TaskMap (`.tm-bar`), ArchOverview (`.ov-bar`), Goals and Settings (`.head`). */
export type PageBarVariant = 'tm' | 'ov' | 'gx' | 'st';

const BACK_TITLE: Record<PageBarVariant, string | undefined> = {
  tm: '回到工作台主画面', ov: undefined, gx: '回到工作台主画面', st: '回到点进来之前的页面（Esc）',
};

/** 返回工作台 (the four copies TaskMap:93, ArchOverview:123, Goals:86, Settings:107 differ only in class and title). */
export function BackLink({ to, variant }: { to: string; variant: PageBarVariant }) {
  return (
    <Link className={'btn btn-sm ' + variant + '-back'} to={to} title={BACK_TITLE[variant]}>
      <Icon name="chevLeft" size="sm" />
      返回工作台
    </Link>
  );
}

export type PageBarProps = {
  variant: PageBarVariant;
  /** Where 返回工作台 goes (the page it came from, with its query). */
  back: string;
  title: string;
  /** The Goal's name (TaskMap, ArchOverview: real data, ruling 11) or the head's quiet words (Goals, Settings). */
  sub: string;
  /** The bar's own controls, in order (`<span className="sp" />`, switches, the theme button…). */
  children?: ReactNode;
};

/** The bar of a page without the rail: 返回工作台, the title and the Goal or project, then the page's controls. */
export function PageBar({ variant, back, title, sub, children }: PageBarProps) {
  const link = <BackLink to={back} variant={variant} />;
  if (variant === 'tm') {
    return <header className="tm-bar">{link}<span className="head-title">{title}</span><span className="tm-gname">{sub}</span>{children}</header>;
  }
  if (variant === 'ov') {
    return <header className="ov-bar">{link}<span className="ov-title">{title}</span><span className="ov-goal">{sub}</span>{children}</header>;
  }
  return <header className="head">{link}<span className="head-title">{title}</span><span className="head-sub">{sub}</span>{children}</header>;
}
