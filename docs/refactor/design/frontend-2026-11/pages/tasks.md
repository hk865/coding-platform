# 任务图页（tasks）：任务图整页

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q2 的一部分：执行频繁时轨道的读（一次可能几十个请求）要不要另外节流。现在没有节流，只靠变化流的串行环合并在途时来的通知。

## 0. 做成的样子

地址 `/workbench/tasks?goal=&view=&task=`。代码在 `src/web/pages/TaskMap/`，DAG、轨道、日历和时间的纯计算在 `src/web/maps/dag.ts`、`track.ts`、`calendar.ts`、`time.ts`。路由表 `pages/rebuilt.ts` 里 `tasks` 一行懒加载 `TaskMapPage`（经 `index.ts`）。DOM、类名、aria、文字照旧页，旧页新页同场景截图逐对一致。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `TaskMapPage.tsx` | 读地址（`goal`；`view`、`task` 用 replace 写进地址）；页面状态（一个对象，`set` 合并）；读取中 / 空 / 没有计划 / 读失败的外壳；组装页条、画布和右栏；所有点击的处理（选中、固定、查找、需要关注、竖条、轨道开关、写的在途和失败字按任务记）。决定 121-178 第二批：地址里的 `task` 被外面改了（主对话旁大窗格的跳转）就按地址选中、不写地址，否则按状态写地址，一个 effect 判方向（问题表 A1）；量画布宽（`useBoxSize`），按 `NAME_CAPS` 480、360、240、208、176、144 里放得下的最大一档给 DAG 截名字，112 也放不下就 112、可横向滚（M13、D7）；右栏是共用的 `MapSide`（存 `workbench.mapSide.tasks`）；页条的“图例”开 `MapLegend` 浮层，挂在当前视图的工具行下面；轨道收没收是 `useFolded('dagTrack')`，存本机（W1）。 |
| `queries.ts` | `useTaskMapReads`：按部分分查询、能并行就并行（目标、任务图、`lines/list`、悬停、决定卡、之后加的工作、等待、正在跑的命令、轨道、详情、已取消的日期）。`TaskMapDemand` 是旧 `readMore` 的需求，首屏是 `FIRST_DEMAND`。详情的 `graph/detail` 用共用的 `readNodeDetail`，这里只加本页的附加读。 |
| `actions.ts` | `useTaskMapActions`：七个写（停止、撤销暂缓、改处置、从已取消恢复、放开同模块门、固定工作线、补算）。 |
| `model.ts` | 页面模型：目标 → 阶段 → 任务的树、状态字和方格、按时刻的状态（回放）、关键路径、组的计数、悬停卡内容、右栏“现在”列表、“之后加的工作”一行。 |
| `detail.ts` | 节点详情 `detailView`：头、路径（目标写“目标 n”，`crumbNameOf`，悬停全名）、目标节点的目标原文、摘要行的 `facts`（“计划要改 n 个文件”）、关系各行、架构、参与、更多（失败事实里没过的检查带 `code`）、确认卡、动作按钮。返工行的原因用本页的目标和任务换名，本页的目标只写“目标 n”（悬停照旧是整串 id），缩短的 id、路径悬停看全值（`TextParts`，决定 121-178）。 |
| `track-view.ts` | 轨道的行：可见单元、冻结的顺序（“顺序已变 · 重新排序”）、组内打包、条 / 接续线 / 记号、已归档行、条的悬停卡。 |
| `DagView.tsx`、`OutlineView.tsx`、`Track.tsx`、`NowList.tsx`、`TaskDetail.tsx`、`FindBar.tsx` | 各区块的组件，照旧模板的元素和类名。`TaskDetail` 用共用的 `NodeDetail`，架构、参与是它的折叠段，更多（失败事实的命令用 `Code`）、确认卡和动作放进 `children`。决定 121-178 第 3 包：`DagView` 把 DAG 的滚动框和轨道放在 `.dg-split` 里，中间是共用的 `LowerSplit`（“调整 DAG 和轨道的高度”）；DAG 在画布里居中，按住空白处拖动平移（`useCanvasPan`），工具行有“回到当前”，这个视图的首屏把当前节点放到中间。`Track` 的 `fold`：工具行最前“收起轨道”，收起后一行“轨道 · 按角色 · 今天 · 竖条在现在 hh:mm”加“展开轨道”（回放时“竖条在 时刻”，带“回到现在”）；轨道和日历的悬停卡记下被悬停的元素交给 `TmCard`。`OutlineView` 的树根用 `InlineText`。`FindBar`、`Track` 手画的 × 换成共用 `Button`（问题表 C13）。 |
| `TmCard.tsx` | 本页的悬停卡（样子同共用 `HoverCard`，DOM 同旧页，状态行和提示行总是画）。DAG（节点、未排定、连线）和大纲的卡给 `at`（被悬停的框），轨道的条和日历的格给 `anchor`（被悬停的元素），都由共用的 `FloatingCard` 开在旁边、留在画布 `.tm-canvas` 里，不被 DAG 的滚动框裁、不压条（决定 121-178 规则 5、第 3 包）。 |
| `legend.tsx` | `taskMapLegendOf(view)`：三种视图各自的图例内容（决定 121-178 第 3 包，M8–M10）：DAG 的方格、环、连线和关键路径、轨道的条；大纲；轨道和日历。原来写在画布和侧栏上的读法句子（“连线：下面的任务…”“悬停或用键盘聚焦…”、拖动竖条回放）搬到这里的“怎么读”。 |
| `index.ts` | 对外导出 `TaskMapPage`。 |
| `taskmap.css` | 旧板 `<style>` 里本页独有的规则，前缀 `:where([data-page="tasks"])`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。本页没有外框（`AppShell`），根元素自己是 `.kit.tm`。

