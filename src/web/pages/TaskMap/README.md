# src/web/pages/TaskMap/：任务图整页

地址 `/workbench/tasks?goal=&view=&task=`（裁定 3、4）。宽屏时这页是主对话旁边的大窗格（决定 121-176，`../workbench.tsx`），页条是窗格的标题行；窗口太窄时是整页，左上角“回到对话”；“回到对话”“关闭大窗格”和“在工作台里处理”带着地址里开着的线（`lineProject`、`lineSession`，lead 12-01 裁定）；窗格窄于两栏时右栏让到 17.5rem（`taskmap.css` 末尾的 `@container big`）。一个目标的完整任务图：DAG（默认，下面停着轨道小坞）、大纲、轨道（加活动日历）；右栏上半是竖条所在时刻在进行的任务，下半是选中节点的详情和插手按钮。搬自 `src/ui/boards/TaskMap.dc.html`：DOM、类名、aria、文字照旧，旧页新页同场景截图逐对一致（`TaskMap` 规格 §9、§13）。

| 文件 | 负责什么 |
| --- | --- |
| `TaskMapPage.tsx` | 读地址参数（`goal`；`view`、`task` 进地址用 replace），页面状态（一个对象，`set` 合并；原画板的 `setState`），读取中/空/无计划/读失败的外壳，组装页条、画布和右栏，所有点击的处理（选中、固定、查找、需要关注、竖条、轨道开关、四个写的在途和失败字按任务记）。 |
| `queries.ts` | 这页的读 `useTaskMapReads`：按部分分查询、能并行就并行（目标、任务图、`lines/list`、悬停、决定卡、之后加的工作、等待、正在跑的命令、轨道、详情、已取消的日期）；`TaskMapDemand` 是原 `readMore` 的需求（首屏是 `FIRST_DEMAND`），页面按点击合并它。轨道各行的固定取最新的 `lines/list`（`withLinePins`）。首屏和旧页同样只读自己的路由（E34-9）。详情的 `graph/detail` 读用共用的 `readNodeDetail`（`components/NodeDetail/read.ts`），这里只加本页的附加读。 |
| `actions.ts` | `useTaskMapActions`：这页的七个写（停止、撤销暂缓、改处置、放开同模块门、固定工作线、补算），失败字只从 `api/error-text.ts` 取。 |
| `model.ts` | 页面模型：目标 → 阶段 → 任务的树（`taskModel`、`taskIdOf`、`goalLabel`、`shortPath`）、状态字和方格（`WORDS`、`wordOf`、`sqAt`、`groupSq`）、按时刻的状态（回放，`statesAt`、`lastAt`）、关键路径（`critPath`）、组在 t 的计数和计数行（`groupAt`、`countLine`、`cardCount`）、悬停卡内容（`taskCard`、`dagCard`、`cardHint`、`taskTip`、`taskAgent`、`taskNote`、`runningValue`、`attemptText`、`attemptHow`）、右栏“现在”列表（`nowList`、`nowSum`、`liveWhy`）、“之后加的工作”一行（`pendingWorkText`）。 |
| `detail.ts` | 节点详情 `detailView`：头、关系各行（每行一组 `TextPart`：返工行缩短的 id、路径带悬停，`TaskDetail` 用 `TextParts` 画）、架构、参与、更多、确认卡、动作按钮（按 `kind` 描述，页面接线）。 |
| `track-view.ts` | 轨道的行 `trackRows`：可见单元、冻结的顺序（“顺序已变 · 重新排序”）、组内打包、条/接续线/记号、已归档行、条的悬停卡（条的名字 `barName`）。 |
| `DagView.tsx`、`OutlineView.tsx`、`Track.tsx`、`NowList.tsx`、`TaskDetail.tsx`、`FindBar.tsx` | 各区块的组件，照旧模板的元素和类名。`Track` 量轴的宽度（按刻度的字号算整 em，往下取整，差不到一个 em 不重画，`ResizeObserver`），交给 `trackTicks`：窄时刻度的字隔几个留一个（lead 12-01）。`TaskDetail` 用共用的 `NodeDetail`，架构、参与、更多、确认卡和动作放进它的位里。 |
| `TmCard.tsx` | 这页的悬停卡。状态行和提示行总是画（共用的 `HoverCard` 空块不画），所以照旧模板另写一个（样子同，DOM 同旧页）。DAG（节点、未排定、连线）和大纲的卡给 `at`（被悬停的框），由共用的 `FloatingCard` 开在旁边、留在画布 `.tm-canvas` 里（决定 121-178，原来的 `beside()`、`sideCardPos` 和量可见范围的 `dagMeasure`、`outlineMeasure` 删了）；轨道和日历的卡照旧给 `style`。 |
| `index.ts` | 对外导出 `TaskMapPage`（`pages/rebuilt.ts` 懒加载它）。 |
| `taskmap.css` | 旧画板 `<style>` 里这页独有的规则，选择器前缀包成 `:where([data-page="tasks"])`（裁定 14）；`body` 的边距和底色在 `styles/shared.css`。 |

## 用到的共用件

`PageBar`（`tm` 变体）、`ThemeToggle`、`SearchField`（Esc 先清词再离开，裁定 12）、`ConfirmCard` 和 `useConfirmFocus`（打开时焦点到“不取消/不了”，Esc 和失败时焦点回打开它的按钮）、`connectionNoteText`（断流、页面太多、重读失败的字写在页条原因位，同旧页）、`hrefOf`；地图布局 `maps/` 的 `finishTree`、`flatOutline`（`page` 变体）、`posMap`、`posOf`、`taskSquare`，以及这页的 `maps/dag.ts`、`track.ts`、`calendar.ts`、`time.ts`。

## 和旧页不一样的地方

- 首屏的读按部分并行，请求顺序不再固定；路由集合和次数同旧页。
- 空阶段的方格照旧画 `s-empty`（`maps/` 给的是 `s-none`，lead 12-01 裁定页面自己保留旧样子）。
- 没有令牌时不进这页，显示共用的“没连上 Host”（裁定 5）；示例数据和 600 任务折框的死模板不搬（规格 §11）。
- “需要你决定 n 张卡”和“之后加的工作”用路由内跳转（`/decide?goal=&all=1`：这个目标所在工作区的全部；`/plan?goal=`），不整页刷新。
