# 交付页（done）：完成与交付

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q10：“稍后处理”收起交付卡后，同一目标上没有入口把它叫回来（换个目标再换回来才回来）。
- Q12：用量表的“角色”列现在是 Run 的 `roleBinding.templateId`，可能是机器 id；要不要换成职责中文词。

## 0. 做成的样子

地址 `/workbench/done?goal=<目标>`。代码在 `src/web/pages/Done/`，路由表 `pages/rebuilt.ts` 里 `done` 一行懒加载 `DonePage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `DonePage.tsx` | 路由页。读地址（没带 `goal` 时把导航读选中的目标用 replace 写回）；页内状态（草稿和引用、问秘书/有问题、卡的“稍后处理”和“详情”、本页加的行）；外框里放左栏、中栏 `DoneCentre`（页头、交付、本页的行、底部的目标栏 + 交付卡 + 输入框）、右栏 `DonePanel`。页头的目标名是短标题，用 `InlineText` 画，放不下时只有它缩；中栏窄于 32rem 时显示档收进“…”。底部放在共用的停靠区 `Dock` 里，交付卡开着时限高（决定 121-178）。卡上三个写的失败进对话的系统行，问秘书的失败进输入框脚注；在途时再点不再写。 |
| `queries.ts` | `useDoneRead`：导航读、验收轮、交付、`architecture/change-scope`、每个任务的 `graph/detail` 摘要、改动文件的加减行数、返工和接续的 Run 与续做说明、用量、点开的报告正文。互不依赖的并行；转换用 view-model 的 `adaptDone`。 |
| `actions.ts` | `useDoneWrites`：知道了、我要审查、有问题、问秘书。 |
| `DeliveryCard.tsx` | 交付的五段：段头开合（“完全展开”档默认全开，换档重来）、验收要求行和详情（报告名是按钮）、按模块分组的文件和改动它的任务、以后再做和提交与推送、返工与接续行、用量表（角色和 token 两列）。决定 121-178：验收要求的行头一条检查写它的命令，几条写“n 条检查”；详情里每条检查各写命令（`Code`）和各轮结果，轮次行去重，只在两项之间放“·”，检查人写“你”；报告名悬停是 `sha256:` 全值，点开的报告用 `StructuredOutput` 画成检查、命令、结果、输出尾部，原文折起；不跑命令的平台见证检查的报告画它的 `reportText`（Markdown），原文折起；不是 JSON 的报告照原样一段字（它是程序输出，不按 Markdown 画）；返工原因里的 id、路径写成页面的话，悬停看全值（`TextParts`）；token 数分位。 |
| `DoneMap.tsx` | 右栏两张图：任务图（树 / 大纲、查找、进入一层、固定、悬停卡、依赖线、节点详情；选中任务用共用的 `readNodeDetail` 读详情）、架构图（当前工作画本目标改过的子模块，全部画整棵；只是本地切换）；右键开节点页（`DoneNodePage`：只画详情，没有固定和进入这一层）。图例和状态词是本页的。决定 121-178 第二批：图例的外壳是共用的 `MapLegend` 浮层（经 `MapToolbar`，内容本页给）；节点详情和节点页的路径用共用的 `crumbRow`（目标写“目标 n”，悬停全名，问题表 A7）；悬停卡的归属写“目标 n”；架构树的根写项目名。 |
| `done.css` | 旧板 `<style>` 里本页独有的规则，前缀 `:where([data-page="done"])`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。

```mermaid
flowchart TB
  Page["DonePage"] --> Shell["AppShell：split"]
  Shell --> Rail["RailContainer 左栏"]
  Shell --> Centre["DoneCentre 中栏"]
  Shell --> Panel["DonePanel 右栏"]
  Centre --> Conn["ConnectionNote"]
  Centre --> Head["CenterHead：目标名（InlineText）、秘书、自治档只读"]
  Head --> HeadParts["Tabs 只有对话、DensityMenu（窄时“…”）、PanelToggle"]
  Centre --> States["PageLoading / PageReadError / 空态句"]
  Centre --> Card["DeliveryCard 五段：Code、StructuredOutput"]
  Centre --> Log["本页的行：SysLine、UserBubble、AgentProse"]
  Centre --> Dock["底部：Dock 停靠区"]
  Dock --> GoalBar["GoalBarContainer 目标栏"]
  Dock --> Notice["DecisionCard 请知悉交付卡"]
  Dock --> Comp["Composer 问秘书、有问题"]
  Panel --> Aux["AuxPanelContainer"]
  Aux --> TaskMap["DoneTaskMap：MapToolbar、MapSearch、Crumbs、MapThumb、HoverCard"]
  Aux --> ArchMap["DoneArchMap：ScopeSwitch、MapThumb、HoverCard"]
  Aux --> Detail["TaskDetail / ArchDetail → NodeDetail"]
  Aux --> NodePage["DoneNodePage 节点页"]
  Aux --> Tools["文件、文件页、命令、Diff"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,Conn,Head,HeadParts,States,Log,GoalBar,Notice,Comp,Aux,Tools shared
```

### 0.3 读和写（一览）

- 读：导航读（和左栏、目标栏同一份）、`verification/round`（唯一验收关口的验收轮）、`goals/delivery`（只在目标已完成时）、`architecture/change-scope`、每个任务一次 `graph/detail` 摘要、`files/uncommitted`（按工作区每 100 个路径）、`executions/read` 和 `executions/brief`、`activity/runs`（Run 都读完再读）、`materials/open`（点开的报告）；右栏地图另读 `architecture/read`、选中任务的详情。`completion-policies/read` 不读（合并时统一第 5 条）。细节见 §3。
- 写：`goals/accept-delivery`、`queries/ask`、`messages/send`、`requests/submit` + `requests/read`；目标栏的写由共用 `GoalBarContainer` 管；文件、命令在共用右栏里。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（split，`usePanel`、`useDensity`）、`RailContainer`、`useNav`、`CenterHead`（`titleNode`、`secondary`、`more`）、`Tabs`、`DensityMenu` / `densityMoreGroup`、`PanelToggle`、`ConnectionNote`、`PageLoading`、`PageReadError`、`Dock`、`GoalBarContainer`（`view` 给“查看交付”）、`DecisionCard`（请知悉外形）、`Composer`、`SysLine`、`UserBubble`、`AgentProse`、`useStickToBottom`、`InlineText`、`Code`、`StructuredOutput`、`TextParts`、`AuxPanelContainer` / `useAuxState`、`MapToolbar`、`MapSearch` / `MapSearchResults`、`MapThumb` / `usePanZoom`、`NodeDetail` / `readNodeDetail`、`HoverCard`、`Crumbs`、`ScopeSwitch`（本页加了 `workTitle`）、`Icon`。布局用 `src/web/maps/`。

### 0.5 和旧页有意不同的地方

- 入口：主对话目标栏在目标完成后有“查看交付”；主对话、需要你决定、计划、执行链的左栏上，已完成的目标点了直达交付页（裁定 18，合并时统一第 4 条）。旧页没有任何入口。
- 左栏换目标改地址（replace），留在本页（裁定 4）。
- 左栏的线是链接：秘书线到主对话，别的线到成员页（裁定 13）。旧页数据模式下全是“还没接通”。
- 轨迹页签不画（裁定 9）；“与任务书不同”、用量表的请求数和工作时长不画（裁定 9）。
- 验收段末尾的完成策略说明不画，`completion-policies/read` 不读：旧页从来没画出来过（合并时统一第 5 条）。
- 右键新标签打开真的打开节点页（同计划页、主对话）；旧页提示写了但右键什么也不做（合并时统一第 5 条）。
- 每个任务的 `graph/detail` 按任务缓存、并行读（裁定 7）；用量等所有 Run 读完才读一次。
- 目标栏原因位写“没有工作线在工作”（共用目标栏以主对话那份为准，裁定 12）；旧交付页是空的。目标栏写失败的字画在栏上（旧页失败时什么都不显示）。
- 报告名是按钮，键盘能点到（旧页是可点的 `span`）。
- 输入框占位去掉“。输入 # 引用任务或模块”（没有 # 引用功能）。
- 修了一个重画死循环：共用目标栏的 `onCardChange` 遇上每次重画都新建的回调，页面第一次点击后每 6 毫秒整页重画一次。改法：回调用 `useCallback` 包住，页内 `set` 在值不变时保持原状态。
- 悬停卡和节点详情的“负责”现在写“—”；lead 已定不画，交切换包做（和目标页、需要你决定页一致）。

## 1. 这页做什么

- 一个目标做完以后，人在这里看交付：五段折叠的交付卡（验收要求与证据、改动的文件、没有做的、返工与接续、用量），底部一张“请知悉”卡给三个动作：知道了（只记看过，不等于审查过）、我要审查（请秘书审查）、有问题（发给秘书，秘书先请你确认一个接续的新目标）。还能问秘书。
- 右栏是这个目标的任务图（树 / 大纲、查找、进入一层、固定）和架构图（“当前工作”画本目标改过的文件），加文件、命令、Diff。
- 没完成的目标也能打开：只画五段，底部是输入框，没有“请知悉”卡（D13b）。部分接受的目标不读 `goals/delivery`，“没有做的”写“目标还没完成”（T10b）。
- 没有 `goal` 时用导航读选第一个没结束的目标，写回地址；一个都没有时写“选一个已完成的目标查看交付”。

## 2. 区块和组件树

见 §0.2。本页自己的组件是 `DeliveryCard` 和它的五段、交付卡的组装、本页的行、右栏两张图的组装和节点页；外框、左栏、目标栏、决定卡外形、输入框、地图小件是共用的。

## 3. 数据（读）

代码在 `pages/Done/queries.ts`。按接口分查询，互不依赖的并行（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1 | `bootstrap` | — | `HostGate` 读一次 | 游标、能不能跑命令 |
| 2 | 导航读（`goals/list`、`goals/display`、`lines/list`、`goals/adviser-queue`、`decisions/queue`、`lines/archived`、`tasks/query`） | 见 `components/Rail/queries.ts` | 左栏那份 | 左栏、目标栏、页头、任务图树 |
| 4 | `verification/round` | 唯一的验收关口任务（目标级优先；只有一个也行；多个且没有目标级 = `many_gates`；没有 = `no_gate`） | 有计划时；`not_found` = 没有验收轮 | 验收要求与证据 |
| 5 | `goals/delivery` | `goalRef` | 只在目标显示为已完成时；路由拒绝只让卡的三个动作变灰，网络失败才让整页失败 | 交付卡、“提交与推送” |
| 6 | `architecture/change-scope` | `goalRef` | 每次；没有目标时不等它；失败 = 整页失败 | 改动的文件、架构图“当前工作” |
| 7 | `graph/detail`（summary） | 每个任务一次 | 并行，按任务缓存；一个任务读失败 = 整页失败（同旧页），`actualFiles` 为 `unavailable` 只让这个任务不归属文件 | 文件下“改动它的任务” |
| 8 | `files/uncommitted` | 每个工作区每 100 个路径一次 | 有文件时；某个工作区失败只让它的数字读不到 | 加减行数 |
| 9 | `executions/read`、`executions/brief` | 每个 Run；带 `requeueRef` 的再读 brief | 单个读不到只少那一行 | 返工与接续 |
| 10 | `activity/runs` | 每 200 个 Run 一次 | 等所有 Run 都读完才读 | 用量 |
| 11 | `materials/open` | 报告的 ArtifactRef，`usage:'historical_explanation'` | 只在点开某条报告时；读到不再重读；失败只在报告下写一句 | 报告正文 |
| 12 | 右栏：`architecture/read`、选中任务的 `graph/detail`（共用 `readNodeDetail`）、文件 / 命令 / Diff 的读 | — | 只读开着的页签；右栏收起不读 | 右栏 |

`completion-policies/read` 不读（它唯一的用处是那句策略说明，不画了）。

## 4. 动作（写）

代码在 `pages/Done/actions.ts`。失败的字从 `api/error-text.ts` 取。卡上三个写的失败在对话里加一行系统行“「知道了 / 我要审查 / 有问题」没有成功：<原因>”；问秘书的失败写在输入框脚注。在途时用一个集合挡住第二次写，按钮同时灰掉（D15⑦）。

| 触发 | 路由 | 参数 | 成功后 | 失败的字 |
|---|---|---|---|---|
| 交付卡“知道了” | `goals/accept-delivery` | `goalRef`；`expected` 是 `goals/delivery` 给的 Goal 和 GoalPhase 版本 | 卡上写“确认 … 你点了‘知道了’，这不等于审查过”，按钮灰 | `deliveryWriteTextOf`：撞版本“目标刚变过，等页面刷新后再点一次。”；已确认“这次交付已经确认过。”；其余 `writeTextOf` |
| 交付卡“我要审查” | `queries/ask`，只认 `queued` | 秘书线 `sessionRef`；问句“请审查目标 n「名字」的交付：实现、改动和规格是否一致，行为有没有偏离。”；新 `commandId` | 对话里加一行“已请秘书审查，回答在秘书的工作线里”，链到秘书线的成员页 | 同上；没有秘书时按钮灰，标题“这个工作区还没有秘书，发不出去” |
| 交付卡“有问题” → 输入框写 → 发送 | `messages/send`，`entry:'person_intervention'`、`needsReply:true`、带 `goalRef`；`sendStatus` 是 sent 或 awaiting_release | 文字 | 对话里加“有问题：<文字>”气泡和“已发给秘书。目标已经完成，会先请你确认一个接续的新目标。”；文件引用留在草稿 | 同上 |
| 输入框“发送”（问秘书） | `requests/submit` + `requests/read` | 文字、文件引用；每次新 `commandId` | 对话里加你的气泡和秘书的回答；已发的文件引用从草稿移走 | `writeTextOf`，写在脚注；空草稿不发 |
| 交付卡“问秘书” | 不写；输入框上方挂“引用：目标 n 的交付” | — | 输入框出现 | — |
| 交付卡 ×“稍后处理” | 不写；卡收起，换目标再换回来时卡回来（D15⑩） | — | — | — |
| 目标栏 暂停 / 继续 / 取消 | 共用 `GoalBarContainer`：`goals/control` | 同主对话 | 重读 | 失败的字画在目标栏上 |
| 右栏文件页保存、命令运行/取消 | 共用右栏 | — | — | — |

目标栏的“重新入队”（取消了的目标）旧页是“还没接通”，不画（裁定 9）。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`。
- 页内：五段各自开合（“完全展开”时默认全开，换档重来）、展开的验收要求（一次一条）、展开的报告、展开的模块（可多个）、展开的文件（一次一个）、展开的返工行；卡的“稍后处理”和“详情”、问秘书 / 有问题开没开、引用、草稿、文件引用、脚注失败字、在途；本页加的系统行和问答（按目标过滤，裁定 17）。换目标时清掉草稿、卡上的引用、“稍后处理”和“详情”，保留文件引用和本页的行。
- 右栏：共用 `useAuxState` 的状态，另加两张图的视图、查找、进入的层、展开、固定（最多 3 个）、架构图的当前工作 / 全部。
- 本机（裁定 15）：主题、显示档、右栏开合、宽度。

## 6. 交互细节

- **Esc**：取消确认卡里 = “不取消”，焦点回到“取消”按钮（共用 `ConfirmCard`）。地图查找框按裁定 12：第一次清掉查找词并收起结果，第二次离开输入框；回车选第一个命中。
- **回车**：单按 Enter 换行；Ctrl/⌘+Enter 发送，中文输入法组字时不算（决定 121-178 第 5 包，重开裁定 16，共用 `Composer`）。
- **悬停**：右栏树节点出悬停卡；节点详情里关系项悬停画依赖线。
- **双击**树节点 = 固定，最多 3 个；详情里“固定 / 取消固定”。**右键**开节点页。
- **“查看交付”**：目标已完成时目标栏上有，滚到交付卡。
- **拖动分隔、右栏放大/隐藏**：共用外框和右栏。
- 交付卡的说明是多行字，按换行显示。
- **停靠区**：交付卡开着时停靠区限高，卡头和按钮留在屏上，只有卡的正文滚；横分隔可拖高，拖过的高度记在本机（决定 121-178 规则 3）。
- **窄中栏**：页头只缩目标名；中栏窄于 33.75rem、28.75rem 时浅字依次不画，窄于 32rem 时显示档收进“…”。
- **定时器**：没有（本页不画 Run 块）。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 加载中 | `PageLoading` |
| 首读失败 | `PageReadError`：失败的字加“重试” |
| 没有目标 / 没有工作区 | “还没有目标”（D16①） |
| 目标都结束了、地址里没有 goal | “选一个已完成的目标查看交付”（D16②） |
| 目标没有采用的计划 | “这个目标还没有采用的计划。”，验收段头空（D16③） |
| 没有关口 / 没有验收轮 | 验收段头“还没有验收轮次”，不是错误（D16④、D17） |
| 多个关口、没有目标级 | “有多个验收关口，还没接通”（D03） |
| 交付读失败（已完成） | 卡的三个动作灰，卡上加“现在点不了：交付暂时读不到。”；“提交与推送”写“交付暂时读不到”（D15⑨） |
| 目标没完成 | 没有交付卡，底部是输入框；“提交与推送”写“目标还没完成”，已取消写“目标已取消” |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote`（目标栏原因位不再重复，裁定 10） |
| 没连上 Host | 共用的“没连上 Host”（裁定 5；旧测试 D20 的“挂示例”随旧页删） |
| 右栏读失败 | 那一页自己的字 |
| 右栏空 | 任务图“这个目标还没有采用的计划”；架构图“还没有采纳的架构”；当前工作没有文件时写“目标已结束，没有正在改的文件……”并给“切到全部看整棵树” |

空态时交付卡外框和五个空段头照旧画（D16①② 钉着段头为空）。

## 8. 跨页链接

| 从哪 | 去哪 | 带什么 |
|---|---|---|
| 左栏“需要你决定”“请知悉”、目标栏“需要你决定 n” | 主对话 | `?goal=<当前目标>` |
| 左栏的线 | 秘书线 → 主对话；别的线 → 成员页 | `goal`、`lineProject`、`lineSession` |
| 左栏“设置” | 设置页 | 当前页的查询 + `from=done` |
| “我要审查”成功后的系统行 | 成员页（秘书线） | `goal`、`lineProject`、`lineSession` |
| 右栏“整页查看” | 任务图页 | `?goal=` |
| 右栏“完整架构图” | 架构图页 | `?goal=`（N51） |
| 左栏换目标 | 本页 | `done?goal=<id>`（replace） |
| 进来 | 主对话目标栏“查看交付”；四页左栏的已完成目标 | `?goal=` |

## 9. 测试钉住的行为

新测试在 `tests/web/pages/Done.test.tsx`（场景 `Done.scene.mjs`），编号沿用旧测试；真 Host 冒烟 `tests/e2e/done.e2e.test.ts`。

- **外框（D01、D21、T4、N51、D02、D13b、D16②）**：收件两行和“需要你决定”链到带目标的主对话；页头的自治档只读、没有菜单；完成的目标没有暂停、继续、重新入队；没完成的目标画五段和输入框、没有卡；地址里没有目标时选第一个没结束的。
- **五段（D03–D12、D15⑥）**：段头就是交付摘要（“1/1 通过 · 验收检查 2 轮”）；要求行写通过 / 未通过 / 待检查，验收是义务标题，检查人写“你”；一条要求有两条检查时行头写“2 条检查”，详情里每条检查各写命令和各轮结果（“第 n 轮 通过”），轮次行不重复、行尾不挂“·”；报告点开只读一次 `materials/open`，画成摘要（检查、命令、“通过，退出码 0，0 秒”），原文折起，展开等于缩进 2 的原文；见证检查的报告画它的说明（D06/W5），不是 JSON 的报告照原样一段字（D11），报告名悬停是整串 `sha256:`（B16）；文件每个只出现一次，按模块分组，带工作区加减行数；文件下写改动它的任务，每个一次，点了打开右栏对应处；“没有做的”列延后和未来占位；一个任务返工两次（自动、人）；中断后的接续一行、带续做说明的三行；用量一个角色一行、token 相加并分位（5,625）；“提交与推送”写自动模式不提交。每条检查各写各的结果另有 `text-spread.test.tsx` 的“Done”一条（决定 121-178）。
- **交付卡（D15①–④、⑦–⑩、G5c-3）**：“知道了”用读到的版本写一次，卡写“确认过、不等于审查过”；“我要审查”向秘书问一次带目标名的问题，那一行链到秘书；“有问题”发一次人工干预，文件引用留在草稿并说明，“不说了”清掉；没有秘书时两条消息灰、“知道了”仍可写；失败是一句中文、不带路由名；在途再点不再写；交付读失败时卡灰、“提交与推送”说真话；“稍后处理”换目标再换回来，卡还在。
- **问秘书和右栏（D14、D14b、D19、G5c-1、G5c-2、D15①④ aux）**：问秘书在目标上提交文字和引用的行，每次新命令号；空草稿不发；“文件”只读一次 `files/list`；要求的“在任务图里看”打开它的关口任务；当前工作 / 全部是本地切换；右键新标签打开任务的节点页，是 `.is-page`、没有“固定”。
- **重读（D18）**：一次变化通知只把交付重读一次。
- **决定 121-178 第二批**：右键开的节点页路径有“目标 1”（`Done.test.tsx`，问题表 A7）。
- **状态（D16①③、D17、D17b、D17c）**：三种空态各一句，不出“重试”和示例字；验收轮首读网络失败显示“重试”，重试再读；报告丢了写读失败的字，不是写失败的字。

没在本页测试里钉的：D02b（取消卡的焦点和 Esc，由共用目标栏和 `ConfirmCard` 的测试管）；D08c（被替代任务的方格，场景里没有这种任务）；D20、D02③、D09 和 D12 里“还没接通”的部分（随旧页删，裁定 5、9）。

## 10. 样式

- 本页 CSS `pages/Done/done.css`，前缀 `:where([data-page="done"])`：交付卡 `.plan.dv`、段头 `.dv-sh`（34px 一行，摘要右对齐不换行）、行 `.dv-row`（30px）、`.dv-main/.dv-ev/.dv-path/.dv-cnt/.dv-diff`（加减行数右对齐 92px）、文件行 `.dv-files/.dv-frow/.dv-fname`、详情 `.dv-more/.dv-kv`、用量表 `.dv-use`（`.dv-ur { display: contents }`）、多行说明 `.dc-line.dv-choices { white-space: pre-line }`、`.pbody > .tp-view.is-pan` 不被图例挤压。
- 不搬：部分接受的勾选 `.dv-pick*`（示例专用）。左栏的规则在 kit.css，`.tp-*` 在 `styles/shared.css`。
- 用到的 kit.css：外壳、左栏、页头、对话、卡外形 `.plan`、底部（目标栏、输入框、决定卡）、右栏、方格树和大纲、状态色。

## 11. 示例数据和死代码（不搬）

- 示例对话、示例轨迹、示例目标与交付数据、示例工作线归属、示例队列、示例分支、语义层和目录串、示例仓库、示例快照（约 2,080 行）；数据模式“先跑一遍示例再覆盖”的那层底。
- 数据模式下用不上的整个线视图（约 830 行）。
- 恒为假的：“顺序已变 · 重新排序”、部分接受勾选、“轨道”按钮、交付卡头的时刻、“以后再做”说明、文件“新增”标记。
- 输入框占位里的“输入 # 引用任务或模块”（没有这个功能）。
- 关口任务详情里用示例数据的“证据”行。
- 目标栏四个按钮的手写规则（用共用目标栏）。

## 12. 边角功能

主路：“验收要求与证据”“改动的文件”两段、交付卡三个动作、问秘书。离主路远的：用量段、返工与接续段、报告正文、密度菜单、右栏的大纲、查找、进入一层、固定、文件、命令、Diff、节点页签、放大、拖宽、交付卡“详情”。

已定（裁定 9、23）：能用的都搬，这次不藏；没接通的（轨迹页签、与任务书不同、请求数和时长、目标栏“重新入队”）不画。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 1,473 行、逻辑 4,865 行；示例和数据模式用不上的线视图合计约 2,580 行（约 53%） |
| 新页生产代码 | 约 1,360 行：`DonePage` 244、`DeliveryCard` 238、`DoneMap` 494、`queries.ts` 234、`actions.ts` 101、`done.css` 49 |
| 新页测试 | `Done.test.tsx` 397、`done.e2e.test.ts` 47 |

## 15. 已定和待定

- **Q1 入口和没令牌**：已定。目标栏在目标完成后显示“查看交付”，左栏已完成的目标点了去交付页（裁定 18）；没令牌显示“没连上 Host”，不挂示例（裁定 5）。
- **Q2 换目标**：已定，改地址（replace）、留在本页（裁定 4）；没完成的目标也留在本页（画五段和输入框）。
- **Q3 轨迹页签**：已定，不画（裁定 9）。
- **Q4 刷新范围**：已定，按任务、按 Run 分查询并行，按 kinds 失效（裁定 6、7）。后端批量读口这次不做。
- **Q5 `files/uncommitted` 什么时候重读**：已定，随 `executions`、`tasks`、`other` 通知失效（[foundation.md](../foundation.md) §3.6 的表；合并时核对过没漏）。
- **Q6 空态的交付卡外框**：已定，照旧画外框和空段头（新测试照钉 D16）。
- **Q7 目标栏失败的提示**：已定，用共用目标栏，失败的字画在栏上（裁定 12）。
- **Q8 板内样式合并**：已定，`kit.css` 照用，几页共用的收进 `styles/shared.css`，本页的进 `done.css`（裁定 14）。
- **Q9 本页加的系统行**：已定，照旧放在页内状态（裁定 17）。
- **Q10 “稍后处理”后叫回来**：**待定**。现在同一目标上没有入口，换个目标再换回来卡才回来。
- **Q11 线视图**：已定，交付页不画线视图，左栏的线点了去成员页（裁定 13）。
- **Q12 用量表的“角色”列**：**待定**。现在照旧用 `roleBinding.templateId`，可能是机器 id。
- **见证检查的报告**（决定 121-178 W5）：认法是轮次读里这条检查没有命令（平台见证检查），把 `reportText` 当 Markdown 摘出来，不按英文原文猜。真数据里见证报告挂在探索任务的检查轮上，交付页还开不到它们；入口以后在执行链的检查行开（polish.md“不做、以后”）。

另外合并时 lead 定的：左栏已完成目标直达交付页（第 4 条）；策略说明不画、右键开节点页（第 5 条）；计划页和交付页用共用的 `readNodeDetail`（第 9 条）；悬停卡和详情的“负责 —”也不画，交切换包做。

## 来源

- 规格原稿：交付页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Done.dc.html`、读写在 `src/ui/boot.ts` 的 `readDone`、`ackDelivery`、`reviewDelivery`、`reportDeliveryProblem`（已删，见 be2163fc）。
- 施工：交付页包（`ScopeSwitch` 加 `workTitle`、修目标栏回调的重画死循环）；第二批合并时按 lead 12-01 第 4、5、9 条统一。
