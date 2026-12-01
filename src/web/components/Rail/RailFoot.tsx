import { Link } from 'react-router';
import { Icon } from '../Icon/index.js';
import { ThemeToggle } from '../ThemeToggle/index.js';

/** The rail's foot: 设置 (to the settings page, carrying this page's query and `from`) and the theme button. */
export function RailFoot({ settingsTo }: { settingsTo: string }) {
  return (
    <div className="rail-foot">
      <Link className="btn btn-sm" to={settingsTo} title="设置：工作区权限、自动化与规则、运行上限">
        <Icon name="settings" size="sm" />
        设置
      </Link>
      <span className="sp"></span>
      <ThemeToggle />
    </div>
  );
}
