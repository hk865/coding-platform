import { Link, type LinkProps } from 'react-router';
import { Icon } from '../Icon/index.js';

export type FullPageLinkProps = Omit<LinkProps, 'className' | 'title'> & {
  /** What the page shows; the boards always say it (这条工作线的整页：…). */
  title: string;
};

/** The quiet “整页查看 ↗” link to a page of its own (`a.btn-text.plink` + the external icon); `to` comes from `hrefOf`. */
export function FullPageLink({ title, children, ...rest }: FullPageLinkProps) {
  return (
    <Link {...rest} className="btn-text plink" title={title}>
      {children ?? '整页查看'}
      <Icon name="external" size="xs" />
    </Link>
  );
}
