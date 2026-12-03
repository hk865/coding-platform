# 执行链页（chain）

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q10：每个 Run 的 `executions/history` 只读 200 条、不往后翻，长 Run 的轨迹会不全，页面不提示。现在照旧。

## 0. 做成的样子

地址 `/workbench/chain?goal=<目标>&lineProject=<项目>&lineSession=<会话>`。代码在 `src/web/pages/Chain/`，路由表 `pages/rebuilt.ts` 里 `chain` 一行懒加载 `ChainPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `ChainPage.tsx` | 路由页。读地址；页内状态（对话/轨迹、筛选、选中的记录、过程组/检查轮/单步的展开、取消确认卡）；外框里放左栏、中栏（页头、执行链或轨迹、任务条）、右栏（只在轨迹选了一行时开）。四种页面状态。 |
| `queries.ts` | `useChainRead`（和 `goalRefOf`、`defaultLineOf`）：旧读取器按接口拆开、并行。转换用 view-model 的 `adaptChain`。 |
| `actions.ts` | `useChainActions`：用线视图的写 hook `useLineActions`，重新入队的理由是“人工重新入队”。失败的字只属于写它的那个任务条。 |
| `ChainThread.tsx` | 对话页签：每次尝试的头一行、接续说明、计划和主机两行、过程组（共用 `useRunSteps` 读步骤）、每轮正式检查。决定 121-178：尝试头的时间是本地 `localShortAt`，结果 crashed 写“中断”；思考和消息步骤的细节按 Markdown 画；检查行一行只缩命令（等宽、一行、省略号，悬停全文），结果词不缩，点开后详情里是完整命令（`Code`，能展开、复制）和原因一行；见证和审阅结论不是命令，照常写字；系统自动重新检查不印原因码。接续说明里失败的检查、接着做之前你插的话、接着做之前收到的消息都一条一行：失败的检查写阶段中文和报告 12 位短号；收到的消息写“消息 <12 位>：正文第一行”（去掉投递头），悬停是投递原文；列不下的写最后一条“另有 n 条”。决定 121-178 第 5 包：过程组步骤里的命令、路径用等宽字（类由共用的 `stepObjClassOf` 给，和主对话、线视图同一处）。 |
| `ChainTrace.tsx` | 轨迹页签：按尝试分节的原始记录表和筛选；右栏的整条记录。每行的时间是本地时分秒（view-model 算好的 `time`），日期在尝试头上；右栏的“记录时间”是本地时间带秒。决定 121-178 第 5 包：摘要结尾的命令或路径（view-model 给的 `mono`）用等宽字，动词照正文字（裁定 P5a ⑤：路径也等宽）；表上方的说明是一行带“知道了”的提示（`Hint`，`chain-trace`：“原始记录，按时间排列。点一行看完整记录。”）；右栏关闭按钮是共用 `Button`。 |
| `ChainDock.tsx` | 任务条：共用 `GoalBar` 的任务变体和就地的“取消这次执行”确认卡。没有任务就没有任务条。 |
| `chain.css` | 旧板 `<style>` 里本页独有的规则，前缀 `.cx:where([data-page="chain"])`。左栏工作线的两行行和成员页同值，在 `styles/shared.css`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。

```mermaid
flowchart TB
  Page["ChainPage"] --> Shell["AppShell：plain，className cx"]
  Shell --> Rail["RailContainer 左栏"]
  Shell --> Centre["ChainCentre 中栏"]
  Shell --> Panel["RawRecord 右栏：只在轨迹选了一行时"]
  Rail --> RailParts["收件两行、目标、工作线、线卡 HoverCard、已归档、设置"]
  Centre --> Conn["ConnectionNote"]
  Centre --> Head["CenterHead gives=subs 页头：任务名、线名、目标"]
  Head --> Back["回到 X：只在看别的线时"]
  Head --> Full["FullPageLink 整页查看：只在执行者线"]
  Head --> Tabs["ConvTabs 对话、轨迹"]
  Head --> Dens["DensityMenu：只在对话页签"]
  Centre --> States["PageLoading / PageReadError / 三句空状态"]
  Centre --> Thread["ChainThread 对话"]
  Thread --> Attempt["Attempt：AttemptSep、SysLine、接续说明、计划、主机"]
  Thread --> Proc["ProcessGroup：useRunSteps、StepRow"]
  Thread --> Check["CheckRound 每轮检查：检查行点开是 Code"]
  Centre --> Trace["ChainTrace 轨迹：Seg 筛选、记录表"]
  Centre --> Dock["ChainDock 任务条"]
  Dock --> Bar["GoalBar variant task"]
  Dock --> Confirm["ConfirmCard 取消这次执行"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Rail,RailParts,Conn,Head,Full,Tabs,Dens,States,Bar,Confirm shared
```

### 0.3 读和写（一览）

- 读：导航读（左栏那份 `useNav('chain', goal)`）、`lines/read`、`lines/page`（执行记录翻到末页，留最新 10 条）、`decisions/queue`（本目标的数）、每个 Run 的 `executions/read`、`executions/history`、`executions/brief`、`verification/round`、`network/read`、步骤第一页；跨目标的线读那个目标的 `tasks/query`；轨迹选中 artifact 记录时 `materials/open`。`controls/read` 不读（裁定 7）。细节见 §3。
- 写：`controls/submit`（暂停、继续、取消）、`tasks/requeue`（重新入队、暂停中断的任务的继续）、`unknown-call-reviews/hold`、`release-hold`。都走共用的 `useLineActions`。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（plain、`cx`，`usePanel`、`useDensity`）、`RailContainer`、`CenterHead`（`gives="subs"`）、`ConvTabs`、`DensityMenu`（带四句说明）、`FullPageLink`、`Icon`、`Seg`（轨迹筛选）、`SysLine`、`AttemptSep`、`Code`、`Markdown`、`GoalBar`（任务变体）、`ConfirmCard` / `useConfirmFocus`、`ConnectionNote`、`PageLoading`、`PageReadError`；hook：`useNav`、`useRunSteps` / `runStepsInput`、`useLineActions`。

### 0.5 和旧页有意不同的地方

- 旧页在执行链**下面**多画的一块线视图（线头、状态和任务、每次尝试一行）不搬（裁定 13）。它的“整页查看”（去成员页，只在执行者线）和“回到 X”挪进页头；“回到 X”只在看别的线时出现。页头窄时浅字先缩（后面那段“目标 n · 名字”先让），浅字缩没了任务名最后缩，按钮不被挤出；两段浅字悬停看全文（决定 121-178，页头的 `gives="subs"`）。
- 换线写进地址（`lineProject`、`lineSession`，replace，裁定 4）；旧页换线不改地址，刷新回入口线。本页一开始看的线是“自己的线”，按目标记。
- 长命令有“停止”（只给 Work 命令），点了开任务条的取消确认卡（Q3；共用 `RunSteps` 那份最新，裁定 12）。旧 Chain 没有。
- 轨迹的“检查”筛选不画（裁定 9，它一直没接通）。
- 项目名读 bootstrap（裁定 11）；设置链接带 `from=chain`（裁定 3）。
- 中栏顶有断流横条（裁定 10）；旧页没画。
- 首读失败时左栏只剩项目名和设置（共用 `RailContainer` 的做法），lead 合并时收。
- 左栏秘书线（含主对话那行）链到主对话，悬停卡提示改成“点一下回到主对话”；旧页所有线都写“点一下把中间换成这条工作线的执行链”，对秘书线不对。lead 合并时收。
- 归档横幅画在执行链里（旧页画在下面那块里）。
- 执行链按 Run 并行读（裁定 7），读到的内容不变。

## 1. 这页做什么

- 一条工作线（通常是执行者线）的执行链整页：最近 10 次尝试，每次尝试的接续说明、领取时的计划、连过的主机、过程（Run 步骤）、每轮正式检查。另一个页签“轨迹”列原始记录，点一行在右栏看原文。
- 底部任务条：任务状态、原因、自动返工次数，和这条线的控制（暂停 / 继续 / 取消 / 重新入队 / 我来处理 / 继续核对）。
- 左栏和成员页同一套（收件两行、目标、工作线、已归档）；点别的线，中间换成那条线的执行链。
- 两个 `line*` 参数要成对才算；没有时用这个目标的第一条执行者线，再没有用第一条不是秘书的线（`defaultLineOf`）。没带 `goal` 时补上读到的那个（replace）。

## 2. 区块和组件树

见 §0.2。本页自己的组件是页头的布置、`ChainThread`（尝试、过程组、检查轮）、`ChainTrace`、`RawRecord` 和 `ChainDock` 的组装；左栏、任务条、确认卡、步骤读取都是共用的。

## 3. 数据（读）

代码在 `pages/Chain/queries.ts`，按接口分查询、并行（裁定 7）。失效由变化流按 [foundation.md](../foundation.md) §3.6 的表管。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1–7 | 导航读：`bootstrap`、`goals/read`、`goals/list`、`goals/display`、`lines/list`、`goals/adviser-queue`、`decisions/queue`（收件） | 见 `components/Rail/queries.ts` | 左栏那份，各页共用一份缓存；翻页最多 1000 页 | 左栏、范围 |
| 7b | `decisions/queue` | `{…, page:{limit:1}, goalRef}` | 每次 | 选中目标行的“需要你决定”数 |
| 8 | `lines/read` | `{workspace, key}` | 有线时；`not_found` 当没有线，左栏照画 | 线名、控制、归档横幅 |
| 9 | `tasks/query` | `{goalRef}` | 选中目标一次（导航读）；线的任务属于别的目标时再读那个目标一次 | 任务条、计划版本、重新入队的 pin |
| 10 | `lines/page` | `{workspace, key, section:'executions', page:{limit:100,cursor}}`，翻到末页（最多 1000 页） | 每次 | 取最新 10 条 |
| 11 | `executions/read` | runRef | 每条 Run 一次，并行 | 尝试 |
| 12 | `executions/history` | `{runRef, afterCursor:null, limit:200}` | 每条一次，不往后翻；已结束的读到不再重读（`final`） | 轨迹、步骤的“原始记录”链接 |
| 13 | `executions/brief` | `{runRef}` | 有 `requeueRef` 的 Run | 接续说明 |
| 14 | `verification/round` | 先 `{subjectRunRef}`，再按链上每轮 `{roundRef}` | 每条 Run；`not_found` = 没有检查；一轮读失败只让那轮没有检查行 | 检查轮 |
| 15 | `executions/steps` | `{ref, after, limit:50}` | 第一页和 `useRunSteps` 同一个键；开着的活 Run 5 秒续读；“再看 50 步”接着读 | 过程组 |
| 16 | `executions/running-commands` | `{}` | 有在跑的 Run 时（`useRunSteps` 读），失败只去掉长命令那行 | 步骤的“正在跑，已 n 分钟” |
| 17 | `network/read` | `{subject: runRef}` | 每个 Run；已结束的读到不再重读 | “连过的主机” |
| 19 | `materials/open` | `{ref, usage:'historical_explanation'}` | 只在轨迹里选了一条 artifact 记录时；读到不再重读 | 右栏正文 |
| 20 | `lines/archived` | `{workspace, page:{limit:100}}` 只读第一页 | 展开“已归档”时（左栏共用） | 已归档的线 |

- 主机、数、正文这些读失败只记控制台，不拖垮整页。
- 没有计划（`tasks/query` `not_found`）不是错误：左栏照画，没有任务条。
- 不读：`controls/read`（旧页读了不用，裁定 7）、`sessions/history`、`messages/*`、`queries/*`、`decisions/card`、`architecture/*`、`graph/detail`（E3C-22 钉着 0 次）。

## 4. 动作（写）

代码在 `pages/Chain/actions.ts`，用共用的 `useLineActions`（`components/LineView/actions.ts`）。同一时刻只发一次；写的时候六个按钮都灰；失败的字只属于写它的那个任务条（任务 id + 目标），下一次点、开取消卡、换了任务条都清掉。失败的字从 `api/error-text.ts` 取。

| 触发 | 路由 | 参数 | 失败的字 |
|---|---|---|---|
| 任务条“暂停” | `controls/submit` | `input:{runRef, kind:'pause', reason:null}`，`expected` 是控制自己的 pins | `controlWriteTextOf`，否则 `writeTextOf` |
| “继续” | `controls/submit` kind `resume`；暂停中断的任务没有 resume 时改走 `tasks/requeue`（`input:{taskRef, afterRunRef, reason:'在工作线页面点继续'}`） | 同上 | 同上；续做被拒用 `reworkWriteTextOf` |
| “取消” | 不发，开确认卡（焦点到“不取消”） | — | — |
| 确认卡“取消这次执行” | `controls/submit` kind `cancel` | 同暂停 | 同暂停 |
| 步骤里长命令的“停止” | 只开同一张取消确认卡 | — | — |
| “重新入队” | `tasks/requeue` | `input:{taskRef, afterRunRef, reason:'人工重新入队'}`，`expected:[Goal pin, Run pin]`，取最后一次成功读到的最新 Run 和它的目标 | `writeTextOf`；外层提交了但内层被拒用 `reworkWriteTextOf` |
| “我来处理” | `unknown-call-reviews/hold` | `input:{reviewRef, text:null}`，`expected:[review pin]` | `reviewWriteTextOf` |
| “继续”（核对） | `unknown-call-reviews/release-hold` | `input:{reviewRef}` | 同上 |

只改读的操作：点左栏线（写进地址）、展开“已归档”、轨迹选一条 artifact 行（读正文）、“再看 50 步”。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`、`lineProject`、`lineSession`。
- 页内：对话/轨迹；过程组和检查组的展开、单步展开、检查轮“其余 n 项通过”展开（换显示档时三者清空）；轨迹筛选、选中的轨迹行；悬停卡（一次一张）；任务条的在途、失败字和它属于哪个任务条；取消确认卡开没开；“自己的线”（第一次读到时定下，按目标记）。
- 本机（裁定 15）：主题、显示档。右栏开合由“轨迹选没选行”决定。

## 6. 交互细节

- **悬停**：左栏线行的鼠标进出、聚焦失焦开关线卡；行上不放 `title`，卡就是提示。
- **点击**：过程组头展开/收起；步骤点开看详情（只在有详情、事实或原始记录时；带命令的检查行也能点开，详情里是完整命令和原因）；检查轮“其余 n 项通过 / 收起通过的 n 项”（有审阅行时默认展开）；“在轨迹里看原始记录”切到轨迹、选中那一行；思考被截断时“看原始记录”切到轨迹。
- 只有一句话的过程组（没开始 / 没进入 / 读不到）不能展开。
- **完全展开**：过程组不画头、每步一行、思考整句换行（E3C-20）。
- **取消确认**：打开时焦点到“不取消”；卡里按 Esc = 不取消，焦点回打开它的按钮；不困住焦点（共用 `ConfirmCard`）。
- “跳到最新”是页内锚点，只在最后一次尝试在跑时出现。
- 轨迹步骤没读全时，筛选按钮的 `title` 写“有的执行步骤还没读全，只含已读到的”；再点一次选中的行取消选中。
- **定时器**：开着、在跑的过程组 5 秒续读。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | `PageLoading`，不画成空 |
| 首读失败 | `PageReadError`：读失败码表的字加“重试”；左栏只剩项目名和设置 |
| 空 | 三句：“还没有目标”“这个目标还没有工作线”“这条线还没有执行记录”（E3C-09） |
| 目标没有计划 | 左栏照画，没有任务条，不当错误 |
| 线不在了 | 保留左栏，中间按“没有线”处理 |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote` |
| 没连上 Host | 共用的“没连上 Host” |
| 正文读不到 | 右栏写“暂时读不到这条记录的正文”；读中“正在读这条记录的正文…” |

## 8. 跨页链接

- 左栏收件两行、目标行、秘书（主对话）线 → 主对话 `main?goal=…`（`hrefOf`，Q6）。已完成的目标 → 交付页（共用左栏，裁定 18）。
- 左栏“设置” → `settings?…&from=chain`。
- 页头“整页查看” → 成员页 `member?goal=&lineProject=&lineSession=`（`linePageHref`），只在执行者线。
- 进来的地方：成员页线视图的“整页查看”、各处 Run 块的“看原始记录”、主对话 / 计划 / 需要你决定线视图里任务线的整页链接。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/chain.test.tsx`（17 项，场景 `Chain.scene.mjs`、`Chain-archived.scene.mjs`），编号沿用旧测试；真 Host 冒烟 `tests/e2e/chain.e2e.test.ts`。

- **左栏和线（E3C-02/03/04/05/06/08）**：没带线时开目标的第一条执行者线，地址补上 `goal`；目标行的数来自带 `goalRef` 的队列读；点线用完整线键读 `lines/page`、写进地址，“回到 X”只在看别的线时有；线卡写负责、“最近一步”是时刻，悬停不读；秘书线链到主对话。
- **页头（A13，决定 121-178）**：两段浅字先缩，各自悬停看全文。长任务名在 1024×600 下“轨迹”“标准”点得到，在 `tests/e2e/frame.e2e.test.ts`。
- **整页查看（E3C-07）**：链到成员页，带 `goal`、`lineProject`、`lineSession`。
- **检查（E3C-14/15）**：先读主题轮再读各轮；两轮头“未通过 1/2”“通过 2/2”；展开后“其余 n 项”。检查行里没有原因，命令的悬停是全文；点开后 `code` 是命令、详情里有原因（B11）；检查行的命令是等宽字，审阅结论不是（`text-spread.test.tsx` 的 R6）。
- **接续（P06-3/4）**：“第 2 次尝试 · 接续”、接续说明正文、“自动返工 1/3”、连过的主机。接续说明里失败的检查一条一行、阶段写中文、报告写 12 位短号悬停全值；收到的消息一条一行，写“消息 <12 位>：”加正文第一行，悬停是投递原文（`text-spread.test.tsx` 的 R8、R9、R4 和 E3+B10）。系统自动重新检查不印原因码（R9）。
- **步骤（8a ①）**：步骤的原始记录跳到轨迹那一行、右栏打开。
- **轨迹（E3C-16/17、8a ④）**：agent_event 行写本地时分秒、类型、编号、摘要（本地时间另有 `text-render.test.tsx` 的“local times”，决定 121-178）；“工具调用”筛选；没有“检查”筛选；切页签不读。
- **完全展开（E3C-20）**：选了关菜单、不画组头。
- **任务条（E3C-10/11/12/13、⑦、8a ⑧）**：被拦住的 Run 写“执行中”“自动返工 —”；取消只开卡，Esc 不取消、焦点回按钮；“取消这次执行”和“继续”各发一次 `controls/submit`；“重新入队”发一次 `tasks/requeue`，带 Goal、Run 两个 pin 和“人工重新入队”；“我来处理”只写一次 hold；写失败一句，下一次点清掉。
- **空和错（E3C-09、E3C-23）**：三句空状态；没有计划不是错；首读失败后“重试”能恢复。
- **重读（E3C-22、8a ⑥）**：一次通知只重读一次；已结束 Run 的主机和历史不重读；本页不读的路由（含 `controls/read`、`lines/archived`）保持 0 次。
- **已归档（E3C-25、8a ⑤）**：点“已归档”只读一次第一页；归档线画横幅。

没在本页测试里钉的：E3C-24（跨目标的线，场景里没有这种线，读法在 `queries.ts`）；活 Run 从 `runningFrom − 1` 续读和长命令的分钟数（共用 `tests/web/components/RunBlock.test.tsx` 管）；主题和右栏开关（`AppShell` 管，裁定 15 改成存本机）；在跑可暂停的线（场景里没有，走的是同一个写口）。

旧测试里钉“检查筛选画灰、点了不发”的那条随旧页删（裁定 9）。

## 10. 样式

- 本页 CSS `pages/Chain/chain.css`，前缀 `.cx:where([data-page="chain"])`（权重和旧板一样）：过程组和步骤 `.grp`、`.stp`（完全展开时 `is-wrap` 换行）、`.step-detail`、`.sd-facts`、`.sd-acts`；任务条的失败字；轨迹 `.lg-tools`、`.lg-sum`（路径只在“/”后断行）；右栏原始记录 `.insp*`。新加一条 `.step.has-stop > .stp`（“停止”排在步骤字后面）。决定 121-178 加两条：检查行 `.stp.is-check` 的结果字不缩；检查命令 `.step-verb.mono` 等宽、一行、省略号。
- 不在本页的：`body` 规则和左栏工作线的两行行（`styles/shared.css`）、菜单说明（`DensityMenu` 自带）、下面那块线视图的规则（不搬）。
- 用到的 kit.css：`.app/.no-panel`（三列 232/1fr/480）、左栏、页头、`.thread/.col`、`.sys-line`、`.run/.steps/.step*`、`.attempt-sep`、轨迹表 `.lg*`、`.seg`、`.dock/.goalbar/.gb-*`、`.decision/.dc-*`、`.panel/.detail`、`.hcard`、`.menu*`、状态色。
- 布局：中栏是纵向弹性列，头 48px，正文可滚，底部任务条固定；右栏只在轨迹选了行时出现。

## 11. 示例数据和死代码（不搬）

- 示例模式的固定故事、四块板各一份的示例快照、示例分支、线视图的示例方法（约 2,090 行）。
- 数据模式里下面那块线视图（裁定 13）。
- `controls/read` 读了没用。
- 模板里永远为假的静态链接、`lv.confirm` 的“没接通”。

## 12. 边角功能

主路：看执行到哪、每轮检查结果、暂停/继续/取消/重新入队。离主路远的：轨迹页签和右栏原始记录、连过的主机和领取时的计划两行、四档显示、归档横幅和已归档展开、“我来处理 / 继续”、重新检查事实行。

已定（裁定 9、23）：能用的都搬，这次不藏。下面那块线视图不搬（裁定 13）。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 754 行、板内样式 67 行、逻辑 2,582 行，其中示例约 2,090 行；数据模式实际用到约 490 行 |
| 新页生产代码 | 约 824 行：`ChainPage` 158、`ChainThread` 206、`ChainTrace` 98、`ChainDock` 54、`queries.ts` 230、`actions.ts` 34、`chain.css` 44 |
| 新页测试 | `chain.test.tsx` 253、`chain.e2e.test.ts` 47 |

## 15. 已定和待定

1. **执行链下面那块线视图**：已定，不搬（裁定 13）；“回到 X”“整页查看”挪进页头，lead 合并时收。
2. **“回到 X”什么时候出现**：已定，只在看别的线时。
3. **长命令的“停止”**：已定，给（只给 Work 命令，开任务条的取消确认卡；共用 `RunSteps` 以最新那份为准，裁定 12）。
4. **断流横条**：已定，加共用 `ConnectionNote`（裁定 10）。
5. **项目名**：已定，读 bootstrap（裁定 11）。
6. **目标行链接**：已定，统一经 `src/web/hrefs.ts`（组件只收 `to`）。
7. **“检查”筛选**：已定，不画（裁定 9）。
8. **换线进地址**：已定，写进 `lineProject`、`lineSession`，用 replace（裁定 4）。
9. **`controls/read`**：已定，不读（裁定 7）。
10. **轨迹只读 200 条**：**待定**。现在照旧：`executions/history` 只读 200 条、不跟 `nextCursor`，长 Run 的轨迹会不全，页面不提示。
11. **按 Run 串行读**：已定，改成并行（裁定 7），读到的内容不变。

另外合并时 lead 收的三条：页头截断、秘书线卡的提示句改写、首读失败时左栏只剩项目名和设置（见 §0.5）。

## 来源

- 规格原稿：执行链页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Chain.dc.html`、读写在 `src/ui/boot.ts` 的 `readChain`、`controlChain`、`requeueChain`、`writeReview`（已删，见 be2163fc）。
- 施工：执行链页包（共用件小改三处：秘书线链到主对话、左栏翻页加回 1000 页上限、`useLineActions` 收 `LineWriteTarget` 和理由）；第二批合并时并入。
