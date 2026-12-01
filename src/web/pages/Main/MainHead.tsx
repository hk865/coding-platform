import { AutonomyMenuContainer } from '../../components/AutonomyMenu/index.js';
import { CenterHead } from '../../components/CenterHead/index.js';
import { DensityMenu, type Density } from '../../components/DensityMenu/index.js';
import { PanelToggle } from '../../components/PanelToggle/index.js';
import { Tabs } from '../../components/Tabs/index.js';

export type MainHeadProps = {
  /** The shown Goal's objective; 还没有目标 when the workspace has none; empty before the read. */
  title: string;
  goalParam: string | null;
  lock: { off: boolean; tip: string } | undefined;
  density: Density;
  onDensity(value: Density): void;
};

const CHAT_ONLY = [{ value: 'chat' as const, label: '对话' }];

/**
 * The conversation's head (Main:248-300): the Goal, 秘书（主对话）, its autonomy menu, then the view tabs, the density
 * menu and the right panel's button. The 轨迹 tab is not drawn (its data mode was never connected, ruling 9), so the
 * tab list keeps only 对话.
 */
export function MainHead({ title, goalParam, lock, density, onDensity }: MainHeadProps) {
  return (
    <CenterHead title={title} subs={[{ text: '秘书（主对话）' }]}>
      <AutonomyMenuContainer page="main" goalId={goalParam} lock={lock} />
      <span className="sp"></span>
      <Tabs label="对话视图" value="chat" options={CHAT_ONLY} onChange={() => undefined} />
      <DensityMenu value={density} onChange={onDensity} />
      <PanelToggle />
    </CenterHead>
  );
}
