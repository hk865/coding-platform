import { Tabs } from '../Tabs/index.js';

export type ConvView = 'chat' | 'trace';

/** 对话 / 轨迹 in a page head; the label names the list (对话视图 on Main, 工作记录视图 on Chain). */
export function ConvTabs({ value, onChange, label }: { value: ConvView; onChange(value: ConvView): void; label: string }) {
  return <Tabs label={label} value={value} onChange={onChange} options={[{ value: 'chat', label: '对话' }, { value: 'trace', label: '轨迹' }]} />;
}
