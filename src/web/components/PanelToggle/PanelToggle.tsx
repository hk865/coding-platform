import { usePanel } from '../AppShell/index.js';
import { Button } from '../Button/index.js';

/** The page head's right-panel button; hiding the panel also ends 放大 (`AppShell`'s panel state). */
export function PanelToggle() {
  const { toggle } = usePanel();
  return <Button kind="icon" size="sm" icon="panel" aria-label="显示或隐藏右栏" title="右栏" onClick={toggle} />;
}