```mermaid
flowchart TB
  Page["TaskMapPage：div.kit.tm"] --> Bar["PageBar tm 页条"]
  Bar --> BarParts["返回工作台、目标名、状态和原因、视图切换、图例"]
  Bar --> Theme["ThemeToggle（PageBar 画，只在不在对话旁时）"]
  Bar --> Legend["MapLegend 图例浮层：legend.tsx 的内容"]
  Page --> Canvas["画布 .tm-canvas"]
  Canvas --> Find["FindBar：需要关注、查找结果"]
  Find --> SF["SearchField 查找框"]
  Canvas --> Dag["DagView：工具、回到当前、节点、连线、未排定带、已取消列表；useCanvasPan"]
  Dag --> Lower["LowerSplit：DAG 和轨道之间"]
  Canvas --> Outline["OutlineView：大纲行、依赖弧线"]
  Canvas --> Track["Track：工具、活动日历或年历、轴和竖条、行和条；能收成一行"]
  Canvas --> Card["TmCard 悬停卡（FloatingCard）"]
  Page --> Side["右栏 MapSide 侧栏"]
  Side --> Now["NowList 现在或回放"]
  Side --> Detail["TaskDetail"]
  Detail --> ND["NodeDetail"]
  Detail --> Confirm["ConfirmCard：停止、延后、取消、恢复、放开"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Bar,Theme,Legend,SF,Lower,Side,ND,Confirm shared
```

`FindBar` 里的查找框是共用 `SearchField`；断流、页面太多、重读失败的字用共用的 `connectionNoteText`，写在页条原因位（同旧页）。

### 0.3 读和写（一览）

- 首屏读：`goals/read`、`goals/display`、`tasks/query`、`lines/list`、`graph/hover`、`decisions/queue`、`activity/track`、`activity/calendar`（加 `HostGate` 的 `bootstrap`）。按需读：`goals/conflicts`（没给目标时挑目标）、`main/read`（之后加的工作）、`workflow/waits`、`executions/running-commands`、`executions/read`、`tasks/query`（某版计划）、`lines/archived`、`executions/list`、`lines/read`、`tasks/timeline`、`graph/detail`（共用 `readNodeDetail`）、`files/uncommitted`、`architecture/read`、`settings/snapshot`、`verification/round`、`goals/delivery`、`goals/overlap-gates`。细节见 §3。
- 写：`lines/read` + `controls/submit`（停止）、`tasks/hold/release`、`plans/propose` + `plans/apply`、`goals/overlap-release`、`workspaces/registration` + `lines/pin`、`activity/backfill`。细节见 §4。

### 0.4 用到的共用组件

`PageBar`（`tm`）、`ThemeToggle` / `useTheme`、`SearchField`、`ConfirmCard` / `useConfirmFocus`、`FloatingCard`、`TextParts`、`InlineText`、`Code`、`Button`、`Tip`、`MapLegend`、`MapSide` / `LowerSplit` / `useCanvasPan` / `bringNowIntoView`、`useBoxSize`、`useFolded`、`NodeDetail` 和 `readNodeDetail`、`nodeOf`、`optional`、`acceptedAtText`、`connectionNoteText`、`hrefOf`、`decideHrefOf`。布局用 `src/web/maps/` 的 `finishTree`、`crumbsOf`、`findUnder`、`flatOutline`（`page` 变体）、`posMap`、`posOf`、`taskSquare`，以及本页专用的 `dag.ts`、`track.ts`、`calendar.ts`、`time.ts`。

