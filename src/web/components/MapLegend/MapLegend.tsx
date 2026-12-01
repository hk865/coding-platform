const STATES: ReadonlyArray<[string, string]> = [
  ['s-decide', '需要你决定'], ['s-failed', '失败'], ['s-blocked', '受阻'], ['s-running', '执行中'], ['s-verifying', '验证中'],
  ['s-waiting', '已暂停'], ['s-claimable', '可领取'], ['s-satisfied', '已满足'], ['s-notyet', '待执行'], ['s-future', '未来意图'],
  ['s-deferred', '已延后'], ['s-none', '本目标未改动'],
];

/**
 * The right panel map's legend (Main.dc.html:1828-1849, under 任务图 and 架构图): the state squares, hollow squares,
 * a group's shades, and (the architecture map's 当前工作) the compact squares on a branch. The full task-map
 * page's DAG and lanes legends and the architecture page's legend are those pages' own.
 */
export function MapLegend({ workScope = false }: { workScope?: boolean | undefined }) {
  return (
    <div className="legend" aria-label="图例">
      {STATES.map(([cls, word]) => <span key={cls}><span className={'sq z10 ' + cls} />{word}</span>)}
      <span className="wide">空心的格子是还没开始的任务：待执行是虚线框，可领取是蓝框，未来意图是灰框</span>
      <span className="wide">
        <span className="sq z10 s-satisfied" /><span className="sq z10 s-done-2" /><span className="sq z10 s-done-1" /><span className="sq z10 s-pending" />
        一组的格子：子项都看得见时，按已满足的比例由深到浅，一项都没满足是半填的灰格；收起时显示其中最紧急的状态
      </span>
      {workScope ? (
        <span className="wide">
          <span className="sq z8 s-satisfied" /><span className="sq z8 s-pending" /><span className="sq z8 s-none" />
          当前工作：分支上的小格子是这一层其余的节点，悬停看名字和状态，点一下画出它的路径
        </span>
      ) : null}
      <span className="wide">已取消、已替代的任务不画，只在详情里计数</span>
    </div>
  );
}
