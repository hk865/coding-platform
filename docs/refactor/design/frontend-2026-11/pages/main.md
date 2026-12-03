# 主对话（main）

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q1 的一部分：右栏当前页签（任务图 / 架构图 / 文件 / 文件页 / 命令 / Diff）要不要进地址栏。裁定 4 没列它，现在不进。
- 没有工作区时左栏、目标栏、任务图和旧页不同（旧页画“状态未读 0/0 已满足”的目标栏和一棵空树，新页不画）。lead 定“以后再说”。
- Q11：对话这一栏要不要做成主对话和计划页共用的组件。现在两页各自组装，共用的是对话小件和 Run 步骤。
- Q13 的一部分：以后主对话右栏要不要复用任务图整页的真轨道。

## 0. 做成的样子

地址 `/workbench/main?goal=&lineProject=&lineSession=`，加两个一次性入口 `?review=1`、`#flow=<noteId>`；`/workbench/` 转到这页，保留查询参数。代码在 `src/web/pages/Main/`，路由表 `pages/rebuilt.ts` 里 `main` 一行懒加载 `MainPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `MainPage.tsx` | 路由页。读地址参数（`goal`、`lineProject`、`lineSession`、`review`、`#flow`）；换目标（留草稿、关线）、开线、回到主对话都改地址；组装外框：左栏（`RailContainer`，`keepOrder`，收件两行打开卡位里第一张同类的卡，没有卡而队列说有要决定的就去需要你决定页；当前目标行下面不再列请知悉，决定 121-178 第 4 包）、中栏（`MainConversation` 或线视图）、右栏 `MainPanel`。页面级状态：草稿和引用（`useMainDraft`，换目标、开线都留着）、节点审核的回执行（按目标存，只在页内）、地图要选中什么（`MapAsk`）、开着的节点审核卡是哪个目标。决定 121-178 第二批：大窗格开着哪张图就交给窗格区的 `yieldTo`；跳到图上的五处入口（卡头定位、冲突卡的重叠文件、窗格架构图详情里的任务、节点页的路径、`#flow=`）都走一个 `Jump`：大窗格开着同一张图时只改大窗格的地址、在那里选中，不动窗格区，否则照旧打开右栏、切页签（问题表 A1）；卡位开着的卡的“详情”页签（`CardDetailPane`、`useCardDetailTab`，关掉后的 `reopen` 交给卡位，W5）；收起中栏的角标数卡用 `cardCountOf`（B2）；空对话的示例交给草稿（C14）。 |
| `MainHead.tsx` | 页头：目标名（没有目标时“还没有目标”）、秘书（主对话）、自治档菜单、对话页签（只有“对话”）、显示档、右栏按钮。目标名是短标题（“完成标准：”之前那段），用 `InlineText` 画行内代码和粗体；放不下时只有它缩，带省略号，悬停是去掉记号的全名。中栏窄于 32rem 时自治档和显示档收进“…”，右栏按钮留在外面（决定 121-178）。 |
| `MainThread.tsx` | 对话这一栏：断流横条、首读失败的字和“重试”、加载中、“还有更早的对话”、各轮（你的话和“交给 秘书 n”、Run 块、回答、挂在请求下的卡折叠行）、节点审核回执和本页的退回回执、本页加的行（等重读的气泡、目标控制的回执）、最新请求的“请求的处理”、页面级折叠行、方案卡。秘书的回答按 Markdown 画，计划回答给摘要（`AgentProse`）；平台内部的轮次折成一条安静的系统行：路由轮写“平台内部路由：这条请求转交或归入目标”，被并进正在进行那一轮的追问在你的气泡下写“这条追问并进了正在进行的一轮，一起回答”，不画运行块（决定 121-178 R7、W4）。滚动照裁定 16。决定 121-178 第二批：页面级折叠行一件事一行，并进计划候选的 change_pending 不单列（对核查的裁定 B4）；等你决定的那一行是暖色菱形加“要你决定”，请知悉是灰铃（`FoldRow`）；“请知悉：…”行和需要你决定页同一句。没有对话的时候（没有行、没有更早的、没在读）正文列里一节“怎么开始”：两行说明、“比如（点一下填进输入框，不会发出）：”和三句示例；点一句，草稿空着或还是一句没改过的示例时换成它，人自己打过字时接在后面，输入框拿到焦点，不发送（第 5 包，问题表 C14）。 |
| `MainRunRow.tsx` | 一轮的 Run 块：自己读步骤（活的开着时 5 秒重读，结束的读一次），步骤行用共用 `RunSteps`；一句话的回答没有箭头、点了不展开；咨询轮的“停止”发 `queries/cancel`。 |
| `IdeasCard.tsx` | 方案卡：A、B… 单选，选中的展开说明（按 Markdown 画）；“在对话里修改”、“采用方案 X”。只有请求最后一个已答的轮次能改、能采用。不编版本和采用状态（T-A20）。 |
| `MainDock.tsx` | 底部，放在共用的停靠区 `Dock` 里：共用 `GoalBarContainer`（“需要你决定 n”只数这个目标的要决定卡，并掉的也数，用 `cardCountOf`，和左栏同数，决定 121-178 对核查的裁定 B2；读不全写“至少 n”；三张确认卡开着时卡位和输入框让开；页面没有在显示的目标时不画，W8）、卡位 `MainCardSlot`、主输入框（共用 `Composer`，Ctrl/⌘+Enter 发送）。卡或确认卡开着时输入框不画。卡位开着卡时停靠区限高，上面一条可拖的横分隔（决定 121-178 规则 3）。 |
| `MainCardSlot.tsx` | 卡位：队列的要决定和请知悉一次一张，用共用 `DecisionCard`（`placement="dock"`）。普通卡：卡头（定位、位次、全部、下一条、稍后处理）、答复框和批注、冲突选项、详情、问秘书、主按钮（确定 / 采用候选 / 让秘书补检查 / 请知悉卡上的“全部标为已读（n 条）”），选项和字按 cardKey 记。“全部标为已读”的计数、先问和写是共用的 `useSeenAll`、`SeenAllConfirm`，和需要你决定页同一套。请知悉卡的标题用 `TextParts`（缩短的 id、路径、时间悬停看全值）。卡头的“全部”去需要你决定页这个目标所在工作区的全部（`all=1`）。决定 121-178 第 4 包：窗格在旁边时卡只留卡头、标题、一句为什么、选项或答复框、按钮，详情在窗格的“详情”页签（`rowDetailOf` + `CardDetailPane`，和需要你决定页同一套）；窗格不在旁边（右栏隐藏、全部收起、一栏排）时卡上照旧“详情 / 收起详情”原地展开。详情页签被 × 关掉后，卡上出一颗安静的“详情”，点了重开页签（W5）。冲突卡三个选项带说明，选项组叫“怎么处理冲突”。节点审核卡：共用 `NodeReviewBody`，提交 / 认可 / 退回重做；卡开着时读正文，读到就把右栏切到只看这一步文件的 Diff，卡走了撤掉过滤。 |
| `MainMap.tsx` | 右栏两张地图：任务图（导航读到的已采用计划，树 / 大纲、查找、图例、在大窗格里打开）和架构图（当前工作 / 全部，冲突卡的重叠文件点亮，查找，语义联系）。两张图都有悬停卡、双击固定、右键新标签打开、点组先展开再选中、详情（共用 `MapNodeDetail`）、进入这一层和面包屑、依赖连线；选中流程时非流程行变暗、画语义弧。决定 121-178 第二批：地图下的详情套 `DetailUnder`（横线可拖、能收成一行，比例和收起存本机）；图例是浮层（`thumbLegendOf`）；大窗格开着同一张图时不画“在大窗格里打开”“完整架构图”；冲突时查找框旁写“两个目标都要改 n 个文件，图上找到 m 个”，图外的文件列成“不在架构图里”（`conflictRows`）；当前工作写“正在处理 n 个文件，在 m 个模块”，数取 Host 的 `architecture/work-scope` counts，树上没有的另说“其中 k 个不在架构图里”（`workNoteOf`）；这两句截了有悬停全文（问题表 A4、A5，小修 F2）；没有图时两张页签各写两行“图怎么才会有”，不画图例和大窗格入口（D8）；选中的流程变了（`#flow=`、语义块里点一条）范围切到“全部”，人可以再切回（D10）。 |
| `semantic.ts` | `readSemanticPages`：语义联系和流程各读到底（超 100 页算“太多”），只在语义联系开着时读。`flowMarks`：选中的流程画在架构图上。 |
| `queries.ts` | `useMainRead`：导航、`main/read` 分页链、最新请求的 `requests/read`、决定队列、自治档锁、收件人、展开的已答卡正文，交 `adaptMain` 变成页面数据。`SnapshotReader`：只在检查通知展开时读设置快照。 |
| `queue.ts` | 决定队列本身是共用的 `useDecisionQueue`；这里只留 `readNodeReview`（开着的节点审核卡的 `goals/delivery` 和这些文件一次 `files/uncommitted`）。 |
| `actions.ts` | 本页的写：`useSelectIdea`（采用方案 X）、`useStopQueryRun`（咨询轮的停止）。发送用共用的 `useSubmitRequest`。 |
| `local.ts` | `useGoalLocal`：屏上这个目标的页面状态（更早读了几页、正在改哪组方案、脚注的失败字、发送中、等重读的气泡、目标控制的回执、卡位开着哪张卡、在问哪张卡、Run 块和折叠行的开合、选中的方案）。换目标就重来；开线再回来还在。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。