### 0.5 和旧页有意不同的地方

- `view`、`task` 进地址栏（replace，裁定 4）。
- 首屏的读按部分并行，请求顺序不再固定；路由集合和次数同旧页（E34-9 从“顺序相等”改成“包含且只读一次”）。
- 详情里参与、风险两段分页并行读，每段仍最多 10 页（Q7）。
- 详情读失败不让整页失败，只缺详情里读来的几行，2 秒后重读；`graph/hover` 回 `unavailable` 一律当没有（旧页只在没计划时这样）。lead 主路合并时收。
- 悬停卡用页内的 `TmCard`，不用共用 `HoverCard`：共用的空块不画，本页三块总画。lead 收。决定 121-178 起 DAG、大纲、轨道和年历的卡都交给共用的 `FloatingCard` 放。
- 决定 121-178 第 3 包：右侧栏是可拖、可收的检查器；DAG 和轨道之间能拖；画布能拖动平移、有“回到当前”；读法句子进图例浮层，图上只留状态、要处理的事和动作提示（侧栏没选节点时一行“点一个任务看详情”，大纲上方的说明只在回放时写）；节点详情摘要在前。旧页这些都没有。
- 空阶段的方格照旧画 `s-empty`（`maps/` 给的是 `s-none`，lead 定页面自己保留旧样子）。
- “需要你决定 n 张卡”“之后加的工作”是路由内跳转，不整页刷新、不重连变化流（Q9）。
- 主题存本机（裁定 15）；旧页本页一次有效。
- “撤销暂缓”用本页读到的目标工作区写（旧页用导航读的工作区，同一项目里是同一个）。
- 没有令牌时不进这页，显示共用的“没连上 Host”（裁定 5）。
- 节点详情和它的 `graph/detail` 读只留一份，主对话、需要你决定、计划、交付和本页都用（地图补齐包，`components/NodeDetail/`）。

## 1. 这页做什么

一个目标的完整任务图。三种视图：DAG（默认，上面是起点、最下面是目标验收）、大纲（目标 → 阶段 → 任务）、轨道（工作线 × 时间，加活动日历）。DAG 下方停一个“轨道小坞”（同一套轨道，矮一些）。右栏上半是“竖条所在时刻在进行的任务”，下半是选中节点的详情：依赖、后续、重叠、架构涉及的文件、参与的工作线，以及插手按钮（停止、延后、取消、恢复、撤销暂缓、放开同模块门）。拖动时间竖条可以回放某一时刻的任务状态。设计出处：HANDOFF 决定 25、26，UI-WORKBENCH §0。

没有 `goal` 时取第一个工作区里第一个没完成的目标。

## 2. 区块和组件树

见 §0.2。不搬：600 任务按阶段折框的死模板和图例折叠（见 §11）。

## 3. 数据（读）

代码在 `pages/TaskMap/queries.ts`。按部分分查询（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。悬停（DAG 节点、连线、大纲行、轨道条、日历格）**不发请求**，只用已读数据。

### 3.1 首屏（默认 DAG + 今天的小坞）

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| R1 | `bootstrap` | 无 | `HostGate` 读一次 | 范围 |
| R2 | `goals/read` | 每个工作区试一次 | 有 `?goal=` 时；`not_found`、`forbidden` 换下一个工作区 | 页条目标名、目标节点详情 |
| R3 | `goals/display` | `{goalRef}` | 同上 | 页条状态 |
| R4 | `goals/conflicts` | `{workspace}` | 只在没有 `?goal=` 时，用来挑第一个没完成的目标 | 只定目标 |
| R5 | `main/read` | `{goalId, cursor:null}` | 只在目标阶段是 COMPLETED 或 ACCEPTED_PARTIAL；失败不显示 | “之后加的工作” |
| R6 | `tasks/query` | `{goalRef}` | 每次；回答 `status: not_found` = 没有采用的计划；被拒仍是整页错 | DAG、大纲、右栏、详情 |
| R7 | `lines/list` | `{workspace}` | 每次 | 页条原因、负责、轨道行 |
| R8 | `graph/hover` | `{goalRef}` | 每次；`unavailable` 当没有 | 悬停卡的负责、同模块门名字 |
| R9 | `decisions/queue` | `{workspace, goalRef, sections:['waiting_answer'], page:{limit:100}}` | 有计划时；失败不显示 | “需要你决定 n 张卡” |
| R10 | `workflow/waits` | `{goalRef}` | 只在 R9 有卡时 | 页条“能做的任务都在等你” |
| R11 | `executions/running-commands` | `{}` | 只在有任务在跑时 | 悬停卡和详情的“正在跑”、停止按钮 |
| R12 | `executions/read` | 每个正在跑的命令的 Run | 同上；失败只当没在停 | “停止请求中” |
| R13 | `activity/track` | `{goalRef, from, to, cursor, limit:500}`，再按会话每 33 个一批 | 轨道默认开；窗口 = 今天 / 本周 / 全部，翻到底 | 轨道、“现在”列表、回放 |
| R14 | `activity/calendar` | `{scope:{kind:'goal',goalRef}, from, to, granularity, timeZone}`，按 15 分钟对齐切窗，≤14 天按小时、否则按天 | 同上 | 活动日历 |

