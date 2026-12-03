# 计划页（plan）：方案选择与迭代

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q6：右栏任务详情和架构详情里的“在对话里问”。旧页数据模式下点了没效果，新页没画；要不要接成“引用这个节点”发给秘书。

## 0. 做成的样子

地址 `/workbench/plan?goal=&lineProject=&lineSession=`。代码在 `src/web/pages/Plan/`，路由表 `pages/rebuilt.ts` 里 `plan` 一行懒加载 `PlanPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `PlanPage.tsx` | 路由页。读地址（没带 `goal` 时用读到的补上，replace）；页内状态（对话/轨迹、显示档、展开的块、草稿和引用、卡位、停止失败、右栏地图的选中）；外框里放左栏、中栏 `PlanCentre`（页头、对话或轨迹、底部的目标栏 + 决定卡 + 输入框，或线视图）、右栏 `PlanPanel`。采用遇到“正在停下受影响的工作”时按目标记在页内，受影响的任务停了就用新请求号再采用一次；离开本页不续等。采用成功后候选关闭，那一版画成只读“已采用”卡。决定 121-178：页头的目标名是短标题，用 `InlineText` 画，放不下时只有它缩；中栏窄于 32rem 时对话 / 轨迹和显示档收进“…”。底部放在共用的停靠区 `Dock` 里，决定卡开着时限高。 |
| `queries.ts` | `usePlanRead`（和 `goalRefOf`）：导航读、`main/read` 第 1 页、卡队列（`decisions/queue` 翻到底，加卡上别的目标的 `tasks/query`）、最新一轮方案的候选和候选卡、`plans/versions`；轨迹页签开着才读 `sessions/history`。互不依赖的并行；转换用 view-model 的 `adaptMain` + `adaptPlan`。 |
| `actions.ts` | `usePlanWrites`：确认目标卡、选方案、采用、问秘书、在对话里改方案、停止查询型命令。失败抛 `PlanWriteError`（`keep`：采用撞上 busy 时这句留到下一次采用或发送）。卡的答复和问秘书用 `DecisionCard` 的写 hook。 |
| `PlanThread.tsx` | 对话列：你的话、回答（`AgentProse`：按 Markdown 画，计划回答给摘要和候选任务，原文折起）、平台内部的轮次（路由轮、被并进的追问，各是一条系统行，和主对话同一份 `conversationOf`）、每一轮的 Run 块（自己读步骤，活的开着时 5 秒重读）、首读失败的一行和重试；版本行、计划通知、缺项行（“让秘书补检查”预填输入框）；轨迹页签的原始记录表。决定 121-178 第 5 包：对话和轨迹都在共用的正文列（`ReadColumn`）里；版本说明用 `InlineText` 的 `wrap`，画出行内代码、整句折行（秘书的长句截一行只剩二十几个字，裁定 P5a ③，问题表 C9）；轨迹说明是一行带“知道了”的提示（`Hint`，`plan-trace`）。 |
| `PlanCards.tsx` | 冲突卡、目标卡（自治档菜单只有草稿那一档能点）、方案卡（这一版改了什么、选项、任务/检查、在对话里修改、采用方案 X）。方案说明按 Markdown 画；选中方案的事实用决定卡的 `FactValue`（任务书文件名在卡里换行，“会装上的检查”命令用 `Code`）。决定 121-178 第二批：目标卡的草稿目标按 Markdown 画（它是目标全文，人要确认的就是它）；冲突卡的三个选项带说明（`CONFLICT_HOW`），卡名和问秘书的引用是“目标 3 与目标 2 冲突”，选项组读屏名“怎么处理冲突”（W10）。 |
| `PlanMap.tsx` | 右栏两张图：任务图是“目标 → 阶段 → 梳子上的任务”，放不下时可拖；架构图分当前工作 / 全部，冲突卡点亮两个目标都要改的文件。悬停卡、节点详情（树上先画，任务的详情用共用的 `readNodeDetail` 读，读到后换成读到的）、节点页签、本页的工具行和图例。决定 121-178 第二批：图例是共用 `MapLegend` 浮层（内容 `planLegendOf`），关上后焦点回“图例”；节点详情的路径用共用的 `crumbRow`（目标写“目标 n”，悬停全名，问题表 A7）；悬停卡的归属写“目标 n”；架构树的根写项目名；工具行的 × 是共用 `Button`；架构图范围行的说明截短时悬停是全文（`title`，共用规则 1，收尾 K-M2）。 |
| `plan.css` | 旧板 `<style>` 里本页独有的规则，前缀 `:where([data-page="plan"])`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。

```mermaid
flowchart TB
  Page["PlanPage"] --> Shell["AppShell：split"]
  Shell --> Rail["RailContainer 左栏：ownGoal、decideCount"]
  Shell --> Centre["PlanCentre 中栏"]
  Shell --> Panel["PlanPanel 右栏：收起时不挂"]
  Centre --> Conn["ConnectionNote"]
  Centre --> LV["LineViewContainer：开着线时"]
  Centre --> Head["CenterHead：目标名（InlineText）、秘书、自治档"]
  Head --> HeadParts["ConvTabs、DensityMenu（窄时“…”）、PanelToggle"]
  Centre --> Thread["PlanThread 对话"]
  Thread --> Conv["UserBubble、AgentProse、SysLine"]
  Thread --> Runs["ThreadRun：RunSteps、useRunSteps"]
  Thread --> Cards["PlanCards：冲突卡、目标卡、方案卡"]
  Cards --> AM["AutonomyMenu"]
  Centre --> Trace["轨迹原始记录表"]
  Centre --> Dock["底部：Dock 停靠区"]
  Dock --> GoalBar["GoalBarContainer"]
  Dock --> DCard["DecisionDock → DecisionCard"]
  Dock --> Comp["Composer"]
  Panel --> Aux["AuxPanelContainer"]
  Aux --> Maps["PlanMap：任务图、架构图，MapThumb、HoverCard、FullPageLink"]
  Aux --> ND["NodeDetail"]
  Aux --> Tools["文件、文件页、命令、Diff"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,Conn,LV,Head,HeadParts,Conv,AM,GoalBar,DCard,Comp,Aux,ND,Tools shared
```

### 0.3 读和写（一览）

- 读：导航读（和左栏、目标栏同一份）、`main/read` 第 1 页、`decisions/queue`（翻到底）+ 卡上别的目标的 `tasks/query`、`plans/request-candidate`、`decisions/candidate-card`、`plans/versions`、`sessions/history`（轨迹开着时）、每个 Run 块自己的步骤；线视图的读（开着线时）；右栏的读（开着的页签）。细节见 §3。
- 写：`goals/confirm-draft`、`requests/select-idea`、`plans/apply`、`requests/submit` + `requests/read`、`requests/ask`（regenerate）、`queries/cancel`；卡的 `decisions/answer` 和问秘书用 `DecisionCard` 的写 hook；目标栏、线视图、右栏的写由各自共用组件管。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（split，`usePanel`）、`RailContainer`、`useNav`、`CenterHead`（`titleNode`、`secondary`、`more`）、`ConvTabs` / `convMoreGroup`、`DensityMenu` / `densityMoreGroup`、`PanelToggle`、`Dock`、`GoalBarContainer`（`onCardChange`：确认卡开着时收起输入框）、`DecisionCard` 和 `useAnswerCard`、`useAskCard`、`FactValue`、`Composer`、`SysLine`、`UserBubble`、`AgentProse`、`useStickToBottom`、`InlineText`、`Markdown`、`RunSteps`、`useRunSteps`、`densityFlags`、`LineViewContainer`、`AuxPanelContainer` / `useAuxState`、`MapThumb` / `usePanZoom`、`HoverCard`、`NodeDetail` / `readNodeDetail`、`FullPageLink`、`AutonomyMenu`（展示组件）、`ConnectionNote`、`PageLoading`、`Icon`。

### 0.5 和旧页有意不同的地方

- 中栏开着的线进地址（`lineProject`、`lineSession`，replace，裁定 4）；线已不在左栏里就回主对话。
- 不画灰着写“还没接通”的控件：目标卡范围、约束的“明细”，方案的“风险”，版本行的“展开”，决定卡的“在架构图里看”和其余没接通的动作、步骤型主按钮（裁定 9）。
- 页头的自治档读目标自己的档位（Q10）；旧页只在有目标卡草稿时显示草稿的档。
- 项目名读 bootstrap（裁定 11）；设置链接带 `from=plan`（裁定 3）。
- 开页滚到对话底部（裁定 16）。
- 首读失败（如 `main/read` 读不到）时，导航读成功的部分照画：左栏、目标栏、右栏都在，只有中栏顶上一行失败的字和“重试”。旧页整页读失败、左栏空。
- 断流、页面太多、重读失败只在中栏顶的 `ConnectionNote` 说一次；目标栏原因位不再重复（lead 主路合并时定）。
- 左栏目标行不再带“目标 n ·”前缀（左边已有序号列，lead 定）；未来目标画空心格；线的词是两段（共用左栏的写法）。
- 没有采纳的架构时，右栏架构图“当前工作”写旧页那句（“现在没有执行中……切到‘全部’看整棵树”），“全部”写“还没有采纳的架构”（lead 定照旧页原文）。
- 示例残留不搬：架构图“目标 1 也在改”、任务详情的“重叠”行（用的是示例目标 1 的文件表）、“这一版的改动”开关。
- 详情里的“在对话里问”没画（Q6 待定）；“新标签打开”少了 title（共用 `NodeDetail` 的动作不带 title）。
- 采用后的自动再采用按目标记在页内，离开本页不续等（Q7）。
- 任务详情的读用共用的 `readNodeDetail`（合并时统一第 9 条）；本页把读到的详情摆成 `NodeDetail` 的 props 那一步留在页内。
- 卡队列读 `readCards` 留在本页，不并进共用的 `useDecisionQueue`：本页只读本目标的卡、加别的目标的 `tasks/query`，读法不同（lead 定）。

## 1. 这页做什么

- 一个目标从“人提需求”到“方案采用”的那一段：目标冲突要人选怎么处理，秘书起草的目标卡要人确认，秘书给 2–3 个方案要人选、在对话里改、采用。采用后右栏的任务图换成这个目标已采用的计划。
- 中栏是秘书主对话（和主对话同一份对话读），多了冲突卡、目标卡、方案卡、版本行、计划通知和“缺项”行；也能在中栏打开一条工作线（线视图）插手。
- 没有 `goal` 时用导航读选第一个没结束的目标，写回地址。
- 进来的入口：任务图页的“之后加的工作”（路由内跳转）。

## 2. 区块和组件树

见 §0.2。整页五列网格：左栏 | 分隔 | 中栏 | 分隔 | 右栏。本页自己的组件是冲突卡、目标卡、方案卡（这一版改了什么、选项、任务/检查、卡脚）、缺项行、版本行、本页的 Run 块外形、右栏两张图的组装和工具行、图例。

## 3. 数据（读）

代码在 `pages/Plan/queries.ts`。一个接口一个查询，互不依赖的并行（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1 | `bootstrap` | — | `HostGate` 读一次 | 工作区、能不能跑命令 |
| 2 | 导航读（`goals/list`、`goals/display`、`lines/list`、`goals/adviser-queue`、`decisions/queue` 计数、`lines/archived`、`tasks/query`） | 见 `components/Rail/queries.ts` | 左栏那份 | 左栏、目标栏、页头 |
| 3 | `main/read` | `{goalId, cursor:null}`，只读第 1 页 | 每次；`not_found` 读成空 | 对话 |
| 3b | `decisions/queue`（翻到底）+ 卡上别的目标的 `tasks/query` | 本目标的卡 | 一个组合查询（`readCards`）；失败只藏卡 | 决定卡 |
| 3c | `executions/steps`、`executions/running-commands` | 每个 Run 块 | 块自己读（`useRunSteps`）；活的开着时 5 秒重读 | Run 块 |
| 3d | `sessions/history` | 秘书线 | 只在轨迹页签开着时 | 轨迹 |
| 4 | 线视图的读 | 线键 | 只在中栏开着线时（共用 `LineViewContainer`） | 线视图 |
| 6 | `plans/request-candidate` | `goalRef`、最新一轮有方案的请求根 | 有方案轮时；失败只让方案卡说“还没接通”、采用灰 | 方案卡 |
| 7 | `decisions/candidate-card` | `goalRef`、`proposalRef` | 读到候选时；失败只记日志 | 方案卡选中项的 kv |
| 8 | `plans/versions` | `{goalId, limit:50, cursor:null}` | 每次；`not_found` = 空 | 版本行、工具行“已采用的计划 · 第 n 版” |
| 9 | 右栏：任务图的树（来自导航读的 `tasks/query`）、选中任务的详情（共用 `readNodeDetail`）；`architecture/read`、`architecture/work-scope`；文件、文件页、命令、Diff 的读 | — | 只读开着的那个页签；右栏收起时整个不挂、不读 | 右栏 |

- 最后一步 `adaptPlan` 在 `adaptMain` 的结果上加：右栏任务图上有哪些任务、目标卡（最新一轮的草稿和已确认行）、方案卡、版本、缺项行、计划通知、只数本目标的“需要你决定”、目标栏控制。
- 页内的特殊状态：采用成功后，读到候选已关闭时把刚采用的方案画成只读“已采用”卡；`plans/apply` 回 `busy: stopping_affected_work` 时记下这次采用，每次读完看受影响的任务停没停，停了就用新请求号再发一次（等待时方案卡脚注写“采用中…”）。

## 4. 动作（写）

代码在 `pages/Plan/actions.ts`。失败的字从 `api/error-text.ts` 取，写在中栏输入框脚注；线视图的失败写在线的输入框脚注。每次写新的 `requestId`/`commandId`；`expected` 版本取自“上一次成功的读”。

| 触发 | 路由 | 参数 | 成功后 | 失败的字 | 确认 |
|---|---|---|---|---|---|
| 冲突卡选一项后“确定” | `decisions/answer`（`useAnswerCard`） | 卡的 source、selection（按两个目标的顺序算）、pins | 重读，冲突卡消失 | `cardWriteTextOf`：撞版本“这张卡依据的事实刚变过，等页面刷新后再看一次。”；其余 `writeTextOf` | 没选不发（按钮灰） |
| 冲突卡“问秘书” | 不写；输入框上方挂“引用：两个目标”，发送时走 `useAskCard` | — | — | — | — |
| 冲突卡“在架构图里看” | 不写；右栏切架构图“全部”，点亮两目标重叠的文件 | — | — | — | — |
| 目标卡“确认目标卡” | `goals/confirm-draft` | `commandId`、`round`、`index` | 重读；留在本页，不换目标 | `writeTextOf` | 否 |
| 目标卡“在对话里修改” | 不写；输入框挂“改目标卡：发出后交给秘书处理”；发送时 `requests/submit` 接着那个请求、不带目标 | — | — | — | — |
| 方案卡点一个方案 | `requests/select-idea`，只认 `queued` | `commandId`、`round`、`index` | 选中项展开 | `writeTextOf` | 否 |
| 方案卡“采用方案 X” | `plans/apply` | `proposalRef`、`expectedProposalRevision`、`decisionRefs:[]`；`expected` 只钉目标的版本 | 候选关闭后画只读“已采用”卡 | `planWriteTextOf`：`busy:stopping_affected_work` 不算失败，改成自动再采用；撞版本先重读再写“计划刚变过，等页面刷新后再点一次。”；其他 busy 原因各一句；busy 的字保留到下一次采用或发送 | 否；有 issues、已过期、采用中时按钮灰 |
| 自动再采用（没有按钮） | `plans/apply` | 同上，新请求号 | 重读 | 失败写一次到脚注 | — |
| 方案卡“在对话里修改”→ 发送 | `requests/ask`（regenerate）+ `requests/read` | 最后一轮已答的轮次、`proposalRef`、`revision` | 重读 | `writeTextOf` | — |
| 输入框“发送”普通消息 | `requests/submit` + `requests/read` | 文字、文件引用 | 本地先挂你的气泡和秘书回答，读回同一根后去掉；已发的文件引用从草稿移走 | `writeTextOf` | 空草稿不发 |
| 带卡引用发送 | `useAskCard`（`requests/ask` 或 `requests/submit`） | 卡的请求、pins | 同上；文件引用留在草稿 | `writeTextOf` | — |
| “让秘书补检查”（缺项行、决定卡的 speak 主按钮） | 不写；关掉盖住输入框的卡，把一句话预填进空输入框，焦点进输入框 | — | — | — | — |
| 底部决定卡主按钮（answer 类） | `decisions/answer` | 选中的 option | 卡关闭、重读 | 关卡，字写到脚注 | 选择题没选时灰 |
| 目标栏 暂停 / 继续 / 取消 / 重新入队（复制） | 共用 `GoalBarContainer`（`goals/control`、`goals/copy-draft`、`goals/copy-confirm`） | 同主对话 | 重读 | 画在目标栏或卡里 | 取消、复制要确认 |
| 线视图的控制和发送 | 共用 `useLineActions` | — | — | 线的脚注 | 取消要确认 |
| Run 步骤“停止”（查询型命令） | `queries/cancel` | `queryRunRef` | 清掉那行的失败字 | 那一步后面的红字 | 否 |
| 右栏文件页保存、命令运行/取消 | 共用右栏 | — | — | — | — |

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`、`lineProject`、`lineSession`。
- 页内：对话/轨迹；各 Run 块展开、目标卡的明细、方案卡的任务/检查展开（换显示档时清掉）；自治档菜单；方案的本地预选、冲突卡选项；输入框（草稿、正在改目标卡或哪个方案、卡引用、文件引用、发送中、失败字和要不要留、本地气泡）；底部决定卡的开合、位次、选项、详情；目标栏的确认卡开着时收起输入框；按目标记的采用等待和“已采用”卡；右栏的页签、地图选中、悬停、固定、架构图范围。
- 本机（裁定 15）：主题、显示档、两栏宽度、右栏开合。

## 6. 交互细节

- **Esc**：目标取消确认卡、重新入队对话框、线视图取消确认卡里按 Esc = “不取消 / 不复制”，焦点回到打开它的按钮；卡一打开，焦点落在“不取消 / 不复制”；没有焦点陷阱（共用 `ConfirmCard`）。
- **回车**：单按 Enter 换行；Ctrl/⌘+Enter 发送，中文输入法组字时不算（决定 121-178 第 5 包，重开裁定 16，共用 `Composer`）。
- **焦点**：“让秘书补检查”后焦点进输入框。
- **悬停**：左栏线行出悬停卡（靠下的几行卡向上弹）；右栏树节点出悬停卡；方案卡里任务名和“这一版改了什么”的行悬停时点亮右栏任务图里那个任务；线视图控制按钮和两种发法悬停出说明卡。
- **拖动分隔**：共用外框（左栏 180–360px，右栏至少 360px、中栏至少留 360px）。
- **停靠区**：底部的决定卡开着时停靠区限高，卡头和按钮留在屏上，只有卡的正文滚；横分隔可拖高，拖过的高度记在本机（决定 121-178 规则 3）。
- **窄中栏**：页头只缩目标名；中栏窄于 33.75rem、28.75rem 时浅字依次不画，窄于 32rem 时对话 / 轨迹和显示档收进“…”（决定 121-178）。
- **右栏树**：右键开节点页签；放不下的树可拖动、滚轮平移，“回到起点”复位。
- **滚动**：开页滚到底；人在底部时新消息跟着滚（裁定 16）。
- **定时器**：展开的活 Run 块只重读它自己的步骤，5 秒一次（裁定 7）。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 加载中 | `PageLoading`，不画成空 |
| 项目没有目标 | 中栏标题空；右栏任务图注“还没有目标” |
| 没有采用的计划 | 右栏任务图注“这个目标还没有采用的计划” |
| 没有采纳的架构 | “当前工作”写旧页那句，“全部”写“还没有采纳的架构” |
| 首读失败 | 中栏顶一行失败的字加“重试”；导航读到的左栏、目标栏、右栏照画 |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote`（只说一次） |
| 没连上 Host | 共用的“没连上 Host”（裁定 5） |
| 右栏读失败 | 那一页的注写失败的字 |
| 候选读失败 | 方案卡状态“还没接通”，采用灰 |

## 8. 跨页链接

| 从哪 | 去哪 | 带什么 |
|---|---|---|
| 左栏别的目标、请知悉、别处的“需要你决定” | 主对话 | `?goal=<那个目标>` / 当前目标（左栏规则 `ownGoal`：本页的目标是静的亮行，开着线时是回主对话的按钮，未来目标是静的） |
| 左栏已完成的目标 | 交付页 | `?goal=`（裁定 18） |
| 左栏“设置” | 设置页 | 当前页的全部查询 + `from=plan` |
| 右栏任务图“整页查看” | 任务图页 | `?goal=`；地址没有目标时用读到的（P16-6） |
| 右栏架构图“完整架构图” | 架构图页 | `?goal=`（N51） |
| 线视图“整页查看” | 成员页（没有任务的线）或执行链页（有任务的线） | `goal`、`lineProject`、`lineSession` |
| Run 块“看原始记录” | 对话里的轮次 → 成员页；线里思考被截断的 Run → 执行链页 | 同上 |

## 9. 测试钉住的行为

新测试在 `tests/web/pages/Plan.test.tsx`（场景 `Plan.scene.mjs`），编号沿用旧测试；真 Host 冒烟 `tests/e2e/plan.e2e.test.ts`。

- **外框和对话**：读到的目标照画、没有示例字，“需要你决定”只数本目标，别的目标链到主对话（PA-S1、PA-01、PA-02）；你的话是气泡，回答是秘书的行，每轮的 Run 块读自己的步骤（PA-06）；Run 块点开显示步骤、“再看 50 步”“看原始记录”（A6）；“轨迹”只读一次秘书线的原始记录，显示时间、类型、编号（PA-05/07）；左栏线行在中栏打开线、写进地址，“回到主对话”不写（PA-02、E3P-7）；“整页查看”在地址没有目标时取读到的目标，“完整架构图”保留目标（P16-6、N51）。
- **冲突卡和目标卡**：冲突卡写出前一个目标和重叠，没选就点“确定”不发（PA-10/13）；“问秘书”引用两个目标、不带文件名、不发（PA-14）；“在架构图里看”在“全部”上点亮两个重叠文件（E3P-8 ④）；草稿写目标、验收、草稿的档位，从已完成目标开的请求写清确认它意味着什么（PA-20/21、④）；“确认目标卡”确认那一轮的第 0 份草稿、留在本页（PA-22）；目标卡“在对话里修改”接着那个请求发、不带目标（PA-23）。
- **方案卡和采用**：方案卡数出方案，活候选写这一版改了什么和它的检查（PA-30/32）；选第二个方案对那一轮发 `requests/select-idea`（PA-31）；“采用方案”只钉目标版本，遇到“正在停下受影响的工作”等受影响的任务停了，用新请求号再采用（PA-33、③）；采用撞版本显示那句、不加版本行（P09-3）；过期的候选写原因、“采用”不发（②、RD-8）；“在对话里修改”以候选为卡再问产生它的那一轮（PA-34）；末尾依次是版本行、不带机器前缀的偏差通知、缺项行（⑤、E3N-CU6）；“让秘书补检查”预填空输入框、光标进去、不发（121-171）。
- **底部和右栏**：目标栏的“需要你决定”打开本目标的第一张卡，“稍后处理”让输入框回来（PA-50）；没有轮次的卡上“问秘书”在卡的目标上发新请求（PA-53）；任务图把采用的计划挂在目标下，改动行和地图行打开那个任务（E3P-8 ①③）；隐藏右栏后地图不再读（E3P-8 ①）；没有采纳的架构时“当前工作”写旧页那句（lead 12-01）。

- **决定 121-178 第二批**：目标卡的草稿目标按 Markdown 画（`text-render.test.tsx` 的“plan: the goal card’s draft Goal is Markdown”）；节点详情路径有“目标 1”、悬停全名（`Plan.test.tsx` 的 E3P-8）；关上图例焦点回“图例”（`Plan.test.tsx` 的 E6、E8）；冲突卡标题“目标 1 与目标 2 冲突”（`Plan.test.tsx`）；架构图范围行的说明悬停是全文（`Plan.test.tsx` 的 E3P-8 ④，K-M2）。
- **决定 121-178 加的**：计划回答画成摘要、方案说明按 Markdown 画、路由轮和被并进的追问各是一条系统行（`text-render.test.tsx`）；页头写短标题、标题里的行内代码画成代码（`text-spread.test.tsx`）；“…”里的对话 / 轨迹做原页签的事（`head-more.test.tsx`）；用量和偏差的 token 分位（⑤，2,100,000）；任务书文件名在卡里换行、计划页对话不横向滚（`tests/e2e/shrink.e2e.test.ts`）。

没在本页重测的：目标栏的暂停、继续、取消、重新入队（PA-41/42/43、P04-6，共用目标栏的测试管）；线视图的控制（线视图的测试管）；文件页的引用（G5b-2/3，共用右栏的测试管）。

## 10. 样式

- 本页 CSS `pages/Plan/plan.css`，前缀 `:where([data-page="plan"])`：目标卡两列网格 `.gc`（64px 键列）；自治菜单 `.menu.at-left`、两行菜单项；方案卡细节 `.pd`、`.pd-ref`、`.xp*`（收起时同一行，展开占一整行）、`.opt-kv`；右栏工具行 `.ptools .pmeta`；左栏工作线计数。中栏窄于 540/460px 时依次藏页头副标题的两条容器查询，决定 121-178 挪进共用的 `components/CenterHead/center-head.css`，标题先缩的页头（主对话、计划、交付）都照它。
- 共用的：任务图缩略 `.tp-*` 和勾选 `.dc-check*` 在 `styles/shared.css`；`body` 规则也在那里。
- 用到的 kit.css：外壳、左栏、页头与显示档菜单、对话、方案卡 `.plan/.opts/.opt/.plan-foot/.plan-line/.plan-delta`、底部、右栏、方格树、缩略图、线视图、状态色。

## 11. 示例数据和死代码（不搬）

- 示例模式的起点预设、示例方案模型、目标 2 的示例时钟与线、77KB 的示例仓库目录串和语义层、模拟秘书回答、示例仓库分支、工作线示例快照、示例渲染的中栏和左栏部分（合计约 1,900 行，约 38%）。
- 数据模式里也在跑的示例残留：架构图“目标 1 也在改”和任务详情“重叠”行、“这一版的改动”开关。
- 详情的“在对话里问”：数据模式下没效果，没画（Q6）。

## 12. 边角功能

主路外的：轨迹页签、显示档、计划通知、右栏的文件页编辑、命令、Diff、节点页签、多个命令页、放大、拖宽、缩略图平移、图例、中栏线视图（插手主入口在成员页和执行链页）、重新入队复制对话框。

已定（裁定 9、23）：能用的都搬，这次不藏；没接通的（版本行“展开”、目标卡明细、方案风险、决定卡其余动作、步骤型主按钮）不画。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 1,487 行、逻辑 5,056 行；示例约 1,900 行（约 38%） |
| 新页生产代码 | 约 1,640 行：`PlanPage` 457、`PlanMap` 457、`PlanCards` 250、`PlanThread` 138、`queries.ts` 154、`actions.ts` 130、`plan.css` 50 |
| 新页测试 | `Plan.test.tsx` 303、`plan.e2e.test.ts` 42 |

## 15. 已定和待定

- **Q1 没有令牌**：已定，显示共用的“没连上 Host”，不挂示例（裁定 5）。
- **Q2 中栏开着的线进地址**：已定，进（`lineProject`、`lineSession`，replace，裁定 4）；主对话一起改。
- **Q3 换目标**：已定，照旧：左栏别的目标链到主对话，不在本页切；已完成的目标去交付页（裁定 18）。
- **Q4 刷新范围**：已定，按项目过滤、按 kinds 失效（裁定 6）。
- **Q5 “还没接通”的控件**：已定，不画（裁定 9）；钉着“范围和约束还没接通”的旧测试随旧页删。
- **Q6 详情里的“在对话里问”**：**待定**。新页没画；要不要接成“引用这个节点”。
- **Q7 自动再采用的页面状态**：已定，按目标记在页内状态，离开本页不续等。
- **Q8 板内样式合并**：已定，几页共用的收进 `styles/shared.css`（`.tp-*`、`.dc-check*`），本页独有的进 `plan.css`（裁定 14）。
- **Q9 项目名**：已定，读 bootstrap（裁定 11）。
- **Q10 页头的自治档**：已定，读目标自己的档位（和交付页一样）。

另外 lead 在主路合并时定的：左栏目标行不带“目标 n ·”前缀；架构图读不到时“当前工作”用旧页原文；断流字只在中栏顶；`readCards` 留在本页。第二批合并时：详情读换成共用 `readNodeDetail`（删了本页的 `task-detail.ts`）。

## 来源

- 规格原稿：计划页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Plan.dc.html`、读写在 `src/ui/boot.ts` 的 `readPlan`、`reapplyAdoption` 和本页的四个写（已删，见 be2163fc）。
- 施工：计划页包（`AppShell` 加 `page`、目标栏加卡开合回调、左栏加 `ownGoal`、`decideCount`）；主路合并、第二批合并时统一。