```mermaid
flowchart TB
  Page["MainPage"] --> Shell["AppShell：split"]
  Shell --> Rail["RailContainer 左栏：keepOrder、收件两行开卡位"]
  Shell --> Centre["中栏"]
  Shell --> Panel["MainPanel 右栏"]
  Centre --> LV["LineViewContainer 线视图：开着线时"]
  Centre --> Conv["MainConversation"]
  Conv --> Head["MainHead"]
  Head --> HeadParts["CenterHead（窄时 MoreMenu“…”）、AutonomyMenu + useAutonomyMenu、Tabs、DensityMenu、PanelToggle、InlineText"]
  Conv --> Thread["MainThread 对话"]
  Thread --> ThreadParts["ConnectionNote、SysLine、UserBubble、AgentProse、FoldRow、useStickToBottom"]
  Thread --> Run["MainRunRow：RunSteps、useRunSteps"]
  Thread --> Ideas["IdeasCard 方案卡：Markdown"]
  Conv --> Dock["MainDock：Dock 停靠区"]
  Dock --> GoalBar["GoalBarContainer 目标栏和三张确认卡"]
  Dock --> Slot["MainCardSlot 卡位"]
  Slot --> DCard["DecisionCard、NodeReviewBody、useSeenAll、SeenAllConfirm"]
  Dock --> Comp["Composer 主输入框"]
  Panel --> Aux["AuxPanelContainer"]
  Aux --> Maps["MainMap：MapToolbar、MapSearch、ScopeSwitch、Crumbs、MapThumb、HoverCard、MapLegend"]
  Aux --> ND["MapNodeDetail（DetailUnder）、MainNodePage"]
  Aux --> CDP["CardDetailPane 决定卡的“详情”页签"]
  Aux --> Tools["文件、文件页、命令、Diff"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,LV,HeadParts,ThreadParts,GoalBar,DCard,Comp,Aux,Maps,ND,Tools shared
```

### 0.3 读和写（一览）