默认首屏恰好这 9 个路由：bootstrap、goals/read、goals/display、tasks/query、lines/list、graph/hover、decisions/queue、activity/track、activity/calendar（E34-9）。

### 3.2 按需读

| # | 路由 | 什么时候读 | 给谁用 |
|---|---|---|---|
| R15 | `tasks/query {goalRef, planRef}` | 展开“另有已取消…”；按 PlanRef 缓存采纳时刻 | 已取消列表的日期 |
| R16 | `lines/archived` | 点“已归档 n 条”，或第一次进回放 | 轨道的已归档行 |
| R17 | `executions/list {goalRef, page}`（每页 100，翻到底） | 窗口 = 全部，或整页轨道 | 日历侧注“未排期 n” |
| R18 | `lines/read` | 窗口 = 全部时每条线头一次（取起点）；选中一条线时 | 已选条、条的悬停卡“记录” |
| R19 | `tasks/timeline {goalRef, cursor, limit:200}` | 竖条拖进过去（回到现在撤回） | DAG 回放、“现在”列表、详情“在 时刻：” |
| R20 | `activity/calendar`（那一天的小时）+ `activity/track`（那一天） | 年历里点一天 | 年历下钻的小时行 |
| R21 | `graph/detail` 四段：`summary`、`participants`（≤10 页）、`risks`（≤10 页）、`anomalies`（limit 20） | 选中一个任务；共用 `readNodeDetail` | 节点详情 |
| R22 | `files/uncommitted`（每工作区，路径 ≤100） | 同上，有实际改动文件时 | 详情文件的 +/− |
| R23 | `architecture/read {selection:{kind:'current'}}` | 同上，有计划/实际文件或模块风险时 | 文件按架构目录分组 |
| R24 | `tasks/query {goalRef, planRef}` | 同上，这行有处置改动时 | 关系里“处置”的日期 |
| R25 | `settings/snapshot` | 同上，有失败检查项时 | “更多”里的失败事实 |
| R26 | `verification/round {roundRef}` | 同上，检查轮序号 ≥2 | “更多”里的轮次链 |
| R27 | `goals/delivery {goalRef}` | 同上，且有节点审核卡 | “做完了，等你审” |
| R28 | `goals/overlap-gates {goalRef, page:{limit:50}}` | 同上；失败不画 | 关系里“同模块门”、放开按钮 |

R22–R28 是本页的附加读（节点审核、失败事实、轮次链、异常锚点、同模块门），借共用 `NodeDetail/read.ts` 的 `nodeOf`、`optional`、`acceptedAtText`。

## 4. 动作（写）

代码在 `pages/TaskMap/actions.ts`。失败的字只从 `api/error-text.ts` 取（或旧页的四句原文：停不了、补算不了两句、找不到工作区）。

