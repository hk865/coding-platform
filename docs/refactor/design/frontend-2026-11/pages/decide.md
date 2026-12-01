# 需要你决定页（decide）

规格和落地（11-30 起草、12-01 按代码更新，lead 裁定见 README）。

**待定**（§15 逐条写）：
- Q6：页签上“已处理 n”的数。待处理页签的读不带已处理的两段，真 Host 上这个数是 0、不显示；要显示得另读或换一个数。现在照旧。
- 换目标时旧页会关掉右栏的节点页签，新页留着（地图补齐包没做，也没有裁定）。

## 0. 做成的样子

地址 `/workbench/decide?goal=&tab=&card=`（开着线时另带 `lineProject`、`lineSession`）。代码在 `src/web/pages/Decide/`，路由表 `pages/rebuilt.ts` 里 `decide` 一行懒加载 `DecidePage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `DecidePage.tsx` | 读地址，组外框：左栏（目标行点一下筛选、再点取消；收件两行打开第一张卡）、中栏（队列或线视图）、右栏。打开一行时右栏跟着卡走（有 Task 选中它，冲突卡点亮两边都要改的文件）。答完的放行卡等已处理的读回来，再开“以后这类都这样吗”。 |
| `queries.ts` | `useDecideRead`：队列一侧是和主对话共用的 `useDecisionQueue`；本页另读设置快照里的检查（有带 Task 的停止卡时）、已处理页签的规则、点了“看答复”的答复正文（读到就不再读）。卡的细节读失败只是那张卡“暂时读不到”；队列、登记、任务图失败是整页读失败。 |
| `actions.ts` | `useStepWrites`（和“继续”的固定原因 `CONTINUE_TEXT`）：步骤表单里要用本页读到的计划和任务行的五个写：重新入队 / 继续、重新检查、撤回检查并重新检查、延后 / 取消 / 恢复任务、添加修复任务。失败抛共用的 `CardWriteError`。卡的其余写口用 `DecisionCard` 的 hook。 |
| `useDecideUi.ts` | 本页状态：每张卡自己的输入、在途、失败（换卡不带走，答复成功清掉）；打开的步骤和表单；问秘书的输入框和行下问答；待落实的重试；存规则提议；点过的“看答复”；右栏地图的视图状态（悬停、关系悬停、最多 3 个固定、两张图进入的层级；换卡回到整棵树，换目标清掉固定）。 |
| `step-view.ts` | 纯函数 `stepViewOf`：十几种步骤的标题、说明、字段、确认按钮和能不能点；`budgetOf` 预算框的字折成 K。 |
| `CardStep.tsx` | 步骤表单：规则范围、已知事实、修复任务名和检查、说明、原因、预算、失败的字。修复步骤的“报告”只写名字（链接从来没接通，裁定 9）。 |
| `DecideDock.tsx` | 卡位：打开的卡（共用 `DecisionCard`，`placement="page"`）或请知悉、它的步骤、问秘书输入框（共用 `Composer`），没开卡时的提示。卡上的判法（要不要选项、确定灰不灰、说明框的话跟哪一步走）照旧页。 |
| `QueueView.tsx` | 队列视图：页头（筛选、两个页签、返回工作台、右栏按钮）、断流横条、筛选栏、加载 / 读失败、读不到的来源、分段的行和行下问答、两种空、卡位。 |
| `DecidePanel.tsx` | 右栏：共用 `AuxPanelContainer`（文件、命令、Diff 是共用的真页签），任务图和架构图两个页签由本页组：工具条、查找、结果、范围切换、树或大纲、图例、悬停卡、双击固定、右键新标签打开、进入这一层和面包屑、依赖连线、地图下和节点页的详情（共用 `MapNodeDetail`；第一个动作是“打开决定卡”）。右栏收起时什么都不读。 |
| `panel-map.ts` | 纯函数 `taskMapOf`、`archMapOf`：从进入的那一层画起，地图的展开、选中、查找、冲突点亮（超过 12 个文件不画当前工作）、方格、标签和悬停提示，交给 `maps/` 的布局。 |
| `decide.css` | 旧板 `<style>` 里本页独有的规则（队列行、问答、队列底部渐隐、卡位提示、缩略图不被图例挤），前缀 `:where([data-page="decide"])`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。

```mermaid
flowchart TB
  Page["DecidePage"] --> Shell["AppShell：split"]
  Shell --> Rail["RailContainer 左栏：目标行筛选、linkGoalId"]
  Shell --> Centre["中栏"]
  Shell --> Panel["DecidePanel 右栏"]
  Centre --> Queue["QueueView 队列"]
  Centre --> LV["LineViewContainer 线视图：开着线时"]
  Queue --> Head["CenterHead：筛选、两个页签、返回工作台、PanelToggle"]
  Queue --> Conn["ConnectionNote"]
  Queue --> States["PageLoading / PageReadError"]
  Queue --> Rows["分段的行和行下问答"]
  Queue --> Dock["DecideDock 卡位"]
  Dock --> DCard["DecisionCard placement page"]
  DCard --> Step["CardStep 步骤表单：DecisionField"]
  Dock --> Comp["Composer 问秘书"]
  Panel --> Aux["AuxPanelContainer"]
  Aux --> MapTabs["任务图、架构图：MapToolbar、MapSearch、ScopeSwitch、Crumbs、MapThumb、HoverCard、MapLegend"]
  Aux --> ND["MapNodeDetail 节点详情"]
  Aux --> Tools["文件、文件页、命令、Diff"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,LV,Head,Conn,States,DCard,Comp,Aux,MapTabs,ND,Tools shared
```

### 0.3 读和写（一览）

- 读：导航读（左栏那份）；决定队列（共用 `useDecisionQueue`：队列翻页到底、工作区登记、各目标的任务图、候选的方案和事实、结构提案的批次文件、知识通知的位置和恢复项）；本页的 `settings/snapshot`（检查）、`autonomy-rules` + `messages/read` + `decisions/card`（已处理页签的规则）、`materials/open`（看答复）；右栏的 `graph/hover`、`graph/detail`（共用 `readNodeDetail`）、`architecture/read`、`architecture/work-scope`、文件 / 命令 / Diff；线视图的读。细节见 §3。
- 写：卡的写口（`DecisionCard` 的 hook）：`decisions/answer`、`plans/apply`、`plans/abandon`、`decisions/notices/seen`、`requests/ask` / `requests/submit` + `requests/read`、`autonomy-rules/create`、`executions/resolve-unknown`、`knowledge/recover`；本页的五个步骤写：`tasks/requeue`、`workflow/driver-start`、`verification/reverify`、`settings/checks/withdraw`、`plans/propose` + `plans/apply`。线视图的写由共用 `LineViewContainer` 管。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（split，`usePanel`）、`RailContainer` / `useNav`、`LineViewContainer`、`AuxPanelContainer` / `useAuxState`、`DecisionCard` 全套块、`DecisionField`、写 hook（`useAnswerCard`、`useCandidateWrite`、`useMarkSeen`、`useAskCard`、`useSaveRule`、`useAttestCard`、`useRecoverKnowledge`）和 `CardWriteError`、`useDecisionQueue`、`Composer`、`CenterHead`、`PanelToggle`、`Button`、`Icon`、`StateSquare`、`ConnectionNote`、`PageLoading`、`PageReadError`、`MapToolbar`、`MapSearch` / `MapSearchResults`、`MapThumb` / `usePanZoom`、`MapLegend`、`ScopeSwitch`、`Crumbs`、`HoverCard`、`MapNodeDetail`；地图上的字和叠加物用 `MapThumb/map-card.ts`（`countLine`、`relatedOf`、`STATE_WORDS` 等）。

### 0.5 和旧页有意不同的地方

- `goal`（筛选）、`tab`、`card`（打开的卡）进地址，用 replace；地址里的卡不在了回到第一张（裁定 4）。
- 加载中不再画成“现在没有需要你处理的事”（裁定 10）；中栏顶有断流横条。
- 打开卡时卡下面不再漏出“选一条，决定卡会出现在这里…”（Q1）。
- 项目名读 bootstrap（裁定 11）；右栏“整页查看”的 title 是共用组件的通用一句（旧页写死“目标 1 在 10-04 14:15…”）。
- 左栏用共用左栏：工作线里也列秘书的线；目标行的数用 `nav.goals[].nText`（整个工作区、带“至少”，Q4）；线的悬停卡用共用的四行（Q5）。左栏去别页的链接（秘书线、线的成员页、收件箱去主对话）带导航选中的目标（`linkGoalId`），因为本页的 `goalId` 是队列筛选。
- 线视图用共用的那一个（裁定 13），所以中栏打开线时也画它的工作记录；离开线视图就不再读它（Q7）。
- 右栏文件、命令、Diff 是共用的真页签（旧页灰着写“还没接通”）；文件页不画“引用到草稿”：本页没有能引用的输入框（lead 主路合并时定）。
- 右栏地图接上了悬停卡、双击固定、右键新标签打开（节点页）、进入这一层和面包屑、依赖连线、选中任务后的节点详情（地图补齐包）。悬停卡的归属后接模块名（`graph/hover`），空组写“0/0 已满足”（和主对话一致，合并时统一第 8 条）；悬停卡和详情不画“负责”（旧页是桩“未分配”，第 8 条）。详情多了“新标签打开”，列在文件清单里的架构文件多了“打开文件”（同主对话，第 8 条）。
- 任务图根方格画目标的真实状态（旧页数据模式下取的是示例目标的状态）。
- 按目标筛选时“标为已读”不画（旧页灰着写“还没接通”，裁定 9）。
- 示例底座漏出的东西不再出现（裁定 5）。

## 1. 这页做什么

- 全局的“需要你决定”队列：两级，“要决定”（卡）和“请知悉”（通知）；另有“已处理”页签，分“已答复、待落实”和“已处理”两段。
- 点一行，决定卡出现在原来输入框的位置。卡上可以选项、写话、加批注、点动作（重新入队、延后、采用……），每张卡都能先“问秘书”。
- 左栏和主对话一样能点工作线，中栏换成这条线的线视图；右栏是任务图和架构图，跟着打开的卡走。
- `goal` 有两个作用：定读哪个工作区；作为队列的目标筛选。

## 2. 区块和组件树

见 §0.2。页面五块：左栏 | 分隔 | 中栏（队列视图或线视图）| 分隔 | 右栏。

步骤表单的种类（共用一个 `CardStep` 外壳：标题和说明、字段、失败行、返回 / 确认；字由 `step-view.ts` 给）：

- 存规则（以后这类都这样吗：范围单选）
- 重新入队（原因必填、说明可选、预算）
- 附上说明作为新依据（说明必填）
- 重新检查 / 重新验收（说明可选）
- 撤回这些检查并重新检查（列出检查）
- 添加修复任务（名字、失败的检查勾选、报告、完成后）
- 核对未知结果（已知事实 + 你的判断必填）
- 延后 / 取消 / 恢复任务（说明 + 原因可选）
- 放弃候选
- 恢复这个文件
- 标为已读前的确认

## 3. 数据（读）

队列一侧在 `components/DecisionCard/queue.ts`（`useDecisionQueue`，和主对话共用一份，lead 主路合并时定），本页另外的读在 `pages/Decide/queries.ts`。按接口分查询、并行（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1 | `bootstrap` | — | `HostGate` 读一次 | 游标 |
| 2 | `goals/read` | 每个工作区试一次 | 地址有 `?goal=` 时 | 定范围 |
| 3 | `workspaces/registration` | 工作区 | 每次（`revision: 'page'`，失败算整页） | “标为已读”的 Workspace pin |
| 4–8 | 导航读（`goals/list`、`goals/display`、`lines/list`、`goals/adviser-queue`、`decisions/queue` 计数） | 见 `components/Rail/queries.ts` | 左栏那份 | 左栏、筛选栏、页头 |
| 10 | `lines/archived` | 工作区 | 左栏“已归档”展开时 | 已归档的线 |
| 11 | `decisions/queue`（正文，翻到底） | 待处理：`waiting_answer` + `notices`；已处理：`answered_pending_application` + `history`；有筛选时带 `goalRef` | 每次；一个查询 | 队列、卡 |
| 12 | `plans/proposal` + `decisions/candidate-card` | 候选卡的 pin | 每张待答候选卡各一次 | 候选卡详情 |
| 13 | `architecture/proposal-batch-files` | batchRef | 有待答结构提案卡时，每张一次 | 结构提案卡详情 |
| 14 | `knowledge/problems` + `knowledge/recovery-items` | noticeId | 每条知识类请知悉 | 通知的详情和“恢复” |
| 15 | `tasks/query` | goalRef | 每个带 Task 卡的目标一次 | 停止卡的标题、动作、详情；写口要的计划 |
| 16 | `settings/snapshot` | — | 有带 Task 的停止卡时 | 失败检查的命令、撤回步骤 |
| 17 | `materials/open` | 卡的答复正文 | 点“看答复”后；读到不再重读 | 卡里多出“你写的话”和批注 |
| 18 | `autonomy-rules`；每张已批准放行卡再 `messages/read` + `decisions/card` | — | 只在已处理页签 | “以后这类都这样…”和已存规则行 |
| 19 | `tasks/query` | 右栏的目标 | 右栏要读、这个目标在 #15 没读过时 | 任务图 |
| 20 | `graph/hover` | goalRef | 右栏是任务图时 | 悬停卡的模块名 |
| 21 | `graph/detail`（分页）、`files/uncommitted`、`architecture/read` | goalRef + taskId | 右栏选中任务时（共用 `readNodeDetail`）；失败只留树上的详情（N12） | 节点详情 |
| 22 | `architecture/read`、`architecture/work-scope` | current | 右栏是架构图时；“当前工作”才读 work-scope | 架构图 |
| 23 | 线视图的读 | 线键 | 开着线时（共用 `useLineRead`）；离开就不读 | 线视图 |

- 细节读失败只是那张卡“暂时读不到”；队列、登记、任务图失败是整页读失败。部分来源读不到时写“暂时读不到：…。其余照常显示。”，计数写“至少 n”。
- 左栏目标行的数用导航读的 `nText`（整个工作区）。

## 4. 动作（写）

卡的写口在 `components/DecisionCard/actions.ts`，步骤的五个写在 `pages/Decide/actions.ts`。每次点击一个新请求号；同一张卡写在途时挡住第二次；卡上的失败字按卡记，画在卡里的红字行；步骤里的失败字画在步骤里。失败的字都从 `api/error-text.ts` 取（`cardWriteTextOf`、`reworkWriteTextOf`、`planWriteTextOf`、`attestWriteTextOf`、`settingsWriteTextOf`、`projectWriteTextOf`、`knowledgeWriteTextOf`、`writeTextOf`）。

| 触发 | 路由与参数 | 成功后 | 失败的字和位置 | 确认 |
|---|---|---|---|---|
| 选项卡 / 冲突卡选一项后“确定”；答复框写话后“确定” | `decisions/answer`：`{source, selection, text, annotations}`；冲突卡 selection 按目标顺序算；`expected` = 卡的 pins | 卡离开“要决定”，这张卡的输入清掉，冲突点亮清掉 | 撞版本“这张卡依据的事实刚变过，等页面刷新后再看一次。”（先重读）；必须选项“这张卡要选一项；只想说话，点‘问秘书’” | 无 |
| 同上，Host 回 `application_not_recorded` / `awaiting_resume` | 同上 | 切到“已处理”，选中这张卡，写“已答复，落实没记上。”或“已答复。目标暂停中，继续目标后再点‘重试落实’。”，出“重试落实” | — | 无 |
| “重试落实” | 同一请求号、内容、版本重放 `decisions/answer` | 卡变“已落实” | `writeTextOf` | 无 |
| 结构卡“重新提”+ 原因 | 同 `decisions/answer` | 卡关掉 | 同上 | 原因必填才可点 |
| 放行卡（派活 / 叫停）批准 | 同上 | 转到“已处理”，等数据回来后开“以后这类都这样吗”步骤 | 同上 | 无 |
| 只问秘书的四种来源，只写话“确定” | `requests/ask`（有请求轮）或 `requests/submit`，再 `requests/read` | 这一行下面多一问一答（答复没到写“还在等答复。”） | `writeTextOf` | 无 |
| “采用”（候选卡） | `plans/apply {proposalRef, expectedProposalRevision, decisionRefs:[]}`，`expected:[Goal pin]` | 卡离开 | “这份候选已经变了，请重新查看。”；`source_stale`“这份候选已经过期……”；其余 `planWriteTextOf` | 无；过期时按钮灰 |
| “放弃”→ 步骤 | `plans/abandon {proposalRef}`，`expected:[proposal, goal]` | 卡关掉 | 步骤里红字 | **要** |
| “重新入队”→ 步骤 | `tasks/requeue {taskRef, afterRunRef, reason, budget?, note?}`，`expected` Goal + Run pin | 卡关掉 | `reworkWriteTextOf`；内层拒绝的原因句 | **要**：原因必填；有预算时必须大于上次（“要大于上次的 nK”） |
| “继续”（任务暂停卡） | `tasks/requeue`，reason 是固定句 `CONTINUE_TEXT` | 卡关掉 | 卡内红字 | 无 |
| “继续”（目标级中断） | `workflow/driver-start {advance:{…, kind:'select_work'}, queryProfileIds:[]}` | 卡关掉 | `reworkWriteTextOf` | 无；说明框的话不随这次发出 |
| “附上说明作为新依据”→ 步骤 | `verification/reverify {predecessorRoundRef, note}`，`expected:[轮次 pin]` | 卡关掉 | `reworkWriteTextOf` | **要**：说明必填 |
| “重新检查 / 重新验收”→ 步骤 | 同上，说明可空 | 同上 | 同上 | **要** |
| “撤回这些检查并重新检查”→ 步骤 | 每个检查一次 `settings/checks/withdraw`（`not_found` 跳过），再 `verification/reverify` | 同上 | 未确认“撤回已保存，Host 还没确认，所以没有重新检查。再点一次……”；`settingsWriteTextOf` 或“撤回没有成功，可以重试。” | **要** |
| “核对未知结果”→ 步骤 | `executions/resolve-unknown {runRef, reason}`，`expected` Run pin | 卡关掉 | `attestWriteTextOf` | **要**：判断必填 |
| “延后 / 取消 / 恢复任务”→ 步骤 | `plans/propose` 无 issues 再 `plans/apply`，都钉 Goal pin | 卡关掉，任务图变 | `planWriteTextOf` | **要**；原因可选 |
| “添加修复任务”→ 步骤 | 同上，草稿里加修复任务；理由的来源是失败检查的报告 | 卡关掉 | 没有公开角色时“写入失败。”；其余 `planWriteTextOf` | **要**：名字必填、至少勾一个检查 |
| “标为已读”（请知悉） | `decisions/notices/seen {workspace, displayToken, seenThrough}`，`expected:[Workspace pin]` | 这条离开请知悉 | `cardWriteTextOf` | 还有没恢复的文件时**要**；按目标筛选时不画 |
| 通知详情行尾“恢复”→ 步骤 | `knowledge/recover {noticeId, itemNo}` | 那一行变“已恢复” | `knowledgeWriteTextOf` | **要** |
| “以后这类都这样…”→ 步骤“存成规则” | `autonomy-rules/create {actions, scope, limits, expiresAt:null, approvedFrom}` | 卡上写“已存成规则，以后这类直接放行”和规则行 | “没存上：”+ `projectWriteTextOf` | **要**（选范围） |
| 问秘书输入框“发送” | 同“只问秘书” | 问答接到这一行下面，输入框关掉 | `writeTextOf`，写在输入框脚 | 无 |
| “去主对话说” | 不写；路由内跳到主对话 | — | — | 无 |
| 线视图的控制和发送 | 共用 `useLineActions` | — | 线的脚注 | 取消要确认 |

只读不写的：“看答复”；“在架构图里看”（冲突卡：右栏切架构图、点亮重叠文件）；卡头路径（有 Task 时右栏切任务图选中它并读详情；冲突卡切到这个目标的任务图；都没有时灰，提示“这一条在图上没有对应的任务”）。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`（筛选）、`tab`（`open` / `done`）、`card`（打开的卡）；开着线时 `lineProject`、`lineSession`。
- 页内：卡的“稍后处理”、详情展开；每张卡自己的输入（选项、说明、批注、批注开合）、在途、失败，按卡键存，换卡不带走、回来还在、答复成功清掉；步骤和表单（离开这张卡就关）；落实重试（只在这次页面里有效，裁定 17）；存规则提议；问秘书（哪张卡、草稿、在途、失败、行下问答，只在页内，裁定 17）；右栏地图（页签、要画的目标、选中、视图、范围、冲突点亮记在点亮它的卡上、进入的层、展开、悬停、查找、图例、固定）。
- 本机（裁定 15）：主题、两栏宽度、右栏开合。

## 6. 交互细节

- **Esc**：取消确认卡里等于“不取消”，焦点回到打开它的按钮，不发请求。地图查找框按裁定 12：第一次清掉查找词（连冲突点亮一起清）并收起结果，第二次离开输入框；回车选第一个匹配。
- **焦点**：取消确认卡打开时焦点到“不取消”；不设焦点陷阱。卡位用 `key={cardKey}`，答完一张卡后焦点不会落到下一张卡的同一个按钮上。
- **悬停**：左栏线行的信息卡（只用已读数据）；地图节点的信息卡；线视图控制按钮和两种发法的说明卡。
- **拖动分隔**：共用外框（一步 16px，Shift 64px，Home 复原，End 最大，双击复原；左栏 180–360，右栏 360 到“总宽 − 左栏 − 360”）。
- **滚动**：队列区底部 28px 渐隐；地图缩略图可拖动平移、滚轮。
- **下一条**：在当前列表里循环（不分级别），位置 n/m 只数同一级别的行。
- **问秘书**：卡换成输入框，草稿预填说明框里的话（有说明框时）；点 × 回到卡。
- 答完的卡如果点亮了冲突，右栏回到“当前工作”。
- 地图上点一个在队列里有卡的任务，同时打开那张卡（`cardFor`；已处理页签、开着线时没有，节点审核卡不给）。
- **定时器**：本页自己没有。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 加载中 | `PageLoading`，不画成空（裁定 10，Q10） |
| 待处理空 | “现在没有需要你处理的事。处理过的在“已处理”里。” |
| 已处理空 | “还没有处理过的事。” |
| 部分来源读不到 | “暂时读不到：计划候选、注记。其余照常显示。”，不出空状态；计数写“至少 n” |
| 首读失败 | 中栏一行读失败的字加“重试” |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote`（Q9） |
| 没连上 Host | 共用的“没连上 Host” |
| 没有工作区 | 空队列 |
| 线读失败 / 线分叉 | 线视图只画左栏那一行 |
| 右栏读失败 / 空 | 查找框旁写失败的字；“这个目标还没有采用的计划”；“还没有采纳的架构”；当前工作空时“现在没有执行中、需要你决定或失败的任务在改文件。切到“全部”看整棵树。” |
| 节点详情读失败 | 只留树上的详情，树照常（N12） |

## 8. 跨页链接

从这页出去：
- “返回工作台”、左栏“秘书（主对话）”、“去主对话说”：`main?goal=<导航选中的目标>`。
- 节点审核卡的行：`main?goal=<id>&review=1`（主对话开页时打开这个目标的节点审核卡，然后把参数去掉）。
- 线视图“整页查看”：没有 Task 的线去成员页，有 Task 的去执行链页，带 `goal`、`lineProject`、`lineSession`。
- 右栏“整页查看”：`tasks?goal=`；“完整架构图”：`architecture?goal=<导航选中的目标>`（N51）。
- 左栏已完成的目标：交付页（裁定 18）。
- “设置”：`settings?<本页全部参数>&from=decide`，设置页返回回到本页带原参数。

进来的链接：主对话左栏、目标栏、卡位“全部”“暂时读不到”：`decide?goal=`；任务图页“需要关注 · 需要你决定 n 张卡”：`decide`（不带目标）。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/` 下四个文件（场景 `Decide.scene.mjs`，小工具 `decide-scene.tsx`：每个测试一份新场景、补场景不答的写），编号沿用旧测试；真 Host 冒烟 `tests/e2e/decide.e2e.test.ts`。

- **队列（`decide-queue.test.tsx`）**：左栏“需要你决定”数待答卡，点了打开第一张（D01）；三条自动返工是“请知悉”行，第一条按摘要写（D02）；点目标行队列只剩这个目标，筛选栏写它（D03）；首读在路上时不说“没有要处理的”（Q10）；读不到的来源写出来，页面不说空（D9）；默认“待处理”，“已处理”列答过的卡、“看答复”时才读答复正文（D09/D10）；`?goal=` 画筛选栏，清除后读全部目标（Q2）；`?goal=` 点亮这个目标行，再点同一行看全部（Q2b）；地址里的卡打开，不在了回到第一张（裁定 4）；右栏收起时“下一条”不读（D16）；“稍后处理”关卡、行留着（D17）；“返回工作台”带目标、秘书行是回主对话的链接（D11/D45）。
- **写（`decide-writes.test.tsx`）**：重新入队原因空时确认灰，然后送 Task、Run 和 Goal + Run pin（D34/D22）；说明框的话进重新检查的说明（T5/D26/②）；延后任务提议新计划并采用，都钉 Goal（D20）；目标中断卡的“继续”启动目标驱动（D24）；冲突卡要选项，用冲突选择和 pins 答复，“重试落实”重放（D30b/D30/B5-1）；“采用”带 proposal 和 Goal pin，过期的灰、“放弃”先问（GAPA1 T1/T2）；批准派活放行卡后提议“以后这类都这样吗”并存目标规则（A3 T1）。
- **请知悉、问秘书、右栏和线（`decide-notices.test.tsx`）**：“标为已读”送这一页自己的 token 和位置（D28）；按目标筛选时“标为已读”不画、不写（N06）；撤回的注记列文件，“标为已读”先问，“恢复”写一项、行消失（⑤a）；“问秘书”打开输入框引用卡、不读，空问题发送灰，“不问了”回到卡（D31/D44b/D41）；没有请求轮的卡在卡的目标上提交、问答写新一轮（D43b/D44a）；停止卡的路径打开任务图（N01/⑤）；“在架构图里看”读架构、切页签、点亮两目标（N02/⑥）；工作线用它的键读 `lines/read`，回去后不再读（D04/Q7）。
- **右栏地图（`decide-map.test.tsx`）**：任务图读 `graph/hover`，卡路径读详情（E3D-17 ⑤）；`graph/detail` 读失败时树、页签照旧（N12）；点一个在队列里有卡的任务打开那张卡，它的悬停卡和详情不画“负责”；没有目标筛选时左栏链接带导航选中的目标。

没测到的：预算（D35/D35b）、核对未知（D25）、添加修复（D21/D36/D37）、恢复 / 取消任务（D27/D23）、撤回检查（①）这几步的生产代码做了，但场景里四张停止卡共用同一个 Task 行，测不到。

## 10. 样式

- 本页 CSS `pages/Decide/decide.css`，前缀 `:where([data-page="decide"])`：队列行和问答 `.dq*`、队列底部渐隐、`.dock-hint`、缩略图不被图例挤 `.pbody > .tp-view.is-pan`。
- 决定卡的 `.dc-acts`、`.dc-step`、`.dc-row2` 和详情里一个文件一行（`.decision .dc-facts > dd > .d-file`）在 `components/DecisionCard/decision-card.css`；`.dc-field/.dc-input/.dc-check*` 和任务图缩略 `.tp-*` 在 `styles/shared.css`（Q18，裁定 14）。
- 用到的 kit.css：方格和点、按钮（`.is-off` 是 `pointer-events:none`）、外壳和分栏、左栏和线行、中栏页头和页签、对话、选项、底部和决定卡、右栏、方格树、页签条、文件 / 文件页 / 引用 / 命令 / Diff、线视图。
- 布局：五列网格，宽度变量 `--rail-w` / `--panel-w`；≤1240px 时 208/420；中栏队列用 `.col.narrow`，卡位 576px 居中。

## 11. 示例数据和死代码（不搬）

- 只在没有令牌时用的示例（约 2,650 行，占逻辑 46%）：示例目标和任务、示例架构（含 77KB 的目录串）、示例队列和效果、示例工作线和快照、示例工作区、示例分支、线视图里模拟的控制。`budgetOf` 数据模式在用，搬成 `step-view.ts` 的纯函数。
- 数据模式里漏出来的示例：卡位下面总写“选一条…”、写死的项目名和右栏 title、只在示例里有的处理后系统行。
- 永远为空的引用（本页没有能引用的输入框）、只对示例开关有用的重置、“轨道”按钮。

## 12. 边角功能

不在主路上的：知识通知的详情和“恢复”、存规则提议、结构提案卡的文件清单、撤回检查并重新检查、添加修复任务、核对未知结果（出现时必须能做）、答复框的批注、“看答复”、问秘书和行下问答、左栏已归档线和悬停卡、中栏线视图、右栏的架构图页签、大纲、查找、图例、固定、进入这一层、缩略平移、关系连线、文件 / 命令 / Diff、深浅切换、分隔拖动、放大右栏。

已定（裁定 9、23）：能用的都搬，这次不藏；没接通的（修复步骤的“报告”链接、按目标筛选时的“标为已读”）不画。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板约 1,150 行、逻辑约 5,740 行；示例约 2,650 行；数据模式自己的约 1,370 行 |
| 新页生产代码 | 约 1,830 行：`DecideDock` 386、`DecidePanel` 304、`actions.ts` 207、`DecidePage` 171、`step-view.ts` 154、`queries.ts` 127、`QueueView` 103、`panel-map.ts` 98、`useDecideUi` 93、`CardStep` 91、`decide.css` 25；队列读在共用 `DecisionCard/queue.ts`（173） |
| 新页测试 | `decide-queue` 155、`decide-writes` 141、`decide-notices` 125、`decide-map` 57、`decide-scene` 38、`decide.e2e.test.ts` 44 |

## 15. 已定和待定

1. **示例底座漏出的“选一条…”**：已定，只在没开卡、列表不空时画。
2. **写死的字**：已定，项目名读 bootstrap（裁定 11）；“整页查看”的 title 用共用组件的通用一句。
3. **目标行序号**：已定，照共用左栏的规则（裁定 12）；目标行不带“目标 n ·”前缀。
4. **目标行的数**：已定，用导航读的 `nText`（整个工作区、带“至少”），和别的页一样。
5. **线的悬停卡**：已定，统一用共用左栏的四行（负责、正在做或原因、最近一步、叫醒）。
6. **“已处理 n”的数**：**待定**。现在照旧：只在读到数时画，待处理页签的读不带已处理那两段，真 Host 上不显示。
7. **离开线视图不撤读**：已定，离开就不读（线视图只在开着线时挂）。
8. **变化流的重读范围**：已定，按项目过滤、按 kinds 表失效（裁定 6，表在 [foundation.md](../foundation.md) §3.6）。
9. **断流、页面太多横条**：已定，共用 `ConnectionNote` 放在中栏顶（裁定 10）。
10. **加载中**：已定，用共用 `PageLoading`（“正在读取…”）。
11. **地址栏的 `card`**：已定，进；地址里的卡不在了回到第一张（裁定 4）。
12. **决定卡和主对话卡位共用**：已定，一个 `DecisionCard`，块由页面给（`placement` 区分卡位和本页），写口 hook 共用；决定队列的读也只留一份。
13. **右栏文件、命令、Diff**：已定，用共用右栏的真页签（裁定 9）；文件页的“引用到草稿”不画（本页没有能引用的输入框，lead 定）。
14. **线视图留不留在本页**：已定，留，用共用 `LineView`（裁定 13）。
15. **问答只在内存**：已定，照旧放在页内状态（裁定 17）。
16. **右栏地图的“固定”“进入这一层”**：已定，搬（裁定 9），由地图补齐包接上。
17. **`budgetOf` 放哪**：已定，放在本页 `step-view.ts` 的纯函数里，解析照旧用 view-model 的 `budgetTokensOf`。
18. **样式**：已定，几页共用的进 `styles/shared.css`，只属于决定卡的进组件文件夹，本页的进 `decide.css`；不进 kit.css（裁定 14）。
19. **地图查找框的 Esc**：已定，统一成裁定 12 那种（第一次清词收起结果，第二次离开）。

另外：换目标时右栏的节点页签留着（旧页会关），**待定**。

## 来源

- 规格原稿：需要你决定页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Decide.dc.html`、读写在 `src/ui/boot.ts` 的 `readDecide`、`readDecisionQueue` 和卡、步骤的写口（已删，见 be2163fc）。
- 施工：需要你决定页包；主路合并时决定队列读收成共用的 `useDecisionQueue`；地图补齐包接上右栏地图和节点详情、左栏 `linkGoalId`；第二批合并时按 lead 12-01 第 8 条统一“负责”和右栏动作。