- 读：导航读（左栏那份 `useNav`）、`main/read`（分页链）、`executions/steps` 和 `executions/running-commands`（每个 Run 块自己读）、决定队列（共用 `useDecisionQueue`）、`workspaces/registration`（有请知悉时）、`goals/delivery` + `files/uncommitted`（节点审核卡开着时）、`requests/recipient`、`architecture/read`（自治档锁）、`requests/read`、`materials/open`（展开的已答卡）、`settings/snapshot`（展开的检查通知）、`sessions/history`（轨迹，现在不画）；线视图的读；右栏的读（地图、详情、语义联系、文件、命令、Diff）。细节见 §3。
- 写：`requests/submit` + `requests/read`、`requests/select-idea`、`queries/cancel`；卡的写口（`DecisionCard` 的 hook：`decisions/answer`、`plans/apply`、`decisions/notices/seen`、`requests/ask`、`nodes/commit`、`nodes/rework`、`settings/checks/withdraw`）；目标栏的写（`goals/control`、`goals/accept-partial`、`goals/copy-draft` / `copy-confirm`、`goals/settings/set`）；线视图和右栏的写由各自共用组件管。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（split，`usePanel`、`useDensity`）、`RailContainer` / `useNav` / `useArchivedLines`、`CenterHead`（`titleNode`、`secondary`、`more`）、`AutonomyMenu` / `useAutonomyMenu` / `autonomyMoreGroup`、`Tabs`、`DensityMenu` / `densityMoreGroup`、`PanelToggle`、`ConnectionNote`、`PageLoading`、`SysLine`、`UserBubble`、`AgentProse`、`FoldRow`、`useStickToBottom`、`InlineText`、`Markdown`、`TextParts`、`RunSteps` / `useRunSteps` / `densityFlags`、`Dock`、`GoalBarContainer`、`DecisionCard`（含 `NodeReviewBody`、`useAskCard`、`useWithdrawCheck` 等写 hook、`useSeenAll`、`SeenAllConfirm`）、`useDecisionQueue`、`Composer` / `useSubmitRequest`、`LineViewContainer`、`AuxPanelContainer` / `useAuxState`、`MapToolbar`、`MapSearch` / `MapSearchResults`、`ScopeSwitch`、`Seg`、`Crumbs`、`MapThumb` / `useMapNodes`、`HoverCard`、`MapLegend` / `thumbLegendOf`、`MapNodeDetail`、`Button`、`Icon`；决定 121-178 第二批加的：`ReadColumn`、`CardDetailPane` / `useCardDetailTab`、`DetailUnder`、`conflictRows`、`workNoteOf`、`Tip`、`keysText`。

### 0.5 和旧页有意不同的地方

- 选中的目标和开着的线进地址（replace，裁定 4）。地址里的线左栏已经没有了（开着的和已归档的都没有）就回到主对话。
- 页头只剩“对话”页签：轨迹的数据模式没接通（裁定 9，lead 收）。右栏“轨道”视图也不画。
- 卡位上“还没接通”的副动作（延后任务、添加修复任务、放弃）和步骤主按钮不画（裁定 9，Q8）。
- 项目名读 bootstrap：导航读选中的工作区的名字，没有就第一个（裁定 11）。
- 断流、页面太多、重读失败只在中栏顶的 `ConnectionNote` 说一次，目标栏原因位不再重复（裁定 10，lead 主路合并时定）。
- 首读 `main/read` 失败时导航读成功的部分照画：目标栏、左栏、右栏都在（旧页写“状态未读”）。
- 开页滚到底；人在底部时新消息跟着滚（裁定 16）。旧页没有滚动处理。
- 主题、宽度、显示档、右栏开合存本机（裁定 15）。
- 活着的 Run 块只轮询它自己的步骤（裁定 7），不再整页 5 秒重读。
- 卡位按 cardKey 记开着哪张，卡不在队列里了就关（旧页按序号，重读后会顶上另一张卡；lead 收）。
- 左栏目标行不带“目标 n ·”前缀；线的词是两段（共用左栏）。左栏已完成的目标是去交付页的链接（裁定 18）；目标完成后目标栏有“查看交付”。
- 右栏地图的悬停卡、固定、新标签打开、进入这一层、节点详情、`#flow` 的变暗和语义弧都和旧页一样（地图补齐包补上）。
- 悬停卡和节点详情的“负责”现在写“—”；lead 已定不画，交切换包做（和目标页、需要你决定页一致）。
- 示例数据不搬（裁定 5）；输入框占位去掉没有功能的“输入 # 引用任务或模块”。

## 1. 这页做什么

人和平台说话的地方。左栏选目标、看工作线；中间是这个目标的主对话（你的请求、秘书的回答、运行步骤、方案卡、卡位上的决定卡和节点审核卡、目标栏和输入框）；点左栏一条工作线，中间换成那条线的线视图；右栏是辅助区（任务图、架构图、文件、命令、Diff、节点详情）。

MVP 主路的大部分都在这页：提需求（输入框）→ 出方案（方案卡）→ 确认（采用 / 卡）→ 派工执行（目标栏、工作线）→ 检查（节点审核、任务图）→ 人看结果、插手（线视图的问一问 / 直接干预）。

两个一次性入口：
- `?review=1`（需要你决定页的节点审核行带过来）：第一次读到队列时打开这个目标的节点审核卡，并把参数从地址里去掉。
- `#flow=<noteId>`：开页时右栏切到架构图、开语义联系、选中这条流程。

## 2. 区块和组件树

见 §0.2。页面是五列网格：左栏 | 分隔 | 中栏 | 分隔 | 右栏。中栏两种：没开线时是主对话，开了线是共用的线视图。

## 3. 数据（读）

