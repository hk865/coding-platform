# 成员页（member）：一条工作线的整页

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- 成员页不用 `LineViewContainer`，而是用线视图导出的两个 hook 自己组装 `LineView`（和容器重复约 12 行）。施工回复请 lead 看过，合并时没有专门裁定。

## 0. 做成的样子

地址 `/workbench/member?goal=&lineProject=&lineSession=`。代码在 `src/web/pages/Member/`，路由表 `pages/rebuilt.ts` 里 `member` 一行懒加载 `MemberPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `MemberPage.tsx` | 读地址，导航读（`useNav`），定这一页的线；外框（`AppShell` plain）、左栏（行名执行者前缀 + 模块，线卡多一行“建它的”，点行换地址）、中栏、右栏；每条线自己的界面状态（右栏选中的行、在中间查看的旧记录、轨迹选中的行），换线就回到起点。地址里是已归档的线时，挂 `ArchivedReader` 去已归档的列表里找（和左栏共用缓存）。 |
| `MemberCentre.tsx` | 中栏：用 `useLineRead`、`useLineActions` 和 `LineView` 组装，往线视图的槽里放本页的东西：“职责”“负责范围”两项事实、页头的对话/轨迹和显示档、接续说明、等回复卡和任务卡、认定结果 / 重新启用 / 归档 / 换手和它们的回执和说明、轨迹或在中间查看的旧记录。本页的写和线视图的控制共用一个脚注和“写入中”。 |
| `MemberPanel.tsx` | 右栏（工作记录与改动）：工作记录页签（启动核对、按任务分组的记录、组头悬停卡和链到主对话、选中一行看详情：咨询的侧线程，或记录的路径/归属、负责的 Agent、连过的主机，加“看改动”“在中间查看”）；改动页签（未提交的文件、合计、说明）。右栏收起时什么都不读。消息行的名字是第一行，悬停是原文；侧线程的回答用 `AgentProse`（Markdown）。决定 121-178 第 5 包：工作记录的说明是一行带“知道了”的提示（`Hint`，`member-record`）；改过的文件路径用等宽字（共用的 `stepObjClassOf`）。 |
| `MemberDock.tsx` | 底部的卡：核对未知结果（必填理由）、归档这条工作线？（每项“放下”、等回复的“取消等待”、说明）、归档部分完成的恢复卡（Esc 不关）、换手。 |
| `PastRecord.tsx` | 接续说明块；在中间查看的旧记录（顶上“回到这条工作线”，不另读）。旧记录里的消息按发送方画（决定 121-178 W6）：你发的是气泡和投递轨迹（头写“直接干预”）；智能体发的是 `AgentProse`（Markdown，抬头“来自 X 的消息 · 要回复 / 不用回复 · 会叫醒 / 不叫醒”）；平台发的是一条系统行，缩短的部分悬停看全值，整行悬停是原文；智能体和平台的消息也画投递轨迹，头写“投递”。回复、问一问的答复用 `AgentProse`。 |
| `TracePane.tsx` | 轨迹：原始记录表，点编号在下方看原文。决定 121-178 第 5 包：表上方的说明是一行带“知道了”的提示（`Hint`，`member-trace`），在共用的正文列（`ReadColumn`）里。 |
| `queries.ts` | 本页自己的读：`useCreators`、`useStartup`、`useMemberExtras`、`useTrace`、`useChanges`、`useRunHosts`。线本身的读是线视图的（同样的键，同一份缓存）。 |
| `actions.ts` | `useMemberWrites`：认定结果、重新启用、归档（含恢复卡的“再试一次”“不归档了”）、换手。一次只写一个，失败的字照旧原句。 |
| `lifecycle.ts` | 纯规则：归档时放下哪些负责、归档卡的选项和说明、已归档的线能不能重新启用的说明。 |
| `records.ts` | 右栏的行：组里补接续说明、每行的名字/副字/时间、方块的类名。消息行的名字是第一行、悬停是原文，副字是“直接干预”（你发的）或“来自 X 的消息”（智能体发的写发件线名，平台发的写“来自平台的消息”）。 |
| `member.css` | 旧板 `<style>` 里还画得到的规则，前缀 `:where([data-page="member"])`。左栏工作线两行行和执行链页同值，在 `styles/shared.css`；这里只留窄屏收紧的一条。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。成员页的特别之处是：中栏就是共用的 `LineView`，本页的东西都放进它的可选槽里。

```mermaid
flowchart TB
  Page["MemberPage"] --> Shell["AppShell：plain"]
  Shell --> Rail["RailContainer 左栏：lineName、cardRows 建它的"]
  Shell --> Centre["中栏"]
  Shell --> Panel["MemberPanel 右栏"]
  Centre --> Conn["ConnectionNote"]
  Centre --> States["PageLoading / PageReadError"]
  Centre --> MC["MemberCentre"]
  MC --> LV["LineView 线视图"]
  LV --> Head["LineHead：回到主对话、线名、目标、整页查看"]
  Head --> HeadExtra["槽 headExtra：ConvTabs、DensityMenu"]
  LV --> Facts["LineFacts：状态、职责、负责范围、任务、尝试"]
  LV --> Ctl["LineControls：暂停、继续、取消、重新入队、我来处理"]
  Ctl --> Extra["槽 extraActions：认定结果、重新启用、归档、换手"]
  LV --> Rec["LineRecord：RunBlock、气泡、对话行"]
  Rec --> Top["槽 recordTop：接续说明 PastRecord"]
  LV --> Body["槽 body：TracePane 或在中间查看"]
  LV --> Dock["槽 dockSlot：MemberDock 的卡，或 LineComposer"]
  Dock --> Confirm["ConfirmCard"]
  Panel --> Rows["工作记录：启动核对、分组、HoverCard"]
  Panel --> Changes["改动：useWorkspaceChanges"]
  Panel --> Detail["记录详情或侧线程"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,Conn,States,LV,Head,HeadExtra,Facts,Ctl,Rec,Confirm,Changes shared
```

### 0.3 读和写（一览）

- 读：导航读（左栏那份）；线的读全是线视图的 `useLineRead`（`lines/read`、`lines/page` 四段、`messages/view`、`messages/body`、`queries/read`、`queries/answer`、`executions/read`、`controls/read`、步骤第一页）；本页另读 `role-lines/read`（建它的）、`host/reconcile-report`（启动核对）、当前 Run 的 `executions/read` 和 `executions/brief`、`sessions/facts`（在等谁）、认定结果的 `queries/read`；开着才读的 `sessions/history`（轨迹）、`files/list` + `files/uncommitted`（改动）、`network/read`（详情的主机）；`lines/archived`（地址是已归档的线或展开已归档时）。不读 `graph/hover`（裁定 7）。细节见 §3。
- 写：线视图的控制和发送（`controls/submit`、`tasks/requeue`、`unknown-call-reviews/*`、`queries/ask`、`messages/send`、`queries/cancel`）；本页的认定结果、`sessions/reactivate`、`sessions/archive-line` / `archive-continue` / `archive-release`、`secretaries/handoff`。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（plain，`usePanel`、`useDensity`）、`RailContainer`（`lineName`、`cardRows`、`lineHint`）、`useNav`、`useArchivedLines`、`LineView` 和 `useLineRead`、`useLineActions`、`LineRunReaderContext`、`RunBlock`、`densityFlags`、`ConvTabs`、`DensityMenu`、`ConfirmCard` / `useConfirmFocus`、`HoverCard` / `useHoverCard`、`AgentProse`、`TextParts`、`Button`、`Icon`、`useWorkspaceChanges`、`ConnectionNote`、`PageLoading`、`PageReadError`。

### 0.5 和旧页有意不同的地方

- 自己的线也用共用 `LineView` 画（裁定 13）。页头变成线视图的样子：“回到主对话 / 线名 / 目标 · 名 / 对话 轨迹 / 显示档 / 整页查看 / 右栏”；任务线的“整页查看”去执行链，别的线不画（就是本页）。“职责”“负责范围”用 `LineFacts` 的 `leadFacts` 补回，顺序同旧页头：状态 · 职责 · 负责范围 · 任务 · 尝试（合并时统一第 6 条）。
- 换线写进地址（裁定 4，replace），所以没有“在本页开别的线”这一状态了；旧页的“回到 <本页线>”随之没有（R37–R39 不照搬）。
- 没有“填入示例”，侧线程没有“据此直接干预”（裁定 5）。
- 记录详情不画写着“还没接通”的“语义”“关系”；归档卡不画“交给… / 转给…”（裁定 9）。
- “已请求暂停，等安全点”只留悬停卡，不是点了不做事的按钮（裁定 9）。
- 不读 `graph/hover`（裁定 7）；消息正文读到一次就不再重读（裁定 7）。
- 记录按真实时刻排序，不按显示的 `MM-DD HH:mm`（Q13；改在共用的 `lvRecordOf`/`recordItemsOf`，主对话、计划、需要你决定的线视图一起变，合并时统一第 3 条）。
- 项目名读 bootstrap；发送方式的 `aria-label` 按真角色写（“怎么发给 <线名>”，裁定 11）。
- 加载中、首读失败带重试、中栏顶断流横条（裁定 10）。
- 线上的消息按发送方画（共用规则，view-model 的 `messageVoiceOf`，主对话线视图同一个；决定 121-178 W6）：你发给这条线的画成气泡，原文照旧；智能体（工作执行、秘书轮、咨询）发来的按 Markdown 画，抬头写“来自 X 的消息”；平台发的是安静的“对话”行，id、路径、时间换成页面的话，整行悬停是原文。右栏工作记录和旧记录也照这样写是谁发的，“直接干预”只给你发的。秘书线上和旧页不同。
- 在中间查看旧记录时，最后一步写“进行中”，旧页写“正在跑，已 n 分钟 停止”：在中间查看用线读里的第一页步骤，不另读 `executions/running-commands`。
- 左栏已归档行的副字是共用左栏的写法（“已做完”），也有悬停卡；旧页写“已归档 · 已做完”、没有卡。
- 地址没给线、而第一条开着的线读不到时，线视图只画左栏那一行；旧页在左栏标题写“这条工作线不在了”。
- 归档卡的回执：写在途时换线，组件卸掉，回执不显示（旧页“迟到的回执仍归开卡的那条线”只保留不串线这一半）。

## 1. 这页做什么

- 一条工作线的整页（UI-WORKBENCH 决定 33 保留为“整页查看”）。页头是这条线的事实（状态、职责、负责范围、任务、尝试）和控制（暂停 / 继续 / 取消 / 重新入队 / 我来处理 / 继续 / 认定结果 / 重新启用 / 归档 / 换手）。
- 中间是它的工作记录（Run 块、你发的直接干预和它的回复、问一问副本、接续说明、系统行），下方输入框分“问一问（只读）”和“直接干预”。
- 右栏两个页签：工作记录（按任务分组，含启动核对）和改动（工作区未提交文件）。
- 地址里的线就是这一页的线。地址没给线、或者那条线已不在，显示第一条开着的线（不是主对话、没归档）；地址里是已归档的线，就去读已归档的列表。

## 2. 区块和组件树

见 §0.2。本页自己的组件是 `MemberCentre` 的组装、`MemberPanel`、`MemberDock`、`PastRecord`、`TracePane`；线视图、左栏、确认卡、Run 块是共用的。

## 3. 数据（读）

线的读在 `components/LineView/queries.ts`（`useLineRead`），本页的读在 `pages/Member/queries.ts`。按接口分查询、并行（裁定 7）；右栏和中栏的 `useLineRead` 键相同，Host 只被问一次。失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1 | 导航读（`bootstrap`、`goals/*`、`lines/list`、`goals/adviser-queue`、`decisions/queue`、`tasks/query`） | 见 `components/Rail/queries.ts` | 左栏那份 | 左栏、目标名、任务状态 |
| 2 | `lines/read` | `{workspace, key}` | 线视图读；`not_found` 保留左栏、丢线 | 页头、控制 |
| 3 | `lines/archived` | `{workspace, page:{limit:100}}` | 展开“已归档”时，或地址是已归档的线时（和左栏共用缓存） | 已归档的线 |
| 4 | `role-lines/read` | `{workspace}` | 每次；失败只少“建它的” | 线卡“建它的” |
| 5 | `network/read` | `{subject: runRef}` | 只在右栏打开一条 Run 记录详情时；关掉撤回 | 详情“连过的主机” |
| 6 | `host/reconcile-report` | `{}` | 每次；失败只让启动核对一节写错误加重试 | 启动核对 |
| 7 | `lines/page` | 四段 `executions`、`messages`、`copies`、`participation` 第一页 | 线视图读 | 记录、右栏分组 |
| 8 | `messages/view` | messageRef | 当页每条消息，并行 | 投递轨迹 |
| 9 | `messages/body` | `{messageRef, part}` | 每条消息 1–2 次；读到一次不再重读 | 气泡正文、回复 |
| 10 | `queries/read`、`queries/answer` | 副本的 Query | 当页每条副本；另：有“认定结果”控制时读一次取未知原因 | 问一问、侧线程、认定卡 |
| 12 | `executions/read` | 当前 Run | 每次 | 页头尝试、领取计划、写依据 |
| 13 | `controls/read` | 当前 Run 的 intentRef | 有控制意图时（线视图读） | 状态词、“已请求暂停，等安全点” |
| 14 | `executions/brief` | `{runRef}` | 当前 Run 有 `requeueRef` 时 | 接续说明 |
| 15 | `tasks/query` | 线的任务所属目标 | 线的任务不属于所选目标时 | 任务、重新入队 |
| 16 | `executions/steps`、`executions/running-commands` | 见共用 `useRunSteps` | 每个画出的 Run 块自己读；活的开着时 5 秒续读 | Run 块、长命令“停止” |
| 18 | `sessions/facts` | 线键 | 每次；失败只少“在等谁” | 等回复卡 |
| 19 | `sessions/history` | `{sessionRef, …, limit:100}` | 只在“轨迹”页签开着时 | 轨迹 |
| 20 | `files/list` + `files/uncommitted` | 工作区，前 100 个路径 | 只在“改动”页签开着时 | 改动 |
| 22 | `sessions/read`、`sessions/facts` | sessionRef | 点“重新启用”“归档”时，写之前读 | 写依据 |

`graph/hover` 不读（旧页读了不用，裁定 7）。

## 4. 动作（写）

线视图的写在 `components/LineView/actions.ts`（`useLineActions`），本页的写在 `pages/Member/actions.ts`。同一条线一次只写一个；写的时候这条线的按钮都灰；失败的字写在输入框脚注，下次操作清掉。失败的字从 `api/error-text.ts` 取。

| 触发 | 路由 | 参数 | 成功后 | 失败的字 | 确认 |
|---|---|---|---|---|---|
| 暂停 / 继续 | `controls/submit`；暂停中断的任务的继续走 `tasks/requeue` | 同执行链页 §4 | 状态变“已请求暂停，等安全点”→“已暂停” | `controlWriteTextOf` / `reworkWriteTextOf` | 否 |
| 取消 → “取消执行” | `controls/submit` kind `cancel` | 同上 | 重读 | 同上 | `ConfirmCard`“取消这次执行？”，正文按停没停在安全点两句 |
| 重新入队 | `tasks/requeue` | `reason:'在工作线页面重新入队'`，`expected:[Goal pin, Run pin]` | 重读 | `writeTextOf`；内层拒绝 `reworkWriteTextOf` | 否 |
| 我来处理 / 继续（核对） | `unknown-call-reviews/hold` / `release-hold` | 同执行链页 | 重读 | `reviewWriteTextOf` | 否 |
| 认定结果 → 认定 | 控制自己的路由（`executions/resolve-unknown` 或 `queries/resolve-unknown`） | `input:{runRef 或 queryRunRef, reason}`，`expected` 是控制的 pins | 关卡、清理由 | `attestWriteTextOf`，写在卡内 | 卡：必填理由，空就灰；按钮“认定执行已中断”/“认定这一轮已中断” |
| 发送（问一问） | `queries/ask` | `{sessionRef, question, commandId}`，只认 `queued` | 清草稿，记录里出现问题行 | `writeTextOf`，草稿留着 | 否 |
| 发送（直接干预） | `messages/send` | `input:{recipient, text, needsReply:true, entry:'person_intervention', goalRef?}`；`sendStatus` 是 `sent`/`awaiting_release` | 同上，气泡带“已排队” | 同上 | 否 |
| 长命令“停止”（Work） | 只开取消确认卡 | — | — | — | 是 |
| 长命令“停止”（Query） | `queries/cancel` | `{queryRunRef}` | 重读 | `writeTextOf`，写在那一步“停止”旁 | 否 |
| 重新启用 | 先 `sessions/read`，再 `sessions/reactivate` | `input:{sessionRef, reason:'在工作线页面重新启用'}`，`expected:[session pin]` | 记录末尾加“已重新启用” | `invalid` →“这条线已经回到活跃的工作线里。”；`capacity` →“<职责>工作线已到上限。先归档一条，或到设置里调高上限。” | 否 |
| 归档 | 先 `sessions/read` + `sessions/facts`，开卡；确认写 `sessions/archive-line` | `input:{sessionRef, reason:'在工作线页面归档', tasks:[每项“放下”], wait, confirmUnknownStopped}` | 回执；部分完成时卡变成恢复卡（“再试一次”→`sessions/archive-continue`，“不归档了”→`sessions/archive-release`） | `archiveWriteTextOf`；被拒先关卡，字写在脚注；恢复卡的失败留在卡内 | 卡“归档这条工作线？”：每项负责“放下”，等回复“取消等待”，说明若干行 |
| 换手（秘书线） | `secretaries/handoff` | `{commandId, session}` | “已换手给 <线名>”或“换手进行中，平台会接着做完。” | `busy` →“这条线上还有一项交接或归档没做完，等它做完。” | 卡：“换手：平台新开一位秘书，接手它没办完的请求；这条线会归档，原历史仍可读。” |

只改读的操作：点左栏线（换地址）、展开已归档、切“轨迹”/“改动”页签、开关 Run 记录详情、启动核对“重试”、“再看 50 步”。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`、`lineProject`、`lineSession`。
- 页内：对话/轨迹、右栏页签（工作记录/改动）；每条线自己的：右栏选中的记录行、在中间查看的旧记录、轨迹选中行（换线回到起点）；已归档展开、启动核对折叠；悬停卡（一次一张）；线视图自己的：问一问/直接干预、草稿（每条线每种方式各一份）、Run 块开合、取消卡；本页的卡（认定、归档、恢复、换手）和认定理由；在途、失败字、成功回执、长命令停止的失败字。
- 本机（裁定 15）：主题、显示档、右栏开合、宽度。

## 6. 交互细节

- **悬停卡**：页头状态、任务、控制、两种发送方式、左栏线行、右栏组头，鼠标和聚焦一样开关，一次一张。位置由 Floating UI 放：事实的卡开在下方，控制的卡开在下方靠右，发送方式的卡开在上方，放不下翻过去，不盖住被悬停的东西（决定 121-178 规则 5）。控制的卡写“何时生效、保留什么、之后”；等回复时状态卡逐行写“在等 <线名> 的回复，期限 MM-DD HH:mm”；任务卡写领取时用的计划和更新的当前计划。
- **矮窗口**：页头下的信息块最多占中栏 40%、内部滚，记录至少留 7.5rem。块尾“收起工作线信息 / 展开工作线信息”：收起时只留状态 · 任务 · 尝试一行（不带键名），只有任务名缩、带省略号，悬停是“全名 · 点了做什么”；没点过时，窗口 760px 高或更矮就收着（决定 121-178，occ-09）。
- **取消确认**：打开时焦点到“不取消”，Esc = 不取消，焦点回打开它的按钮。认定卡 Esc 也关卡、清理由。
- **归档/换手卡**：Esc 关卡；“归档部分完成”的恢复卡不能 Esc 关（只能点“不归档了”）；写入中也不能关（`ConfirmCard` 的 `escape={false}`）。认定卡开着时归档卡让位。
- **发送**：草稿空或在途时发送灰；成功才清草稿，失败保留。Ctrl/⌘+Enter 发送，单按 Enter 换行，中文输入法组字时不算（决定 121-178 第 5 包，重开裁定 16；线视图的 `LineComposer` 和共用 `Composer` 读同一条 `keyIs('send')`）。“直接干预”在线不能直接干预时灰，`title` 写原因。
- **右栏**：行点一下选中，再点取消；Run 记录选中时读主机，关掉撤回。“在中间查看”把那一组的行画到中间，顶上“回到这条工作线”。
- **定时器**：展开中的在跑 Run 块 5 秒续读；“正在建立咨询…”是 CSS 动画延时。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | `PageLoading` |
| 首读失败 | `PageReadError`：失败的字加“重试” |
| 没有线 | 只画“工作线”页头 |
| 线读不到、分叉 | 线视图只画左栏那一行（SPEC-6） |
| 归档线 | 只读：有归档横幅和能不能重新启用的说明；脚注“这条工作线已结束，只能问一问（只读）。…”；直接干预灰，没有暂停、取消 |
| 一个 Run 的步骤读失败 | 只那一块写一句；长命令读失败只去掉那一行 |
| 启动核对读失败 | 只那一节写错误加重试（R36） |
| 改动 | 不是 git 工作区写“这个工作区不是 git 工作区”；列表被截断写“只列了部分”（只看 `files/list` 自己的 partial） |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote` |
| 没连上 Host | 共用的“没连上 Host” |

## 8. 跨页链接

- 收件两行 → 主对话 `main?goal=<所选目标>`。
- “秘书（主对话）”行、页头任务、记录里的标记行、“需要你决定”提示 → 主对话。
- 右栏组头 → `main?goal=<该任务的目标>`。
- 左栏目标行：静的，不能点（R02；lead 合并时定照旧）。已完成的目标在本页也不跳交付页。
- 左下“设置” → `settings?…&from=member`。
- Run 块“看原始记录” → 执行链页。
- 页头“整页查看”（任务线）→ 执行链页 `chain?goal=&lineProject=&lineSession=`。
- 进来的地方：执行链页头的“整页查看”；主对话、计划、需要你决定线视图的整页链接；交付卡“我要审查”后链到秘书线。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/member.test.tsx`（17 项，场景 `Member.scene.mjs`，每项新导入一份场景，因为场景的写会改它自己的行）和 `tests/web/view-model/Q13-record-order.test.ts`；真 Host 冒烟 `tests/e2e/member.e2e.test.ts`。编号沿用旧测试。

- **左栏（R01–R03、P13-2、P13-8）**：收件两行的数和链接带目标；目标行是静的；主对话是链接、本页线 `aria-current`；行名“执行者 · … · 模块”；线卡“建它的 秘书 1”，`role-lines/read` 一次。
- **换线（R04）**：点左栏另一条线，地址换线，读它一次。
- **归档线（R07、P08-1）**：只读：直接干预灰、没有暂停和取消、有重新启用和说明、读一次。
- **接续和卡（P08-3、③、④、S7）**：接续说明三行，brief 读一次；任务卡“领取时用的计划”；等回复卡“在等 秘书 1 的回复，期限 …”，facts 读一次。
- **发送（R22、R24）**：`queries/ask` 一次，命令号是 UUID；`messages/send` 一次，需要回复，`person_intervention`。
- **轨迹（R35a–c）**：开了才读；点编号出原文，不读。
- **右栏（R30–R34、⑤）**：组头链到 `main?goal=`；有接续说明行；改动开了才读；详情读主机一次、没有“语义”“还没接通”；不读 `graph/hover`；关掉不读。
- **在中间查看（R19、R27、R28）**：在中间查看和回去都不读；侧线程有回答；没有“据此直接干预”。
- **启动核对（R36）**：读失败只坏那一节，带重试。
- **认定（S6）**：理由空时按钮不动；写一次 `executions/resolve-unknown`，带理由和 pins。
- **重新启用（GAPB-1 B1-1–B1-3）**：双击只读一次 Session、只写一次，带版本，回执“已重新启用”；上限句写在脚注，线还是归档的。
- **归档（GAPB-2）**：读 Session 和 facts；每项“放下”，没有“交给…”；Esc 关卡、不写；部分完成时写里每项是 drop，恢复卡 Esc 不关，“不归档了”释放一次。
- **换手（GAPB-3 B3-1、B3-3）**：换手写一次、“已换手给 秘书 n”；执行者线没有换手。
- **事实**：前三项是 状态、职责、负责范围；执行者写“写代码、跑检查”；负责范围是等宽字。
- **排序（Q13）**：跨年两条按时间排，不按“01-02”“12-30”串排。
- **谁的话（决定 121-178，`tests/web/pages/text-render.test.tsx` 的 B6/B7/C4/E2）**：你发的“把 /home/u/w/src/rules.js 第 9 行改成 254，读/写/执行 都要查”在中栏气泡、右栏行、旧记录气泡里都等于原文；智能体的“1）…2）…”分行、`**` 画成粗体，抬头“来自 秘书 1 的消息”；平台的断开通知写成页面的话，行的悬停是原句；右栏三行的副字是“直接干预 / 来自 秘书 1 的消息 / 来自平台的消息”。旧记录里智能体的消息带“被拒绝”时照样画出来（投递轨迹）。
- **矮窗口（决定 121-178，`tests/e2e/shrink.e2e.test.ts`）**：1024×600 下信息块收成一行，记录至少 120px，长任务名带省略号、状态和尝试不被截；“展开工作线信息”后“状态”键回来。

没有照写的旧测试：R26、R29 的“填入示例”“据此直接干预”（裁定 5）；R33 的“还没接通”（裁定 9）；R37–R39 的“回到本页线”（换线进了地址，裁定 4、13）。E3M-6 的身份算法对拍在线视图那边（`LineView/queries.ts`）；控制类的 R09–R17、E3M-11/15/16 S1–S5 是线视图的行为，在 `tests/web/components/LineView.test.tsx`。

## 10. 样式

- 本页 CSS `pages/Member/member.css`，前缀 `:where([data-page="member"])`：归档卡 `.member-confirm`（最高 55vh 可滚）、`.member-options`；投递轨迹；接续说明 `.brief-blk`；右栏 `.sg/.sgh/.sg-a/.chg-note/.row.kid`；“正在建立咨询…”的动画 `.spin/.cw*`；侧线程 `.side*`；轨迹 `.lg .btn-text/.raw`；窄屏时左栏行内边距收紧一条。
- 认定理由框 `.dc-field/.dc-input` 用 `styles/shared.css` 那份；左栏线的两行行 `.row.wl-line`、`.wl-arch`、`.is-arch`、`.lv-line.is-current` 也在 `shared.css`（只对成员页、执行链页生效）。
- 页头事实和控制的旧规则 `.mh*` 不再用：页头由线视图画（kit.css §19）。
- 布局：三列 232 / 1fr / 480，≤1240px 变 208 / 1fr / 420，≤960px 单列。

## 11. 示例数据和死代码（不搬）

- 模板里写死的示例记录块、示例逻辑（时钟、安全点、本地模拟的控制和回复）、四块板各一份的示例快照、示例分支、线视图的示例方法（约 1,870 行）。
- “填入示例”和“据此直接干预”的示例句（裁定 5）。
- 记录详情“语义”“关系”的“还没接通”、归档卡的“交给… / 转给…”（裁定 9）。
- 空函数 `hs.arrive`、`advance` 这类点了不做事的动作。

## 12. 边角功能

主路：看线在做什么、暂停/继续/取消/重新入队、问一问和直接干预。离主路远的：启动核对、改动和轨迹页签、记录详情和在中间查看、认定结果 / 重新启用 / 归档 / 换手、线卡“建它的”、四档显示。

已定（裁定 9、23）：能用的都搬，这次不藏。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 1,209 行、板内样式 104 行、逻辑 2,707 行，其中示例约 1,870 行；数据模式在用约 840 行 |
| 新页生产代码 | 约 1,090 行：`MemberPage` 102、`MemberCentre` 127、`MemberPanel` 193、`MemberDock` 60、`PastRecord` 109、`TracePane` 33、`queries.ts` 115、`actions.ts` 209、`lifecycle.ts` 63、`records.ts` 35、`member.css` 43 |
| 共用件为本页加的槽 | `LineView` 的 `headExtra`、`body`、`recordTop`、`factCards`、`leadFacts`、`dockSlot`，`ConfirmCard` 的 `escape`，`Rail` 的 `lineName`、`cardRows` |
| 新页测试 | `member.test.tsx` 256、`Q13-record-order.test.ts`、`member.e2e.test.ts` 44 |

## 15. 已定和待定

1. **“填入示例”“据此直接干预”**：已定，不搬（裁定 5）；钉着它们的旧测试随旧页删。
2. **发送方式的 `aria-label`**：已定，按真线名写（裁定 11）。
3. **项目名**：已定，读 bootstrap（裁定 11）。
4. **记录详情的“语义”“关系”**：已定，不画（裁定 9）。
5. **归档卡的“交给… / 转给…”**：已定，不画（裁定 9）。
6. **目标行静的还是链接**：已定，左栏按页面给开关（`rail-view.ts`）；成员页照旧是静的（lead 合并时定）。
7. **换线进地址**：已定，进（裁定 4，replace）。
8. **消息并发读、正文缓存**：已定，并行读，正文读到一次不再重读（裁定 7）。
9. **自己的线和别的线两套布局**：已定，统一成一个 `LineView`（裁定 13）。
   - **待定**：成员页没用 `LineViewContainer`，而是自己组装（为了本页的写和线视图的控制共用一个脚注和“写入中”）。施工请 lead 看过，没有专门裁定。
10. **“已请求暂停，等安全点”按钮**：已定，只留悬停卡（裁定 9）。
11. **读中、断流横条**：已定，加共用状态件（裁定 10）。
12. **`graph/hover`**：已定，不读（裁定 7）。
13. **记录按原始时刻排序**：已定，改（合并时统一第 3 条，几页的线视图一起变）。
14. **启动核对放在成员页右栏**：已定，照放（裁定 9：能用的都搬）。

另外合并时 lead 定的：用 `LineFacts` 的事实槽补回“职责”“负责范围”；左栏两行行的规则收进 `shared.css`。

## 来源

- 规格原稿：成员页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Member.dc.html`、读写在 `src/ui/boot.ts` 的 `readMember`、`readLineFacts` 和各个线写口（已删，见 be2163fc）。
- 施工：成员页包（线视图加了几个可选槽、`ConfirmCard` 的 `escape`、左栏的 `lineName`/`cardRows`、记录按真实时刻排序）；第二批合并时按 lead 12-01 第 3、6 条统一。
