import { Link } from 'react-router';
import { RAIL_KEYS, type RailShell, type StripCount } from '../AppShell/index.js';
import { Button, buttonClass } from '../Button/index.js';
import { Icon, type IconName } from '../Icon/index.js';
import { StripBadge } from '../Strip/index.js';
import type { RailInboxRow, RailTarget, RailView } from './rail-view.js';
import { RailRowControl } from './RailTarget.js';
import './rail-strip.css';

/** The rail's sections a strip icon opens the rail at (`data-sec` on the full rail's sections). */
export type StripSec = 'inbox' | 'goals' | 'lines';

type Badge = { text: string; warm: boolean };
type StripItem = {
  key: string;
  name: string;
  icon: IconName;
  badge: Badge | null;
  /** The hover's words after the name. */
  tip: string;
  current: boolean;
  act: { kind: 'target'; target: RailTarget } | { kind: 'here'; onClick(): void };
};

/**
 * An inbox count on the strip: the number, `n+` when the queue said 至少 n, `?` when it could not be read; nothing at 0.
 * The words stay the rail's own (`NavInbox.decideText` / `noticeText`) in the hover.
 */
function badgeOf(n: number, text: string, warm: boolean): Badge | null {
  if (text.startsWith('至少')) return { text: String(n) + '+', warm };
  if (n > 0) return { text: String(n), warm };
  return /^\d*$/.test(text) ? null : { text: '?', warm: false };
}

const countOf = (count: StripCount | null): Badge | null => (count === null ? null : { text: String(count.n), warm: count.warm });

/** The strip's icons from the rail's own rows (layout 121-176): no read of its own. */
function itemsOf(view: RailView | null, shell: RailShell, open: (sec: StripSec) => void): StripItem[] {
  const folded = shell.folded;
  /* 需要你决定's own centre folded away: its icon brings the centre back, no second icon of the same look (lead 12-02) */
  const back: StripItem['act'] | null = folded?.page === 'decide' ? { kind: 'here', onClick: folded.restore } : null;
  const inbox = (kind: RailInboxRow['kind'], name: string, icon: IconName): StripItem => {
    const row = view?.inbox.rows.find((each) => each.kind === kind);
    const own = kind === 'decide' ? back : null;
    if (row === undefined) return { key: kind, name, icon, badge: null, tip: '', current: false, act: own ?? { kind: 'here', onClick: () => open('inbox') } };
    return {
      key: kind, name, icon, badge: badgeOf(row.n, row.count, kind === 'decide'), tip: row.count + '。' + (own === null ? row.title : '已收起，点一下恢复'),
      current: row.current, act: own ?? { kind: 'target', target: row.target },
    };
  };
  const goals = view?.goals.rows.length ?? 0;
  const lines = view?.lines.rows.length ?? 0;
  return [
    ...(folded === null || back !== null ? [] : [{
      key: 'centre', name: folded.name + '已收起', icon: folded.icon, badge: countOf(folded.count), tip: '点一下恢复',
      current: false, act: { kind: 'here', onClick: folded.restore },
    } satisfies StripItem]),
    inbox('decide', '需要你决定', 'decide'),
    inbox('notice', '请知悉', 'notice'),
    { key: 'goals', name: '目标', icon: 'goal', badge: goals > 0 ? { text: String(goals), warm: false } : null,
      tip: String(goals) + ' 个。点一下展开左栏', current: false, act: { kind: 'here', onClick: () => open('goals') } },
    { key: 'lines', name: '工作线', icon: 'lines', badge: lines > 0 ? { text: String(lines), warm: false } : null,
      tip: String(lines) + ' 条。点一下展开左栏', current: false, act: { kind: 'here', onClick: () => open('lines') } },
  ];
}

/**
 * The icon strip (layout 121-176): 展开 and 隐藏 at the top; the folded centre (when it is; 需要你决定's own is that
 * icon), 需要你决定, 请知悉, 目标 and 工作线, each with its count in the corner (warm for what waits for you, grey for the
 * rest); 设置 at the foot. The inbox icons do what their rail rows do (open the first card here, or go to the page that
 * has it); 目标 and 工作线 open the rail at their section; the folded centre comes back.
 */
export function RailStrip({ view, settingsTo, shell, open }: {
  view: RailView | null;
  settingsTo: string;
  shell: RailShell;
  open(sec: StripSec): void;
}) {
  const items = itemsOf(view, shell, open);
  return (
    <>
      <div className="strip-sec">
        <Button kind="icon" icon="rail" aria-label="展开左栏" title={'展开左栏（' + RAIL_KEYS + ' 在展开、图标边条、隐藏之间切换）'}
          onClick={() => shell.setMode('open')} />
        {/* a rail hidden already (it is the strip while the centre is folded) has nothing to hide */}
        {shell.mode === 'strip' ? (
          <Button kind="icon" icon="railHide" className="strip-hide" aria-label="隐藏左栏" title="隐藏左栏：不占地方，左边缘点一下回来"
            onClick={() => shell.setMode('hidden')} />
        ) : null}
      </div>
      <div className="strip-sec" role="group" aria-label="导航">
        {items.map((item) => {
          const className = buttonClass({ kind: 'icon', className: 'strip-btn' + (item.current ? ' is-on' : '') });
          const label = item.name + (item.badge === null ? '' : ' ' + item.badge.text);
          const title = item.name + (item.tip === '' ? '' : '：' + item.tip);
          const content = (
            <>
              <Icon name={item.icon} />
              {item.badge !== null ? <StripBadge text={item.badge.text} warm={item.badge.warm} /> : null}
            </>
          );
          return item.act.kind === 'target' ? (
            <RailRowControl key={item.key} target={item.act.target} className={className} title={title} label={label}
              current={item.current ? 'page' : undefined}>{content}</RailRowControl>
          ) : (
            <button key={item.key} className={className} type="button" title={title} aria-label={label} onClick={item.act.onClick}>{content}</button>
          );
        })}
      </div>
      <div className="strip-sec strip-foot">
        <Link className={buttonClass({ kind: 'icon', className: 'strip-btn' })} to={settingsTo} aria-label="设置"
          title="设置：工作区权限、自动化与规则、运行上限"><Icon name="settings" /></Link>
      </div>
    </>
  );
}