代码在 `pages/Main/queries.ts`、`queue.ts`、`semantic.ts`、`MainRunRow.tsx`。按接口分查询，互不依赖的并行（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| R1 | `bootstrap` | — | `HostGate` 读一次 | 工作区、订阅游标、能不能跑命令 |
| R2–R7、R10 | 导航读（`goals/read`、`goals/list`、`goals/display`、`lines/list`、`goals/adviser-queue`、`decisions/queue` 计数、`tasks/query`） | 见 `components/Rail/queries.ts` | 左栏那份，左栏、目标栏、自治档菜单共用 | 左栏、标题、目标栏、右栏任务图 |
| R8 | `lines/read` | 线键 | 开了线时（线视图读） | 线视图 |
| R9 | `lines/archived` | `{workspace, page}` 翻到底 | 点开“已归档”时，或地址里的线在已归档里 | 已归档的线 |
| R11 | `main/read` | `{goalId, cursor}`，从缓存里接 `next`，“更早”只多读一页 | 每次；有目标时 `not_found` 停在前一页 | 对话、折叠行、回执、目标栏原因 |
| R12 | `executions/steps` | 每个 Run 块自己读 | 活的开着时 5 秒重读，结束的读一次 | Run 块 |
| R13 | `decisions/queue`（整队，翻到底） | `waiting_answer` + `notices` | 共用 `useDecisionQueue`；失败只是没有卡 | 卡位、折叠行、收件箱和目标栏点击 |
| R13a–d | 候选两读、结构卡批次文件、知识通知两读、带 Task 卡的 `tasks/query` | 同需要你决定页 | 同上，各自缓存 | 卡 |
| R13e | `goals/delivery` + 这些文件一次 `files/uncommitted` | Goal ref | 只在节点审核卡开着时；读失败是这张卡的错 | 节点审核卡 |
| R14 | `workspaces/registration` | 工作区 | 队列里有请知悉时（`revision: 'notices'`，失败记日志、按 0） | “全部标为已读”的版本 pin |
| R15 | `sessions/history` | 最新请求的 Session | 只在轨迹页签开着时（轨迹现在不画） | — |
| R16 | `requests/recipient` | `{goalRef}` | 选了目标时；失败不写脚注 | 脚注“将交给 秘书 n” |
| R17 | `architecture/read` `{selection:{kind:'current'}}` | — | 选中目标还没采用计划时；`not_found` 锁住自治档 | 自治档菜单 |
| R18 | 线视图的一组读 | 线键 | 开了线时（共用 `useLineRead`） | 线视图 |
| R19 | `executions/running-commands` | `{}` | 有活的 Run 块时 | 步骤的“正在跑 n 分钟”和停止 |
| R20 | 右栏：任务图（导航读的树 + `graph/hover` 模块名 + 选中任务的 `graph/detail`，共用 `readNodeDetail`）、架构图（`architecture/read`、当前工作时 `architecture/work-scope`、语义联系开着时 `architecture/semantic-links` 和 `semantic-flows` 翻到底）、文件、文件页、命令、Diff | — | 只读开着的那个页签；右栏收起时不读 | 右栏 |
| R21 | `requests/read` | 最新请求的 `requestRoot` | 每次；`not_found` 不画 | “请求的处理” |
| R22 | `materials/open` | 已答卡的答复正文 | 只在展开“已答卡”折叠行时；读到不再重读 | 折叠卡“你答了…” |
| R23 | `settings/snapshot` | `{}` | 只在展开检查通知折叠行时 | 检查通知、撤回 |

- 首读失败（整栏一行字加重试）和局部读不到，照旧页分开：导航读失败是整页的；队列读不到只藏卡和收件箱；收件人读不到不写脚注；Run 步骤读不到在块里写读失败句；右栏页签读不到在搜索框旁写；已答卡正文读不到写“暂时读不到”；检查通知快照读不到写“设置暂时读不到”；节点审核读不到在卡里写字加“重试”。
- 节点审核卡第一次读到待审行时，右栏切到 Diff、只看这一步的文件。

## 4. 动作（写）

失败的字从 `api/error-text.ts` 取。下文“通用写字”指 `writeTextOf`：`revision_conflict`“这条工作线的版本已变化，请重读后再试。”、`busy:stopping_affected_work`“有工作还在停下，等停下后再点一次。”、`unavailable`“暂时写不了，可以重试。”、`forbidden`“这次写入没有被允许。”、`invalid`“这次写入的输入无效。”，其余“写入失败。”。