| # | 触发 | 路由和参数 | 成功后 | 失败的字和位置 | 确认 |
|---|---|---|---|---|---|
| W1 | 详情“停止”→ 确认卡“取消执行” | 先 `lines/read` 找这条 Run 可用的 cancel 控制，再 `controls/submit`；范围 = Run 的项目 + 命令的工作区 | 卡立刻关；这个任务的停止灰掉直到写回；重读后“正在跑”写“停止请求中” | “这次执行已经结束，或现在停不了。”；`stopWriteTextOf`“刚有变化，等页面刷新后再点一次。”；其余 `writeTextOf`。显示在详情底部，**按任务记**，换任务不显示、回来还在 | 要。“取消这次执行？”+“它会在下一个安全点停下……改动和工作记录保留。”；焦点先落“不取消”；Esc = 不取消，焦点回“停止” |
| W2 | 详情“撤销暂缓” | `tasks/hold/release`，`input:{taskRef}`，`expected:[]`；`committed` 或 `unchanged` 都算成 | 暂缓行变成已撤销 | `writeTextOf`；按任务记 | 不要 |
| W3 | 详情“延后任务 / 取消任务 / 恢复任务”→ 确认卡 | `plans/propose`（`goalRef`、`basedOn`、草稿、理由）再 `plans/apply`，两次都钉目标版本；理由空则用按钮字 | 方格换状态；取消的任务移到“另有已取消” | `planWriteTextOf`（如“这个任务已经满足，处置不能再改。”“计划刚变过，等页面刷新后再点一次。”“有工作还在停下，等停下后再点一次。”）；按任务记 | 要。标题“延后这个任务？/取消这个任务？/恢复这个任务？”，进行中的写“进行中的执行会先停下。”，取消时点名下游验收；理由框可选，最长 2000 |
| W4 | “另有已取消 n 个…”里的“恢复” | 同 W3，`to='active'`，不带理由 | 回到图上 | 同 W3；显示在那一行后面，和详情不共用 | 不要 |
| W5 | 详情“放开 · 模块名”→ 确认卡 | `goals/overlap-release`，`{commandId, gate, revision, reason}`；回 `released` 才算成 | 同模块门那行消失 | `gateWriteTextOf`（“这道门刚变过，等页面刷新后再点一次。”“参谋已经记了约定，这道门已经过了。”）；显示在卡里，迟到的回答只落在发它的那张卡上 | 要。“放开同模块门？”；理由**必填**，空则“放开”灰 |
| W6 | 轨道行的固定钮、已选条“固定 / 取消固定” | 先 `workspaces/registration` 取版本，再 `lines/pin`，`{workspace, add\|remove:[{projectId, sessionId}]}` | 行排到最前，钉亮 | “找不到工作区。”或 `writeTextOf`；显示在已选条副标题处，直到下一次写成功 | 不要 |
| W7 | 日历侧注“补算这一段” | `activity/backfill {workspace, from, to, cursor}` 翻页到 `done`；遇 `retry_later` 先重读再报错 | 日历格补上 | “这台 Host 现在补算不了，稍后再试。”“有的记录这次读不了，稍后再点。”；其余 `writeTextOf`；显示在按钮旁 | 不要 |

