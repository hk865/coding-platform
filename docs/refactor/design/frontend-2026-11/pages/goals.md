# 目标页（goals）：目标顺序与冲突

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q5：同一项目同时有几张冲突卡时，要不要全列出来（现在只画第一张）。

## 0. 做成的样子

地址 `/workbench/goals?goal=<目标>`。代码在 `src/web/pages/Goals/`，路由表 `src/web/pages/rebuilt.ts` 里 `goals` 一行懒加载 `GoalsPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `GoalsPage.tsx` | 路由页。读地址；页内状态（展开的行、选的处理办法、详情、动作失败的字、记录、输入框和引用、地图的范围/视图/选中/悬停）；外框里放中栏 `GoalsCentre` 和右栏 `GoalsPanel`。 |
| `queries.ts` | `useGoalsRead`：按接口分查询、互不依赖的并行，全部读到后用 view-model 的 `adaptGoals` 转一次。 |
| `actions.ts` | `useGoalsWrites`：上移/下移、答冲突卡、问秘书；`movedOrder` 算移一步后的顺序（已在两端回 null）。 |
| `GoalOrder.tsx` | “顺序”一节：每个目标一行，点名字展开 `kv`。名字用 `InlineText` 画（决定 121-178）。DOM 按首读顺序排，用 CSS `order` 摆位，移动后焦点还在原行的箭头上。“顺序”标签行的说明是一行带“知道了”的提示（`Hint`，`goal-order`，决定 121-178 第 5 包）；上移、下移是共用 `Button`（提示条代替原生 `title`）。 |
| `ConflictSection.tsx` | “冲突”一节：冲突卡（标题、范围、要决定、重叠文件按钮、详情、三个处理办法、问秘书、确定），答过后的一行。详情的检测时间写本地时间（`localShortAt`，决定 121-178）。决定 121-178 第 4 包：三个处理办法的说明挪到 view-model 的 `CONFLICT_HOW`，需要你决定、主对话卡位、计划页同一套；选项组给 `conflict`，读屏名“怎么处理冲突”（W10）。 |
| `GoalsMap.tsx` | 右栏两张冲突图：工具行、范围开关和说明、地图、悬停卡、图例、节点详情。悬停卡给被悬停的行的框，由共用的 `FloatingCard` 放在右栏 `.pane` 里，开在行下面（决定 121-178）。悬停、点选、右键都不读 Host。决定 121-178 第二批：图例是共用 `MapLegend` 浮层，内容本页给；节点详情的路径用共用的 `crumbRow`（“项目名 / 目标 n / 阶段 / 任务”，全名在悬停，问题表 A7）；范围开关旁的说明截短时悬停是全文（`title`，共用规则 1，收尾 K-M2）。 |
| `pair.ts` | 两张图的纯数据：架构图（重叠文件挂上两个目标改它的任务）和任务图（项目 → 两个目标 → 阶段 → 任务），计数句、悬停卡、详情。决定 121-178 第二批：两张图的根写项目名（没有写“项目”），目标节点带序号，悬停卡的归属、详情路径写“目标 n”（问题表 A6）；冲突的架构树挂上两个目标计划要改的文件（已取消、被替代的任务不算）和重叠的文件，用同一个 `catalogArchTree(…, graph, …)`，切“两个目标的文件”看得到计划里的文件（W3）。 |
| `goals.css` | 旧板 `<style>` 里本页独有的规则，前缀 `:where([data-page="goals"])`。任务图缩略的 `.tp-*` 在 `styles/shared.css`。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件（见 [components.md](../components.md)）。

```mermaid
flowchart TB
  Page["GoalsPage"] --> Shell["AppShell：split，className gx，不传左栏"]
  Shell --> Centre["GoalsCentre 中栏"]
  Shell --> Panel["GoalsPanel 右栏"]
  Centre --> Conn["ConnectionNote 断流横条"]
  Centre --> Bar["PageBar gx：返回工作台、标题、副标题"]
  Bar --> Theme["ThemeToggle"]
  Bar --> PToggle["PanelToggle"]
  Centre --> States["PageLoading / PageReadError"]
  Centre --> Order["GoalOrder 顺序"]
  Centre --> Conflict["ConflictSection 冲突"]
  Conflict --> Opts["DecisionOptions 三个处理办法"]
  Centre --> Log["记录：SysLine、UserBubble、AgentProse"]
  Centre --> Comp["Composer 问秘书"]
  Panel --> Aux["AuxPanelContainer 右栏"]
  Aux --> MapPane["GoalsMapPane 两张冲突图"]
  MapPane --> MapParts["MapToolbar、Seg、MapThumb、HoverCard、FullPageLink"]
  Aux --> Detail["GoalsDetail"]
  Detail --> ND["NodeDetail"]
  Aux --> Tools["文件、文件页、命令、Diff（AuxPanel 自带）"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Shell,Conn,Bar,Theme,PToggle,States,Opts,Log,Comp,Aux,MapParts,ND,Tools shared
```

### 0.3 读和写（一览）

- 读：`goals/read`（找 `?goal=` 的工作区，`Rail/queries.ts` 的 `scopeOfGoal`，同设置页）、`goals/list`、`lines/list`、`goals/conflicts`、`goals/display`（phase 为空的行）、`tasks/query`（每个目标）、`architecture/read`（有冲突卡时）、`workflow/driver-read`（每个运行中的目标）。右栏的文件、命令、Diff 读由共用 `AuxPanelContainer` 管。细节见 §3。
- 写：`goals/reorder`、`decisions/answer`（决定卡共用的 `useAnswerCard`）、`requests/submit` + `requests/read`（共用的 `useSubmitRequest`，`components/Composer/submit.ts`）。文件保存、命令在共用右栏里。细节见 §4。

### 0.4 用到的共用组件

`AppShell`（split，无左栏，`gx`）、`PageBar`（gx）、`ThemeToggle`、`PanelToggle`、`ConnectionNote`、`PageLoading`、`PageReadError`、`DecisionOptions`、`Composer`、`SysLine`、`UserBubble`、`AgentProse`、`AuxPanelContainer` / `useAuxState`、`MapToolbar`、`Seg`、`MapThumb` / `usePanZoom`、`HoverCard`（经 `FloatingCard`）、`FullPageLink`、`NodeDetail` / `detailFileOf`、`InlineText`、`Icon`。布局用 `src/web/maps/` 的 `finishTree`、`focusTree`、`focusOutline`、`thumbLayout`、`thumbCardAt` 等；分位用 `view-model/text.ts` 的 `fmtCount`（`pair.ts` 自己那份删了，决定 121-178）。

### 0.5 和旧页有意不同的地方

- “改主意”不画（裁定 9；它在后端没接通，121-34）。
- 节点详情和悬停卡不画“负责”：旧页这一行是桩，永远写“未分配”（合并时统一第 8 条；`NodeDetail` 的 `agent` 改成可选）。
- 读取中显示“正在读取…”，首读失败写失败的字加“重试”，中栏顶有断流横条（裁定 10）。旧页三样都没有。
- 右栏文件树默认不展开 `src`（共用右栏的默认；旧页的默认是原型留下的）。
- 文件读不到时文件页多一条页条，“把整个文件引用到草稿”灰着（共用文件页以计划页 = 交付页那份为准）。
- 分隔条按 → 是右栏变窄（照冻结原型，lead 12-01）；旧 Goals 是反的。测试 G42 改成 480 → 464。
- 冲突卡答复撞上 `revision_conflict` 时，字用决定卡那句“这张卡依据的事实刚变过，等页面刷新后再看一次。”（合并时统一第 7 条）。
- 主题、右栏开合、宽度存本机（裁定 15）。
- 决定 121-178：页头副标题写“项目名 · n 个目标 · 当前目标名”，项目名是 `bootstrap` 里这个工作区的名字，不写项目 id。目标名一律是短标题（“完成标准：”之前那段）；行按钮和页头浅字这些只放字串的地方去掉行内记号。冲突详情的检测时间、记录里“检测到冲突”那一行的时间都写本地时间（原来详情写原样的 ISO 串，记录截 ISO 串的时分）。展开行的进度不算已取消、被替代的任务（`taskProgressOf`，目标栏、交付页同一条规则）。
- 决定 121-178 第二批：冲突标题写“目标 3 与目标 2 冲突”（view-model `conflictTitleOf`，和需要你决定页一处；没序号时用去掉记号的名字），“等目标 …完成”“与目标 … 并行”同样去记号，问秘书的引用直接用冲突标题；中栏的正文列跟着共用的正文宽度（`ReadColumn`），中栏本身不套“中栏默认 = 正文 + 留白”（裁定 P5a ⑦）。

## 1. 这页做什么

一个项目里所有目标的先后顺序，和它们之间的冲突。

- 中栏：目标列表（能上移、下移；点开看进度、工作线、改动数、自治档、原因、在等什么），下面是一张冲突卡（两个目标都要改同样的文件：等前一个目标 / 调整顺序 / 接受风险并行），再下面是这一页的记录，需要时底部弹出发给秘书的输入框。
- 右栏是辅助区：任务图（两个冲突目标里改重叠文件的任务）、架构图（重叠文件在架构树里的位置），以及和主对话同一套的文件、命令、Diff、文件页、节点页签。
- 没有左栏。

地址里只有 `goal`。它只决定“当前目标”那一行（`aria-current`）、问秘书记在哪个目标下和跨页链接；读的范围是这个目标所在的工作区。没有 `goal` 时用第一个工作区，当前目标 = 按顺序第一个没完成的。

从哪进：主对话左栏目标段的“调整顺序”链接（`components/Rail/rail-view.ts` 的 `reorderTo`，只在主对话给）。

## 2. 区块和组件树

见 §0.2。本页自己的组件只有中栏三节（顺序、冲突、记录）和右栏两张图的“冲突”说法（`GoalsMap.tsx`、`pair.ts`）；外框、右栏、地图小件、输入框、节点详情都是共用的。

## 3. 数据（读）

代码在 `pages/Goals/queries.ts`。按接口分查询，互不依赖的并行（裁定 7）；失效由变化流按 [foundation.md](../foundation.md) §3.6 的表管。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| G1 | `bootstrap` | 无 | `HostGate` 读一次，各页共用 | 范围、能不能跑命令、页头的项目名 |
| G2 | `goals/read` | 每个工作区一次 | 只在有 `?goal=` 时找它的工作区 | 定范围 |
| G3 | `goals/list` | `{workspace}` | 每次 | 行、顺序、版本、自治、前后接续；副标题；冲突卡的目标名 |
| G4 | `goals/display` | `{goalRef}` | 只对列表里 `display.phase` 为空的行；`not_found` 跳过 | 行的状态字和方格 |
| G5 | `lines/list` | `{workspace}` | 每次 | 展开行的“工作线” |
| G6 | `goals/conflicts` | `{workspace}` | 每次；只用第一张卡 `cards[0]`（Q5） | 冲突卡、行上的“与目标 n 冲突/并行，已接受风险” |
| G7 | `tasks/query` | `{goalRef}` | 每个目标一次；`not_found` 算没有计划 | 进度、原因句、改动数、任务图 |
| G8 | `architecture/read` | `{selection:{kind:'current'}}` | 只在有冲突卡时 | 架构图 |
| G9 | `workflow/driver-read` | `{goalRef}` | 每个运行中的目标一次；`not_found` 跳过，别的失败只记控制台 | 行上“在等回复或新进展”、展开的“在等” |
| G10 | `files/list`、`files/read`、`files/uncommitted`、`commands/read`、`verification/installed-checks` | 见共用右栏 | 只在右栏开着文件、文件页、命令、Diff 页签时 | 共用右栏 |

- 首屏（没冲突、没开工具页签）：`goals/list`、`goals/conflicts` 各一次，null 行的 `goals/display`、`lines/list`、每个目标的 `tasks/query`、运行中目标的 `workflow/driver-read`，一条变化流。
- 悬停、点地图节点、点冲突里的文件、点详情里的任务**都不发请求**（G33、G34、G36）。
- 没有工作区时直接用空数据画（0 个目标、空地图），不发按工作区的读。

## 4. 动作（写）

代码在 `pages/Goals/actions.ts`。失败的字都从 `api/error-text.ts` 取。

| # | 触发 | 路由和参数 | 成功后 | 失败的字和位置 |
|---|---|---|---|---|
| GW1 | 行的“上移/下移” | `goals/reorder`：`input:{workspace, goalOrder:[按新顺序的每个目标 ref]}`，`expected` 是每个目标的 `{ref, revision}`；已在两端不发 | 重读后行换位，焦点留在动的那个目标的箭头上 | `writeTextOf`。显示在三处：页头副标题末尾、“冲突”标题右侧、冲突卡脚。下一次 `goals/list` 读到新回答就清掉 |
| GW2 | 冲突卡选一项后“确定” | 决定卡共用的 `useAnswerCard`：`decisions/answer`，`source` 是卡自己的；selection 是 `conflict_wait{earlier,later}` / `conflict_parallel{earlier,later}` / `conflict_order{goalOrder}`（后者插到前者前面）；`expected` 是卡自己的 `source.pins` | 选项清空；重读后卡变成一行“已接受并行风险：…”或“已决定”，两行都写“与 <另一个目标> 并行，已接受风险” | 决定卡的 `cardWriteTextOf`，同 GW1 的三处。没选时“确定”灰、点了不发（G18） |
| GW3 | 输入框“发送” | 共用的 `useSubmitRequest`：`requests/submit {commandId, goalId: 当前目标, text, continues:null, recipient:null, references:[…]}`，只认 `queued`；再 `requests/read {requestRoot}` 取最后一个答复（读不到只当还没有） | 记录里加你的气泡和秘书的答复；草稿清空、发出的引用移除；草稿和引用都空了就收起 | `writeTextOf`，画在输入框底部（`role=alert`），改草稿时清掉。草稿空时发送灰（G23） |
| GW5 | 文件页“保存/仍然保存” | 共用右栏：`files/save` | 写“已保存”，重读 | `source_stale` 画冲突条；其余 `writeTextOf` |
| GW6 | 命令页“运行/取消” | 共用右栏：`commands/start`、`commands/stop` | 输出展开 | `commandWriteTextOf`；工作区没开“跑命令”时运行灰 |

GW4（“改主意”）不画，见 §0.5。本页不做目标控制（暂停、自治档那些在主对话目标栏）。

## 5. 本页的界面状态

全部是页内状态（裁定 4、17），不进地址栏：

- 中栏：展开的行（一次一行）、选的冲突选项、详情开合、动作失败的字、记录（只在本页，刷新就没了）、输入框的开合和草稿、在途、发送失败、冲突引用或节点文件引用、文件引用。
- 右栏：`useAuxState('arch')`：默认页签是架构图；开着的工具页签、文件页、节点页签、放大、+ 菜单、文件树展开、行选择、各文件的草稿和保存状态、命令行状态、Diff 选中、比较。
- 地图：架构图范围（重叠的文件 / 两个目标的文件）、视图（树 / 大纲）、选中、悬停、图例、拖动位置。
- 本机（localStorage，裁定 15）：主题、右栏开合、宽度。

## 6. 交互细节

- **行**：点名字展开/收起，一次只开一行（G03）。上移/下移在悬停或展开时显出；两端的箭头 `aria-disabled`、点了不发（G05）。DOM 按首读顺序排，CSS `order` 摆位，所以移动后焦点还在那个目标的箭头上（G04）。
- **冲突卡**：三个选项是单选，选了才展开说明；“确定”没选时灰。重叠文件名是按钮，点了切到架构图并选中那个文件、打开右栏，不发请求（G36）。
- **输入框**：“问秘书”打开并带冲突引用（G20，不写）；详情里“在对话里问”打开并带节点文件引用（G24）。有收起按钮、移除引用按钮。没有 Esc（照旧）。Ctrl/⌘+Enter 发送，组字时不算（决定 121-178 第 5 包，重开裁定 16，共用 `Composer`）。
- **分隔条**：共用 `AppShell` 的规则：拖动；←/→ 每次 16px，Shift 64px；Home 回默认，End 到最大；双击回默认。本页没有左栏，右栏最小 360、最大 = 总宽 − 360。
- **右栏页签**：任务图、架构图固定；文件、命令、Diff 能关；+ 菜单开工具页或再开一个命令页；同名文件页加最短的上级目录区分；关掉当前页签回任务图。放大时中栏藏起，页签条显示“草稿里 n 条引用”。
- **地图**：悬停或聚焦出卡；单击选中（再点取消）；梳子上的小格点了画出它的路径；右键开节点页签；任务图放不下时能拖、能滚轮平移，“回到起点”复位。
- **文件页**：点行号选一行，Shift 点选一段；“引用到草稿”把选中（或整个文件）加进输入框，有未保存修改时引用草稿快照。
- **定时器**：没有。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | 共用 `PageLoading`“正在读取…”（裁定 10） |
| 首读失败 | 共用 `PageReadError`：失败的字加“重试”；跨页链接保留地址栏的目标（G45） |
| 没有工作区 | 空数据：0 个目标、空列表、空地图 |
| 没有冲突 | “冲突”节只剩标题，不画卡，不读架构（G17、G35） |
| 断流、页面太多、重读失败 | 中栏顶的 `ConnectionNote` |
| 没连上 Host | 共用的“没连上 Host”（`HostGate`，裁定 5） |
| 右栏读失败 | 那一页自己的字（文件页、命令、Diff） |

## 8. 跨页链接

| 去哪 | 带什么 |
|---|---|
| 主对话（“返回工作台”） | `main?goal=<读到的当前目标>`；读失败时用地址栏的目标 |
| 任务图（右栏任务图“整页查看”） | `tasks?goal=<当前目标>` |
| 完整架构图（右栏架构图） | `architecture?goal=<当前目标>`；读失败时用地址栏的目标 |

地址都由 `src/web/hrefs.ts` 的 `hrefOf` 拼。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/Goals.test.tsx`（场景假 Host，场景 `Goals.scene.mjs`），编号沿用旧测试；真 Host 冒烟在 `tests/e2e/goals.e2e.test.ts`。

- **顺序（E3G-1）**：返回链接带当前目标；按顺序显示所有目标；`?goal=` 标当前行和页头，页头写项目名（G01、G02、G06；决定 121-178 前钉的是项目 id）；没 `?goal=` 时第一个没完成的是当前（G07）；一次只开一行，展开写进度、工作线、改动数、自治档（G03、G08）；一个目标下移写整个顺序、钉每个目标版本，焦点留在动的那行（G04）；首项上移、末项下移灰且不写（G05）；行的原因句：到自动返工上限、运行中的目标在等什么和为什么、交付后接着加的工作（P16-1、P16-4、T7、T8）。
- **冲突（E3G-2）**：卡点名两个目标和两个重叠文件，详情列重叠文件、检测时间为空写“—”（G10、G11）；三个选项初始都没选、选了不写，没选时确定灰且不写（G12、G18）；“调整顺序”把后者插到前者前面发整个顺序（G14）；答复被拒时三处都写失败的字，直到下一次读（GW2）；答过的卡是一行，两行都写“与 <另一个目标> 并行，已接受风险”，上移重读冲突后也在（P07-7、P19-8）；没有冲突不画卡、不读架构、冲突读一次（G17、G35）。
- **问秘书（E3G-3、GAPB-7a）**：问秘书打开输入框带冲突引用、不写（G20）；空草稿发送灰，发送只提交打的原文、带当前目标，发出后收起、气泡和答复出现（G21–G23）；发送被拒时输入框留着、底下写原因（GW3）；“在对话里问”把选中的文件作为一条结构化引用发出（G24）；“文件”只读一次 `files/list`、画真目录，文件页引用第 1 行进草稿并发出（G4-1–G4-3）。
- **地图（E3G-4）**：架构图是默认页签，两个重叠文件点亮成“需要你决定”，切范围、点冲突文件都是本地的（G30、G31、G36）；任务图画两个目标和改重叠文件的任务，悬停出卡不发请求，任务详情在“冲突”下列重叠文件，没有“负责”，路径是“E3G scene / 目标 1 / 重叠一 / 改重叠文件一”（G32–G34；决定 121-178 A6、A7 起第一段是项目名、目标写“目标 n”）；冲突的架构树有计划里要改、目录里没列的文件，切“两个目标的文件”也有（决定 121-178 W3）；范围说明的悬停是全文（G30，收尾 K-M2）；冲突标题没有序号时去掉记号（E3G-CU16 的 3a-8）。
- **外框（E3G-5）**：主题、右栏、分隔都是本地的，→ 让右栏变窄 480 → 464（G40–G42）；首屏 `goals/list`、`goals/conflicts` 各读一次、一条流，一个新 Session 只让工作线重读一次（G43、G44）；列表读失败显示失败的字和重试，链接保留地址栏目标（G45，裁定 10）。

旧测试里钉“改主意留在原位、画灰、吞掉点击”的那条随旧页删（裁定 9）。

## 10. 样式

- 本页 CSS `pages/Goals/goals.css`：旧板的 `.gx` 两栏网格（中栏 + 480px 右栏，≤1240px 时 420px，≤960px 单列）、`.gx.is-split` 三列、行 `.gx-goal/.gx-name/.gx-line`（原因行先让位，名字最多 60%）、`.gx .d-rel` 键列 40px。根元素本身是 `.gx`，所以写成 `.gx:where([data-page="goals"])`，保住原优先级。`.gx` 用 `overflow: clip`（决定 121-178：外框不滚）。
- 任务图缩略 `.tp-*` 在 `styles/shared.css`（五块板原来各抄一份）。
- 用到的 kit.css 段：页头、对话、方案卡（冲突卡用 `.plan` 那套）、输入框、右栏、方格树、目标顺序 `.row/.order-acts/.kv`、分隔、文件树、文件页、引用、命令、Diff、悬停卡、`.dc-more/.dc-facts/.d-file`、状态色。

## 11. 示例数据和死代码（不搬）

- 旧页本来就没有示例数据。
- 负责人的桩（地图卡和详情的“负责”永远“未分配”）：不画，见 §0.5。
- `opt.hasRec` 恒为假，“推荐”从不显示：不搬。
- 文件树默认展开 `src`：原型留下的默认，不搬。
- 和主对话逐字相同的树引擎、右栏视图：收进 `src/web/maps/` 和共用右栏。

## 12. 边角功能

主路：目标顺序（上移/下移）、冲突卡（三选一、确定）、问秘书。离主路远的：右栏的文件、命令、Diff、文件页、节点页签；地图的树/大纲、范围切换、拖动、图例；记录；主题切换。

已定（裁定 9、23）：能用的都搬，这次不藏；先藏哪些等用户另定。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 2,034 行（模板约 556 行，其中右栏约 340 行和主对话共用；逻辑约 1,394 行；没有示例数据） |
| 新页生产代码 | 约 1,110 行：TSX 598（`GoalsPage` 206、`GoalsMap` 223、`ConflictSection` 95、`GoalOrder` 74）、`pair.ts` 309、`queries.ts` 112、`actions.ts` 43、`goals.css` 46 |
| 新页测试 | `Goals.test.tsx` 367、`goals.e2e.test.ts` 47 |

## 15. 已定和待定

1. **“等参谋”一节**（决定 62、121-173 定了“目标页‘顺序’下面一节‘等参谋’”）：已定，这次不做，排在第 3 波。
2. **“负责”永远是“未分配”**：已定，不画（合并时统一第 8 条）。
3. **记录只在本页**：已定，照旧放在页内状态，以后由后端给读口再改（裁定 17）。
4. **页面状态缺口**：已定，用共用的状态件补上（裁定 10）。
5. **多张冲突卡**：**待定**。现在照旧只取 `cards[0]`，标题右侧写“1 处”；同一项目同时有两张冲突卡时第二张看不到。要不要全列出来，裁定没有覆盖。
6. **右栏辅助区**：已定，完整保留文件、命令、Diff 页签（裁定 9：能用的都搬）。
7. **输入框 Esc**：已定，不加（裁定 16：新交互不在这次做）。
8. **默认页签**：已定，照旧：默认架构图，关页签回任务图（共用右栏的规则；施工照旧，合并时收）。
9. **主题**：已定，存本机、全局记住（裁定 15）。

## 来源

- 规格原稿：目标页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Goals.dc.html`、读写在 `src/ui/boot.ts` 的 `readGoals`、`reorderGoal`、`answerConflict`、`askSecretary`（已删，见 be2163fc）。
- 施工：目标页包；第二批合并时按 lead 12-01 第 7、8 条统一（`useSubmitRequest` 挪进 Composer、`NodeDetail` 的 `agent` 可选、决定卡文件行加作用域、“负责”桩不画）。