| # | 触发 | 路由 | 参数 | 成功后 | 失败的字 · 位置 | 确认 |
|---|---|---|---|---|---|---|
| W1 | 输入框发送（没问卡、不在改方案） | `requests/submit` + `requests/read`（共用 `useSubmitRequest`） | `{commandId, goalId, text, continues:null, recipient:null, references}` | 先补你的气泡和秘书回答（等重读带回同一 root 后去掉）；清草稿；发出的引用从草稿去掉 | 通用写字 · 脚注 | 否 |
| W2 | 方案卡“在对话里修改”→ 发送 | 同 W1，`continues` = 做出方案的请求，`goalId:null` | — | 同 W1 | 同 W1；“方案已有新答复…”时发送灰 | 否 |
| W3 | 方案卡“采用方案 X” | `requests/select-idea` | `{commandId, round, index}` | 重读 | 通用写字 · 脚注 | 否；只有最新答复的轮次能采用 |
| W4 | 卡位“问秘书”→ 发送 | 有 `requestRef`：`requests/ask {round, cardRefs, regenerate:false, text}`；没有：`requests/submit`；再 `requests/read` | 不带引用，引用留在草稿，脚注写“引用没有随这次发出（这一种发送不带引用），还在草稿里。” | 关卡、输入框写“引用：卡名” | 通用写字 · 脚注 | 否 |
| W5 | 卡的“确定” | `decisions/answer` | `{source, selection, text, annotations}`，`expected` = 卡的 pins；冲突卡按目标顺序 | 卡关上，这张卡的编辑清掉 | `cardWriteTextOf`（“这张卡依据的事实刚变过，等页面刷新后再看一次。”“这张卡要选一项；只想说话，点‘问秘书’”）· 卡里，按 cardKey 记 | 否；该选没选、该写没写时灰 |
| W6 | 候选卡“采用” | `plans/apply` | `{proposalRef, expectedProposalRevision, decisionRefs:[]}`，`expected:[Goal pin]` | 卡离开 | “这份候选已经变了，请重新查看。”、`source_stale` 那句、其余 `planWriteTextOf` · 卡里 | 否 |
| W7 | 请知悉卡脚的“全部标为已读（n 条）”（n 是卡位轮到的请知悉条数；单张卡上没有“标为已读”：Host 按位置标，标不了一条） | `decisions/notices/seen`（共用 `useSeenAll`） | `{workspace, displayToken, seenThrough}`，取最后一条请知悉所在页的 token 和位置，`expected:[Workspace 版本]` | 写一次，卡位轮到的请知悉都离开，卡关上 | 卡照样关，`cardWriteTextOf` 落在脚注 | n 条里有没恢复的文件时**要**：卡的位置换成和需要你决定页同一张确认卡、同一句话（“还有 n 个文件没恢复，标为已读后这里就看不到恢复入口了。”）；取消不发，焦点回到按钮；卡位换了卡就收起这次询问 |
| W8 | 卡“让秘书补检查” | 不写 | — | 预填进空输入框，聚焦 | — | — |
| W9 | 节点审核卡“通过并提交”/“认可” | `nodes/commit` | `{goalRef, taskRef, decision, message(认可为 null), reviewed:[{path, blob}]}`；同一请求号保持到有回答；`expected:[Goal, TaskReduction]` | 卡移到下一步或关上；对话末尾出回执 | `nodeWriteTextOf`：断网“没收到结果：连接断了，不知道这次成没成。再点一次不会重复提交。”（按钮变“再点一次”，原样重放）；`source_stale`“刚变了：……再看一遍。”；git 拒绝“提交没成功：”加 Host 原句；别处已审写成对话里一行 · 卡里 | 否；有改动没写说明时灰 |
| W10 | 节点审核卡“退回去改”→“退回重做” | `nodes/rework` | `{goalRef, taskRef, reason}` | 点下就在对话末尾加回执“已退回「…」重做：原因。这次的改动留在工作区。”（只在页内，Q12），失败撤回这一行 | 同 W9 · 卡里 | 否；没写原因时灰 |
| W12 | 目标栏 暂停 / 继续 / 取消 | 共用 `GoalBarContainer`：`goals/control` | `{goalRef, control, reason:null}`，`expected:[Goal, GoalPhase]`（显示的那次读） | 回执接在对话末尾 | `goalControlTextOf` · 目标栏 | 取消要确认；一次只发一个 |
| W13 | 目标栏“重试恢复” | `goals/control` resume，原样重发 | — | 重读 | 同上 | 否 |
| W14 | 目标栏“接受现有结果、结束目标” | `goals/accept-partial` | `{goalRef, rationale}` | 卡关，目标显示部分完成 | `acceptPartialTextOf` · 卡里 | 是；暂停时、有执行在跑时灰 |
| W15–16 | 目标栏“重新入队”（已取消目标） | `goals/copy-draft`（+ 候选干预的 `messages/body`），确认 `goals/copy-confirm` | — | 回执行 | 冲突“原目标刚变过，已重新读取，请再确认一次。”并保留还在的勾 · 卡里 | 是 |
| W17 | 自治档菜单选一项 | `goals/settings/set`（`GoalBar/actions.ts` 的 `useGoalAutonomy`） | `{goalRef, autonomy, waitForGoalRef}`，有前一个目标时也钉它 | 菜单关 | `autonomyTextOf` · 菜单里 | 否；已取消或第一个方案采用前锁住 |
| W18–21 | 线视图的控制、问一问、直接干预 | 共用 `useLineActions` | — | — | 线的脚注 | 取消要确认 |
| W22 | Run 步骤“停止”（咨询轮） | `queries/cancel {queryRunRef}` | — | 重读 | 通用写字 · 那一步下面 | 否；工作执行的停止改开线的取消确认 |
| W23 | Run 块“再看 50 步” | 读下一页 | — | — | 只记日志 | — |
| W24 | 检查通知折叠行“撤回” | `settings/checks/withdraw`（`useWithdrawCheck`） | `{scope, checkId}` | 重读 | “撤回已保存，Host 还没确认，可以重试”等 · 折叠行里 | 否 |
| W25–27 | 文件页保存、命令运行 / 取消 | 共用右栏 | — | — | — | 冲突条 |

不写、只改读的操作：换目标、开线、展开已归档、更早的对话、已答卡展开、检查通知展开、右栏页签 / 路径 / 详情 / 当前工作 / 语义 / 节点审核、Run 块开合。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`、`lineProject`、`lineSession`；`review=1`、`#flow=` 是只读一次的入口参数。
- 页面级（换目标、开线都留着）：草稿和引用；节点审核的回执（按目标）；地图要选中什么；开着的节点审核卡是哪个目标。
- 这个目标的（`useGoalLocal`，换目标重来，开线再回来还在）：更早读了几页、正在改哪组方案、脚注的失败字、发送中、等重读的气泡、目标控制的回执、卡位开着哪张卡和详情开合、在问哪张卡、目标栏确认卡开没开、Run 块和折叠行的开合、选中的方案。
- 卡位：每张卡的选项、说明、批注按 cardKey 记，在途和失败也按卡记。
- 左栏：线的顺序第一次读到时定下，之后有变化只提示“顺序已变 · 重新排序”。
- 右栏：`useAuxState`（页签、文件页、节点页、放大、文件树展开、文件草稿、命令、Diff 和“只看这一步”）和地图状态（`useMapNodes`：悬停、关系悬停、固定、两图进入的层级、架构图选中；视图、范围、查找、语义联系）。
- 本机（裁定 15）：主题、两栏宽度、显示档、右栏开合；开着卡时停靠区的高度（决定 121-178）；正文宽度、右栏地图和详情的比例和收没收、收起的提示（决定 121-178 第二批）。

## 6. 交互细节