- “在工作台里处理”是链接；“需要你决定 n 张卡”“之后加的工作”是路由内跳转。
- 在途按任务记：停止、撤销暂缓、处置、放开在途时按钮画灰且点击无效；别的任务照常能开自己的卡。在途时第二次点确认不发第二次。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`、`view`（dag / outline / lanes）、`task`（选中的任务）。地址里的任务不在了就回默认显示。
- 页内：固定（最多 3 个）；查找、标出、图例、关键路径、已取消展开、大纲展开和折叠、右栏“现在”收起、“更多”（换选中自动收起）；各种悬停（DAG 节点、连线、详情里悬停的依赖、大纲、轨道条和日历格）；时间竖条 `t`（null = 现在）；轨道的分组、窗口、选中的小时、年历选中的一天、收起的组、已归档、只看需要关注、重排计数、选中的线、冻结的顺序；写的在途和失败（按任务）。
- 本机（裁定 15）：主题；侧栏的宽（`workbench.mapSide.tasks`）、DAG 和轨道的比例（`workbench.dagTrackSplit`）、轨道收没收（`workbench.dagTrackFolded`，人亲手点了才记）（决定 121-178 第 3 包、W1）。侧栏收没收只在页里（裁定 P3a ①）。

## 6. 交互细节

- **键盘**：查找框回车选中第一个命中；Esc 照裁定 12：第一次清掉查找词并收起结果（含标出），第二次离开输入框。时间竖条（`role=slider`）：←/↓ 退 5 分钟，→/↑ 进 5 分钟，Shift 到 60 分钟，PageUp/PageDown ±60，Home/End 到窗口两端；到“现在”或之后就离开回放。确认卡：Esc = 不取消/不了，焦点回到打开它的按钮；打开时焦点落“不取消”；写在途时“不放开”不响应；没有焦点陷阱（共用 `useConfirmFocus`，以本页那份为准，裁定 12）。
- **焦点**：写失败后按钮重新可用时焦点回“停止”；处置同理。换选中节点时确认卡关掉，但这个任务自己的失败字保留。回放中打开的确认卡回到现在后不再出现。
- **悬停/聚焦**：DAG 节点、未排定、连线、大纲行、轨道条、日历格都出悬停卡（`role=tooltip`）。卡由 Floating UI 放：先开在右侧，放不下换左侧、下方、上方，不盖住被悬停的东西，留在画布里（决定 121-178；轨道和日历的卡第 3 包换过来）。悬停详情里的依赖/后续项，图上亮那条线。
- **侧栏**（决定 121-178 第 3 包）：右栏左边缘拖宽，240 到窗格一半、最多 640；标题栏“收起侧栏”收成右边细边，同一颗按钮“展开侧栏”回来，焦点留在按钮上；画布会窄于 400 时默认收起，详情里有节点时展开；≤960 一栏排时选中节点把详情滚进视野。没选节点时侧栏一行“点一个任务看详情”。
- **画布**：DAG 在空白处按住拖动平移（小手光标，动不到 4px 算点击），滚轮照旧、Shift+滚轮横向。“回到当前”把选中的、否则竖条时刻在做的第一个、否则最上一行第一个放到中间；这个视图的首屏也这样。名字截断宽跟着画布放宽（最宽 480）；汇入同一节点的几条线在它上方并成一段。
- **DAG 和轨道之间**：横线可拖（轨道至少 96，DAG 至少留 128）、↑ ↓、Home、双击；没拖过时轨道最多占 40%，行在里面滚。轨道能收成一行，收没收存本机。
- **图例**：页条“图例”开浮层，挂在当前视图的工具行下面、盖在图上，不盖“回到当前”和“收起侧栏”；不模态；“关闭图例”、再点“图例”、Esc 关，关上后焦点回到“图例”。
- **节点详情**：摘要在前（标题写全、状态、负责、“依赖 n · 后续 n · 计划要改 n 个文件”），路径写“目标 n / 阶段 / 任务”，目标节点有“目标原文”，长字段先两行；关系、返工、架构、参与是带个数的折叠段，“关系 n”和摘要行同一个数法（小修 F4），“返工 n”数下面列出的东西：任务数轮次，目标、阶段、批次数返工过的任务（收尾 K-M1）；侧栏窄于 22rem 时标签在值上面。
- **大窗格里**：从主对话的卡头、节点页这类地方跳到任务图时，大窗格的图按地址里的 `task` 选中。
- **点击**：单击节点选中（再点取消）；双击固定（最多 3 个，超出挤掉最早的）；大纲里组节点单击是展开/收起；“已满足 n 批”折叠行单击展开。
- **拖动**：轴上和竖条拖手拖竖条（指针捕获）；第一次拖进过去读一次回放，之后不再读。
- **滚动保持**：选中节点自动滚到可见（按视图和选中只滚一次）。重读不丢选中、展开、固定、窗口。
- **轨道顺序冻结**：打开视图、换分组/窗口/小时、开关已归档、只看需要关注、固定变化时排一次；看着时数据变了不重排，出“顺序已变 · 重新排序”。
- **定时器**：没有。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | 外壳 +“正在读取真实任务…”；视图按钮都不按下 |
| 没有工作区 / 没有目标 | 外壳 +“这个项目还没有目标。”，没有重试 |
| 目标没有采用的计划 | 外壳 + 目标名和状态字 +“这个目标还没有采用的计划。”，没有重试 |
| 首读失败 | 外壳 + 读失败码表的字 + “重试”（如找不到目标写“找不到这个目标。”） |
| 重读失败（已有数据） | 数据留着；页条原因位换成失败的字；2 秒后再读 |
| 断流 | 数据留着；原因位“连接断开，正在重连。”；2 秒后重连 |
| 页面太多 | 数据留着；原因位写“这台主机同时打开的页面太多……”；每 15 秒全部重读一次 |
| 没连上 Host | 共用的“没连上 Host”（裁定 5） |
| 回放 | 右栏、详情的“负责”“失败事实”加“（现在）”表示是今天的数 |
| 能做的任务都在等你 | 原因位写那句 |

本页断流、页面太多、重读失败的字写在页条原因位（同旧页），不用中栏顶的横条：本页没有中栏。

## 8. 跨页链接

| 去哪 | 带什么 |
|---|---|
| 主对话（“返回工作台”“在工作台里处理”） | `main?goal=<读到的目标>`；读失败时用地址栏的目标 |
| 计划页（“之后加的工作：n 条请求等你确认”） | `plan?goal=<当前目标>`，路由内跳转 |
| 需要你决定页（“需要你决定 n 张卡”） | `decide?goal=<当前目标>&all=1`：这个目标所在工作区的全部，不筛选（决定 121-178），路由内跳转 |
| 本页内：参与里的线、“在轨道里看它的工作线” | 切到轨道、按角色、打开那组、选中那条线；最后活动早于今天的切到“全部”并选那天 |

从别处进本页：主对话、目标页、计划页、需要你决定页、交付页右栏任务图的“整页查看”。都带 `?goal=`。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/TaskMap.test.tsx`（14 项，场景 `TaskMap.scene.mjs`）和 `tests/web/maps/TM-layout.test.ts`（9 项）；真 Host 冒烟 `tests/e2e/taskmap.e2e.test.ts`。编号沿用旧测试。

