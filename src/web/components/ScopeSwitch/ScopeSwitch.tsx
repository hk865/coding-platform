import { FullPageLink } from '../FullPageLink/index.js';
import { Seg } from '../Seg/index.js';

export type ScopeSwitchProps = {
  value: 'work' | 'all';
  onChange(value: 'work' | 'all'): void;
  /** 正在处理 n 个文件，在 m 个模块 (current work only), or null. */
  note: string | null;
  /** The full architecture page. */
  archTo: string;
  /** 当前工作's title when the page draws something else there (Done: the files its delivery changed). */
  workTitle?: string | undefined;
};

const OPTIONS = [
  { value: 'work' as const, label: '当前工作', title: '只画正在处理的文件的路径；每一层其余的节点折叠成分支上的小格子和一行说明' },
  { value: 'all' as const, label: '全部', title: '整棵树：每个模块一条分支' },
];

/** The architecture map's range (Main.dc.html:1469-1481): current work or the whole tree, and 完整架构图. */
export function ScopeSwitch({ value, onChange, note, archTo, workTitle }: ScopeSwitchProps) {
  const options = workTitle === undefined ? OPTIONS : [{ ...OPTIONS[0]!, title: workTitle }, OPTIONS[1]!];
  return (
    <div className="pscope">
      <Seg label="显示范围" value={value} options={options} onChange={onChange} />
      {note ? <span className="note">{note}</span> : null}
      <FullPageLink to={archTo} title="分层的模块图：模块之间的依赖和数据流，可以逐层进入">完整架构图</FullPageLink>
    </div>
  );
}