- **Esc**：取消确认、接受现有结果、复制、线的取消确认：Esc = 关上，焦点回打开它的按钮（共用 `ConfirmCard`）。自治档菜单 Esc 关、焦点回按钮（共用 `Menu`）。地图查找框按裁定 12：第一次清词并收起结果，第二次离开输入框。右栏的图例浮层只认它所在窗格里的 Esc 和焦点不在任何元素上时的 Esc（组字时不算），输入框里按 Esc 焦点不离开输入框（决定 121-178 小修 F1）。
- **回车**：地图查找框回车选第一个结果；语义流程行 Enter/空格选中。输入框 Ctrl+Enter（Mac 上 ⌘+Enter）发送，单按 Enter 换行，中文输入法组字时不算；发送按钮的提示条写这个键（决定 121-178 第 5 包，重开裁定 16）。全站快捷键登记在 `components/Help/keys.ts`，按 ? 打开快捷键表（输入框里打的 ? 不算）。
- **焦点**：确认卡打开时“不取消”拿焦点，关上回到打开它的按钮，没有焦点陷阱。“让秘书补检查”“在对话里修改”后焦点进输入框。
- **悬停**：左栏线行出悬停卡；地图节点出悬停卡；线视图的状态、控制、发送方式出说明卡；详情里的关系项悬停画依赖线。悬停卡由 Floating UI 放：左栏的卡留在左栏里，下方放不下翻到上方；地图的卡开在节点下方，留在窗格里；都不盖住被悬停的东西（决定 121-178 规则 5）。
- **窄中栏**：中栏窄于 33.75rem、28.75rem 时页头依次不画“秘书（主对话）”这类浅字；窄于 32rem 时自治档和显示档收进“…”，选一行做原控件的事（改自治档写成功才关菜单，失败留着菜单和失败的字）。
- **停靠区**：卡位开着卡时停靠区最多占中栏 55%，上面至少留页头和对话三行；卡头和按钮留在屏上，只有卡的正文滚。停靠区和对话之间的横分隔可拖高（↑ ↓、Home、双击恢复），拖过的高度记在本机。
- **拖动分隔**：共用外框：指针拖动；←/→ 每次 16px，Shift 64px；Home 回默认；End 到最大；双击回默认。左栏 180–360px；右栏 360 到“总宽 − 左栏 − 360”。默认 232/480，≤1240px 时 208/420。宽度存本机。中栏没拖过时 = 正文宽 + 两侧留白 88，宽屏多的给窗格（决定 121-178 第 5 包，见 [layout.md](../layout.md)）。
- **正文宽度**：对话列（`ReadColumn`）有自己的宽度，默认 40rem，悬停露出拖动边；中栏没拖过时只有右边一条，拖它中栏跟着变；← → 每次 1rem，双击恢复；范围 28rem 到“中栏宽减两侧留白”；列宽 = min（正文宽度，中栏宽），中栏窄时两侧留白连续缩到 0，这时上限是中栏宽，边的值是画出来的宽，正文边和中栏分隔的抓取区隔开 1.25rem（决定 121-178 第 5 包，小修 R-2，收尾 K-R1）。输入框和正文的字一样宽。
- **右栏地图和详情**：地图下的节点详情上面一条横线，可拖高（↑ ↓、Home、双击），头上“收起详情”收成一行；比例和收没收存本机（决定 121-178 第 3 包，W1）。大窗格开着同一张图时，卡头定位和别处的跳转在大窗格的图里选中，窗格区的页签不动。
- **地图缩略图**：可拖动、滚轮平移；“回到起点”。
- **滚动**：开页滚到底；人在底部时新消息跟着滚，往上翻了就不动；换目标当新开一页（`useStickToBottom`）。
- **定时器**：开着的活 Run 块 5 秒重读它的步骤；断流 2 秒重连；页面太多每 15 秒全读（api 层）。
- **显示档**：简洁不画“思考”步；详细 / 完全展开时 Run 块默认展开；完全展开时步骤带详情；换档清掉 Run 块开合。
- **卡位**：一次只显示一张卡；卡、取消确认、复制、接受现有结果开着时输入框藏起来。重读把别的卡挪进同一位置时，选项和字跟着 cardKey 走（Z1）。
- **“交给 秘书 n”**：点了在中栏打开那条秘书线。
- **引用**：文件页选行（点行号，Shift 选一段）→“引用到草稿”；主对话的草稿和每条线的草稿分开（线的输入框不带主草稿的引用，SPEC-18）；放大右栏时写“草稿里 n 条引用”。详情里“在对话里问”把节点作为引用放进输入框（开着线时先回主对话）。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 加载中 | 对话栏 `PageLoading`，不画成空 |
| 没有工作区 | 左栏只有项目名和底栏；目标栏、任务图不画（和旧页不同，待定） |
| 没有目标 | 标题“还没有目标”；不画目标栏（不写“状态未读 0/0 已满足”，决定 121-178 W8）；右栏任务图页签写两行“说出你要做的事，秘书会起草目标和 2–3 个方案，在对话里改好再采用。”“采用后自动执行，方案里的任务画在这里。”，不画图例和“在大窗格里打开”（D8） |
| 空对话 | 正文列里“怎么开始”：两行说明、三句示例，点一句只填进输入框、不发送（决定 121-178 第 5 包） |
| 目标没有计划 | 任务图提示“这个目标还没有采用的计划” |
| 没有采纳的架构 | 架构图页签写两行：“秘书起草第一个方案时会一起给出初始架构，你在卡上确认采用后，架构图画在这里。”和架构图、注记存在哪、设置里可以改（D8）；读失败照旧只写失败的字 |
| 首读失败 | 导航读失败：整栏一行字加“重试”，不读 `main/read`（T-A12）；`main/read` 失败：对话栏一行字加“重试”，目标栏、左栏照画（T-A13） |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote`，数据留着 |
| 没连上 Host | 共用的“没连上 Host”（裁定 5） |
| 局部读不到 | 见 §3 末尾 |

## 8. 跨页链接

| 从哪 | 去哪 | 带什么 |
|---|---|---|
| 左栏“调整顺序” | 目标页 | `?goal=` |
| 左栏“设置” | 设置页 | 本页全部查询 + `from=main` |
| 左栏已完成的目标、目标栏“查看交付” | 交付页 | `?goal=`（裁定 18） |
| 收件箱“需要你决定”（卡位里没有卡、但队列说有） | 需要你决定页 | `?goal=&all=1`（这个目标所在工作区的全部，不筛选） |
| 卡头“全部” | 需要你决定页 | `?goal=&all=1` |
| 检查通知折叠行“调高上限” | 设置页 | 查询 + `#g-lim` |
| Run 块“看原始记录” | 成员页 | `goal`、`lineProject`、`lineSession` |
| 线头“整页查看” | 成员页（秘书线）或执行链页（执行者线） | 同上 |
| 右栏任务图“整页查看” | 任务图页 | `?goal=` |
| 右栏架构图“完整架构图” | 架构图页 | `?goal=` |
| 语义联系行、流程行箭头 | 架构图页 | `?goal=&sem=<noteId>` |