- **读和外壳**：首屏只读自己的路由、没有执行索引不写未排期（E34-9）；没有计划写目标名和无计划字、不给重试、视图钮不按下；找不到目标给重试；没有目标；断流写重连字、数据留着。
- **视图和地址**：DAG、大纲同名同状态，大纲进地址（E32-1、裁定 4）；选中出详情、`?task=`，“在工作台里处理”带目标（E3N-1）；悬停不发请求（E34-1）。
- **查找和需要关注**：“8 个，在 5 个阶段”、回车选第一个、Esc 清（E35-7、裁定 12）；需要关注标出两张、需要你决定卡跳过去，地址带目标和 `all=1`（E35-A，决定 121-178）。
- **回放**：拖竖条读 `tasks/timeline`，右栏和页条写那一刻（E35-2）。
- **轨道的写**：补算一次、固定线先读 registration 再写完整 SessionRef（E34-11、CU16 ⑥）；“全部”读执行索引（E34-9）。
- **详情的写**：撤销暂缓一次（P2-T34）；取消任务带理由和读到的版本、Esc 焦点回按钮（CU16 ③）；放开要理由、一次释放、行消失（GAPB-4）；停止卡焦点、Esc、一次 cancel、“停止请求中”（CU6）。
- **纯函数（`TM-layout`）**：DAG 不造边、隐含边、分层、空计划、路径；“未知”句（决定 49·03）；夏令时的小时数；结果字；收起组的并发深浅；汇入同一节点的线并成一段（决定 121-178 第 3 包，按手算坐标）。
- **决定 121-178 第二批**：“怎么读”在图例浮层里、轨道只写“竖条在现在 hh:mm”；详情摘要在前、“关系 n”和摘要行对得上（含正在跑的任务，F4）、大纲根节点的“返工 n”等于下面列出的条数（K-M1）、归属写“目标 1”、大纲树根不露反引号（`TaskMap.test.tsx`）；大窗格里按外面改的 `task` 选中（`big-pane.test.tsx`）；侧栏默认收起和选中展开、DAG 拖动平移和首屏的当前节点、轨道收起后刷新还在、键盘收起展开焦点留在按钮上、侧栏拖窄后长字段出“展开”（`tests/e2e/map-frame.e2e.test.ts`）；图例浮层的位置、名字放宽到 480、轨道卡浮动（`map-text.e2e.test.ts`）；DAG 可见：1440×900@13、1280×768@13、1280×600@13、1024×600@10 四格都有点得到的节点（`breakpoints.e2e.test.ts`）。

没逐条重写的（靠场景截图逐对一致和 view-model 现有纯测试兜）：轨道条和咨询的细节（E34-4/5）、日历跨年/夏令时的界面（E34-7）、处置日期（E34-12）、E35-3/4/5 的各句、详情的文件行（E36/E37/E38）、NRU、GAPA2、两工作区同名（E3X）、第二工作区（E34C-1）、429 和令牌（E3N-2，由 api 层的测试管）。切换包删旧测试时会列出哪些行为没人接住，交 lead 定。

## 10. 样式

- 本页 CSS `pages/TaskMap/taskmap.css`，前缀 `:where([data-page="tasks"])`（根是 `.tm:where(...)`）：`.tm` 整页 flex 列、`.tm-bar` 48px 页条、`.tm-body` 左右两块、`.tm-canvas`、`.tm-side` 可滚（宽度见下）、查找和需要关注、回放淡化 `.dg-node.is-faint`、年历网格 `.cal.yr`、在途灰、关系键列宽、≤960px 单列。
- 决定 121-178：`.tm` 和 DAG 画布 `.tm-canvas.is-dag` 用 `overflow: clip`（DAG 在 `.dg-scroll` 里滚）。页条一行只缩目标名，“任务图”三个字不缩，状态词和原因进 `.tm-goal` 的悬停；大窗格窄于 59rem 时原因整段不画，状态词留着。需要关注的一条只有任务名缩、带省略号，方块和状态词不缩，悬停写“名字 · 原因”。关键路径说明加悬停。页条的目标名写“目标 n · 名字”，去掉行内记号；大纲的树根用 `InlineText` 画（第 3 包），不露反引号。
- 决定 121-178 第 3 包：侧栏宽度只由 `MapSide` 写的 `--side-w` 给，CSS 只留 `clamp(15rem, var(--side-w), min(40rem, 50%))`（问题表 E11）；DAG 下的轨道（`.dg-dock`）没拖过时最多 40%，限高时只让行区让出地方，工具行和已选行不被压扁；`.dg.is-main` 在画布里居中；窄侧栏里标签在值上面、路径一段太长时折行（kit.css 的 `.d-dl` 容器查询）。
- 理由框 `.dc-field/.dc-input` 和 `body` 规则在 `styles/shared.css`。
- 用到的 kit.css：方格（含空心）、按钮、`.seg`、`.search`、右栏 `.legend/.detail/.d-*/.crumbs/.qlist`、`.hcard`、方格树 `.tree/.g-outline`、`.decision/.dc-*`、轨道 `.tl/.lane/.tl-b/.tl-link/.tl-mark`、日历 `.cal*`、DAG `.dg*`、工作线 `.wl*`、聚焦淡化、状态色。
- 布局：DAG 节点、连线绝对定位（坐标来自 `maps/dag.ts`），悬停卡由 `FloatingCard` 放；轨道用百分比 `left/width`；右栏是可拖的侧栏（240–640，决定 121-178 第 3 包）；页条 48px。