进来：别的页的“返回工作台 / 回到主对话”都回这页并带 `?goal=`；需要你决定页的节点审核行带 `review=1`；架构图页的“在工作台右栏看这条流程”带 `#flow=`。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/main.test.tsx`、`main-dock.test.tsx`、`main-map.test.tsx`（场景 `Main.scene.mjs`），编号沿用旧测试；真 Host 冒烟 `tests/e2e/main.e2e.test.ts`。

- **对话（`main.test.tsx`）**：各轮按顺序，Run 块在你的气泡和回答之间，“交给 秘书 1”打开那条线（T-A01、T-A14、M1）；不认识的目标停在导航读，写字和“重试”，不读 `main/read`（T-A12）；`main/read` 不可用写码对应的字、没有示例线程，“重试”再读（T-A13）；“还有更早的对话”经第一页的 `next` 读下一页（T-A16）；方案卡不编版本和状态，“采用方案 B”选那一轮的第 1 个（T-A20、PA-36）；自动返工折叠行不读快照，检查通知读一次、“撤回”写一次（M4/A4/M8）；已答卡折叠行读一次正文、显示你的话（M2）。
- **页头、目标、线（`main.test.tsx`）**：第一个方案采用前自治档菜单锁住、写原因、不写（GAPA2 T3）；选“每一步都等你确认”写一次 `goals/settings/set`、带目标钉、关菜单（GAPA2 T1，从共用目标栏的测试挪来，决定 121-178 W1）；没有 `?goal` 时显示第一个没完成的目标，左栏选目标换地址和页头（N06、N03、N04）；地址里的线在中栏打开，读一次 `lines/read`，“回到主对话”恢复目标（T-B01、N21、N22，裁定 4）；已归档的线经一次 `lines/archived` 打开，两边都没有的线回到对话（N24、T-B06）；显示档存本机，“详细”展开 Run 块，换档收起（裁定 15）；断流时页面留着，中栏顶写正在重连（N10，裁定 10）。
- **底部（`main-dock.test.tsx`）**：目标栏“需要你决定 5”从已读的队列开这个目标的第一张卡，输入框让开，“下一条”翻卡、不写（T-A06、T-A07）；没有 round 的卡“问秘书”只提交你的字、卡的目标、不带引用（T-A10、B9-4）；“请知悉”从左栏开卡不写，“全部标为已读（1 条）”带页 token 和工作区版本写一次（T-A15）；有可恢复的文件时先出确认卡和那句话，取消不写、焦点回按钮，确认后写一次（W3）；发送在页面目标上提交，你的字马上出现，脚注写交给哪位秘书（T-A02、B8-1）；收件人读失败不写那句（B8-3）；“在对话里修改”发不带目标、接着原请求的请求（B9-1）。
- **节点审核（`main-dock.test.tsx`）**：`?review=1` 打开节点卡一次并从地址去掉，右栏显示这一步的 Diff，“通过并提交”带行文件和两个 pin（U1、U2，截图审裁定乙 7）；“退回去改”发原因、不提交，对话里写准确的退回回执（U4，乙 5）；工作区干净时主按钮“认可”，发 acknowledge、message 为 null（U3）；`goals/delivery` 读失败写“读不到这一步的改动”，两个审核按钮灰（U11）。
- **文字和页头（决定 121-178，`text-render.test.tsx`、`text-spread.test.tsx`、`head-more.test.tsx`）**：计划回答画成摘要和候选任务、不露 JSON，正文按 Markdown 画，路由轮是一条系统行，被并进的追问是你的气泡加一条系统行、不画运行块、不露关闭码（R1、R2、R7、W4）；请知悉折叠行把 id、路径、时间写成页面的话，悬停看全值（R4）；检查通知的折叠写检查 id、命令用等宽（R6）；页头、左栏、右栏树根写短标题，标题里的行内代码画成代码（R3、C5）；“…”里自治档和显示档的行做原控件的事。几何（长标题时页头控件点得到、窄中栏不画浅字、停靠区限高）在 `tests/e2e/frame.e2e.test.ts`、`dock.e2e.test.ts`、`breakpoints.e2e.test.ts`。
- **决定 121-178 第二批**：目标栏和左栏目标行在有并掉的 change_pending 时同数，对话里不单列它，打开候选行时卡位有候选、点“稍后处理”卡关上（`main-dock` 的 B2/B4、B3/X1）；卡位开卡时窗格切到“详情”，关掉页签后卡上的“详情”把它叫回来（`main-dock` 的 3a-6、W5/B14）；空对话的说明和示例、示例接在自己打的字后面、没有目标时不画目标栏（`guide.test.tsx`）；Ctrl/⌘+Enter 发送（`Composer.test.tsx`）；大窗格开着同一张图时卡头定位在大窗格里选中、窗格区不动（`big-pane.test.tsx`）；右栏冲突文件的计数和图外行、“正在处理”的数、目标节点页的“目标原文”、没有图时的两行、流程打开时切到“全部”（`main-map` 的 A4、A5、A7、D8、D10）；地图下详情的分界、收起后刷新还在（`tests/e2e/map-frame.e2e.test.ts`）；正文宽度（`reading.e2e.test.ts`）。
- **右栏（`main-dock.test.tsx`、`main-map.test.tsx`）**：任务图画导航读到的计划，没有计划写明（T-B08、SPEC-12a）；`#flow` 打开架构图和语义层、在树上标步（B9-M1、B9-M3）；悬停任务不读，卡写阶段和模块、“负责”写“—”（T-B10、SPEC-3）；点任务读 `graph/detail` 三段并显示，“关闭详情”关上（T-B11）；点目标行不读详情，详情列阶段（READS-11）；固定、进入这一层、新标签打开；详情里相关任务悬停画依赖线、点了打开（SPEC-14）；“在对话里问”把节点放进输入框作引用（决定 33）；`#flow` 把不在流程上的行变暗，写哪几步没画线。

没在本页测试里钉的：T-A08（冲突卡按目标顺序答，共用写口的 `card-writes` 测试管）；T-A09（有 requestRef 的卡问那一轮，场景里没有这种卡）；T-A21；目标栏和三张卡的行为（E3U-4b ①–⑧、GAPA2 T9/T10，共用目标栏的 `S1-goal-bar` 测试管；GAPA2 T2 现在没有测试钉）；候选卡采用（GAPA1 T3，共用写口）；卡定位（B9-2、B9-3，接上了没单测）；右栏文件和命令（共用右栏的测试管）。切换包删旧测试时会列出哪些行为没人接住，交 lead 定。

## 10. 样式