## 11. 示例数据和死代码（不搬）

- 旧页本来就没有示例数据；没有令牌时显示共用的“没连上 Host”。
- 死模板：600 任务按阶段折框（`dag.clusters`、`dag.counts`、批次格）、恒为假的 `legendFold`、从不设置的 `dgOpen`、`fieldHasValue` 的无数据分支、“运行中”兜底。
- 和别的板逐字重复的方法收进 `src/web/maps/` 和共用件。

## 12. 边角功能

主路：DAG、大纲、详情（状态、原因、依赖、负责、参与）、停止、在工作台里处理、需要关注。已批准但离主路远的（决定 25、26 批过，不删）：轨道整页和活动日历、时间竖条回放、关键路径、未排定带、已取消列表与恢复、节点固定、工作线固定、轨道的分组和过滤、异常锚点、同模块门放开、撤销暂缓、图例、主题。

已定（裁定 9、23）：能用的都搬，这次不藏。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 3,840 行（模板约 662、板内样式 73、逻辑约 3,086；没有示例） |
| 新页生产代码 | 页包约 2,910 行：`TaskMapPage` 533、`queries.ts` 444、`model.ts` 352、`Track.tsx` 266、`track-view.ts` 238、`detail.ts` 207、`OutlineView` 197、`DagView` 189、`actions.ts` 158、`TaskDetail` 130、`taskmap.css` 61、`FindBar` 56、`TmCard` 42、`NowList` 40；纯计算 `maps/dag.ts` 223、`track.ts` 361、`calendar.ts` 250、`time.ts` 101 |
| 新页测试 | `TaskMap.test.tsx` 219、`TM-layout.test.ts`、`taskmap.e2e.test.ts` 46 |

## 15. 已定和待定

1. **地址栏**：已定，`view` 和选中的任务 `task` 进地址（replace，裁定 4）；竖条时刻、固定留在页内。
2. **失效粒度**：已定，按项目过滤、按 kinds 失效，拿不准的算全部（裁定 6，表在 [foundation.md](../foundation.md) §3.6）。
   - **待定**：轨道的读在执行频繁时要不要另外节流。现在没有。
3. **注记栏**（UI-WORKBENCH 121-173：节点详情里的“注记”、目标和阶段的“当前理解”）：已定，这次不做，排在第 3 波。
4. **“需要你决定 n 张卡”带不带目标**：已定（决定 121-178），带目标和 `all=1`：`goal` 定需要你决定页读哪个工作区，`all=1` 表示看这个工作区的全部目标、不筛选。原来不带目标时，需要你决定页读的是第一个工作区。
5. **主题**：已定，全局、存本机（裁定 15）。
6. **600 任务按阶段折框**：已定，死模板不搬；等计划大到需要时再按决定 26 重做。
7. **详情读**：已定，参与、风险两段并行读，每段保留最多 10 页（裁定 7）。
8. **没连上**：已定，用共用的“没连上 Host”页（裁定 5）。
9. **整页跳转**：已定，用路由内跳转，不重连变化流（单页应用）。
10. **单页应用的路由和 Host**：已定，地基包里做了：Host 对 `/workbench/<页>` 一律回 `index.html`（[foundation.md](../foundation.md) §4）。

另外 lead 在主路合并时收的：页内 `TmCard`、`graph/hover` 的 `unavailable` 当没有、详情读失败不拖垮整页、空阶段方格保留 `s-empty`。

## 来源

- 规格原稿：任务图页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/TaskMap.dc.html`、读写在 `src/ui/boot.ts` 的 `readTaskMap` 家族、轨道读和本页的七个写（已删，见 be2163fc）。
- 施工：任务图页包（DAG、轨道、日历、时间的纯计算进 `src/web/maps/`）；主路合并时并入；地图补齐包把节点详情和它的读收成一份。