- 本页的 CSS 只有 `pages/Main/main.css`（决定 121-178 第 5 包）：空对话的说明和示例（`.thread-empty`），前缀 `:where([data-page="main"])`。旧板 `<style>` 里的规则都收进了共用处（`body` 和 `.tp-*`、`.dc-field/.dc-input/.dc-check*` 在 `styles/shared.css`；自治档菜单的 `.menu.at-left`、`.menu-item.two` 在 `components/AutonomyMenu/autonomy-menu.css`；“接受现有结果”在 `components/GoalBar/goal-bar.css`；气泡里引用的 `.bq*` 在 `components/Conversation/conversation.css`）。
- 不搬：只给示例轨道用的轨道图例、轨道和日历的规则。
- 用到的 kit.css：令牌、外框 `.app`、分隔、左栏、页头和菜单、对话、方案卡、底部（目标栏、输入框、决定卡）、右栏、页签条、文件树、文件页、引用条、命令、Diff、方格状态、线视图。
- 布局：五列网格 `var(--rail-w,232px) 0 1fr 0 min(var(--panel-w,480px), 100% − rail − 360px)`；`.no-panel` 收右栏，`.panel-max` 收中栏；≤1240px 默认 208/420；≤960px 单列。对话列是共用的正文列（默认 40rem，可拖，存本机），底部列和正文的字一样宽（决定 121-178 第 5 包）。

## 11. 示例数据和死代码（不搬）

- 示例模式的模板：三个示例目标的对话、轨迹示例行、方案第 2 版的示例块、示例自治档、右栏轨道和活动日历。
- 示例逻辑（约 3,100 行）：示例数据和生成（含 77KB 的目录串）、时间线和轨道、示例工作区、命令页示例分支、“先画示例再覆盖”的底稿、线视图的本地模拟。
- 死代码和硬写：写死的项目名、没有规则的 `.dc-files`、没有功能的“输入 # 引用任务或模块”、线视图写死的任务链接、6–7 块板各抄一份的确认卡焦点和线视图（收成共用件）。

## 12. 边角功能

主路要留：对话和发送、方案卡、卡位（答卡、问秘书、全部标为已读、采用候选）、节点审核卡和右栏 Diff、目标栏（暂停/继续/取消）、左栏目标和工作线、线视图、右栏任务图和详情。离主路远的：语义联系面板和 `#flow`、地图的固定 / 新标签打开 / 进入这一层 / 大纲 / 图例、文件页编辑保存、命令页、显示档、主题、复制成新目标、接受现有结果、重试恢复、已归档线和顺序已变提示、检查通知的撤回和调高上限、气泡里引用的展开、自治档菜单。

已定（裁定 9、23）：能用的都搬，这次不藏；没接通的（轨迹页签、轨道视图、卡的副动作）不画。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 1,891 行（示例约 450）、板内样式 125 行、逻辑 7,070 行（示例约 3,100） |
| 新页生产代码 | 约 1,860 行：`MainMap` 390、`MainPage` 301、`MainCardSlot` 259、`queries.ts` 205、`MainThread` 153、`MainDock` 148、`semantic.ts` 111、`MainRunRow` 67、`local.ts` 59、`IdeasCard` 51、`queue.ts` 43、`actions.ts` 38、`MainHead` 33 |
| 新页测试 | `main.test.tsx` 168、`main-dock.test.tsx` 175、`main-map.test.tsx` 120、`main.e2e.test.ts` 49 |

## 15. 已定和待定

- **Q1 地址栏**：已定，`goal` 和开着的线（`lineProject`、`lineSession`）进地址，用 replace（裁定 4）。
  - **待定**：右栏当前页签要不要进地址。现在不进。
- **Q2 没有令牌**：已定，显示共用的“没连上 Host”，不搬示例（裁定 5）。
- **Q3 项目名**：已定，读 bootstrap，写导航读选中的那个工作区的名字，没有就第一个（裁定 11）。
  - **待定**：没有工作区时左栏、目标栏、任务图和旧页的差别（lead 定“以后再说”）。
- **Q4 对话滚动**：已定，开页滚到底；在底部时跟着新消息滚，往上翻了不动（裁定 16）。
- **Q5 回车发送**：已定：Ctrl/⌘+Enter 发送，单按 Enter 换行，组字时不算（决定 121-178 重开裁定 16，第 5 包已做）。
- **Q6 一个查询还是多个**：已定，按接口分查询（裁定 7）。
- **Q7 本地气泡**：已定，照旧用页内的等重读列表（`useGoalLocal`），重读带回同一 root 再去掉；没用乐观更新。
- **Q8 卡的副动作**：已定，不画（裁定 9）。
- **Q9 重读范围**：已定，按项目过滤、按 kinds 失效，取代 E3-3 裁定 1（裁定 6）。
- **Q10 持久化**：已定，宽度、主题、显示档、右栏开合存本机（裁定 15）。
- **Q11 对话栏和计划页共用**：**待定**。现在两页各自组装，共用的是对话小件（`Conversation/`）、Run 步骤和 `adaptMain`。
- **Q12 退回回执只在页内**：已定，照旧（裁定 17）。
- **Q13 轨道和轨迹**：已定，都不画（裁定 9）。
  - **待定**：以后主对话右栏要不要复用任务图整页的真轨道。
- **Q14 5 秒重读**：已定，只重读那个 Run 的步骤（裁定 7）。
- **Q15 一次性的副作用**：已定，用 effect 实现，行为照旧：`?review=1` 只开一次并从地址去掉、卡走了撤掉 Diff 过滤、`#flow` 只在开页时切一次。已写成测试（U1/U2、B9-M3）。

另外 lead 在主路合并时定的：页头只剩“对话”页签；断流字只在中栏顶；卡位按 cardKey 记；决定队列读收成共用的一份；节点详情和它的读另开地图补齐包做成一份。第二批合并时：问秘书的发送挪进 `components/Composer/submit.ts`；悬停卡和详情的“负责 —”也不画，交切换包。

## 来源

- 规格原稿：主对话规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Main.dc.html`、读写在 `src/ui/boot.ts` 的 `readMain` 一族和本页用到的写口（已删，见 be2163fc）。
- 施工：主对话页包两段（骨架、对话、方案卡、线视图；底部、卡位、节点审核、输入框、右栏、一次性入口）；主路合并时统一；地图补齐包补上右栏地图的边角和节点详情；第二批合并时并入。
