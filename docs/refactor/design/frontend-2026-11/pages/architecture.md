# 架构图页（architecture）：完整架构图

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q3 的一部分：选中一条连线时，地址里的 `node` 也写连线 id（`E|层|从|到`），刷新后连线详情照旧打开。施工问过“只写节点也行”，合并时没有裁定。

## 0. 做成的样子

地址 `/workbench/architecture?goal=&sem=[&level=&node=]`。代码在 `src/web/pages/ArchOverview/`，分层布局和走线的纯计算在 `src/web/maps/arch-repo.ts`、`src/web/maps/arch-layout.ts`。路由表 `pages/rebuilt.ts` 里 `architecture` 一行懒加载 `ArchOverviewPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `ArchOverviewPage.tsx` | 读地址；页内状态（当前层、选中、悬停、查找字、只看当前工作、图例、分组方式、写的在途和失败、语义层）；页头（共用 `PageBar` 的 `ov` 样子、`Crumbs`、`MapSearch`、三个开关；主题按钮由 `PageBar` 画，只在不在对话旁边时，决定 121-178 第 5 包；“图例”开共用 `MapLegend` 浮层，内容是 `legend.tsx`，挂在标题区下面，不盖“回到当前”和“收起侧栏”，第 3 包；三个开关是一张表，页条按钮和“…”的行共用，页条窄于 56rem 时收进共用的 `MoreMenu`，行是 `menuitemcheckbox`；目标名能缩，悬停看全名，只在对话旁的大窗格窄于 56rem 时不画，决定 121-178）；标题区的探索行和提交行、提交确认框、再深一层和重新核对的在途。查找字停 300ms 才读，清空立刻撤回；回车开第一个结果。选中文件或模块时按锚点读第一条注记。决定 121-178 第二批：地址里的 `node`、`level` 被外面改了（主对话旁大窗格的跳转）就按地址选中并进到它那一层（`showOf`），不写地址；否则按状态写地址，一个 effect 判方向（问题表 A1）；每次带 `#flow=` 到达都打开语义层、选中那条流程。首屏就读工作范围（“正在处理 n 个”和开关无关）。右栏的 `sidePickOf` 把提交框、选中、语义的一对或流程、语义联系总表、查找字合成一个键，键变了侧栏就展开。 |
| `queries.ts` | `useArchReads`：旧读取器拆成按接口的查询。回答原样交给 view-model 的 `adaptArchOverview`；布局模型 `ArchMap` 只在决定树形的那几份读变了才重建。 |
| `actions.ts` | `useArchActions`：停止/继续探索、再深一层、提交、重新核对。每个写发到点它的那一行所在的工作区。 |
| `view.ts` | `buildView`：一次画（层和布局、选中点亮、画布、悬停卡的锚点、详情、标题区两行、面包屑、出入这一层的引用、查找结果、右栏层说明）。悬停卡只给被悬停的东西的框和开在哪边（节点、标签旁边，层头、文件行下面），由共用的 `FloatingCard` 放在画布 `.ov-canvas` 里（决定 121-178，原来手写的左右翻转删了）。 |
| `facts.ts` | 字和详情：改动的说法、计数、悬停卡、同层引用、节点/目录/连线详情、面包屑、方格。决定 121-178 第二批：没有改动信息（没有目标、读不全又没列出）时改动那一格什么都不写，拼字时空的一格不留“ · ”；没有数的连线不列“引用处数”；文件详情的“引用”写“这里不列文件之间的引用”，连线详情的“来源文件”写“这里不列引用出自哪些文件”，都是平静的说明，不写“还没接通”（W4、问题表 A10、小修 W4 补）。 |
| `legend.tsx` | `archLegendOf`：图例浮层的内容（决定 121-178 第 3 包）：只列这一层画了的（逆向、声明允许、语义线有才列），原来标题区第二行和右栏图例块的读法搬到“怎么读”。 |
| `semantic.ts` | 语义层：按这一层的代表把联系分对、右栏总表、一条联系 / 一对模块 / 一条流程的详情、要画的线（超过 20 对只画悬停或选中的）。 |
| `ArchCanvas.tsx` | 画布列：标题区（说明、探索行、只看当前工作的说明、提交行、WorkGraph 的分组方式 `Seg`）、出入这一层的引用、读取状态、绝对定位的画布和共用的 `HoverCard`。决定 121-178 第 3 包：画布按住空白处拖动平移（`useCanvasPan`）；这一层有选中的或当前工作上的节点时，标题区右边有“回到当前”；当前节点变了（一次选中打开了盖住它的侧栏，选中的正是首屏就标着的当前节点也算）而不在视野里就拿回来。 |
| `ArchSide.tsx` | 右栏：提交确认框（共用 `ConfirmCard`）、查找结果、联系详情、语义联系总表、节点或连线详情、层说明。节点详情是本页自己的 DOM，不是右栏地图的共用 `NodeDetail`。决定 121-178 第 3 包：放在共用的 `MapSide` 里（“查找与详情”，左边缘拖宽，存 `workbench.mapSide.arch`；收起成细边；画布会窄于 400 时默认收起）；图例挪进页条的浮层。 |
| `archoverview.css` | 旧板 `<style>` 原样，前缀 `:where([data-page="architecture"])`；根是 `.ov:where(...)`，保住原优先级。页条的缩法和“…”见 §10（决定 121-178）。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。本页没有外框（`AppShell`），根元素自己是 `.kit.ov`。

```mermaid
flowchart TB
  Page["ArchOverviewPage：div.kit.ov"] --> Bar["PageBar ov 页头"]
  Bar --> Back["返回工作台、标题、目标名"]
  Bar --> Crumbs["Crumbs 层级面包屑"]
  Bar --> Search["MapSearch 查找"]
  Bar --> Toggles["只看当前工作、语义联系、图例（窄时 MoreMenu“…”）"]
  Bar --> Theme["ThemeToggle（PageBar 画，只在不在对话旁时）"]
  Bar --> LegendPop["MapLegend 图例浮层：legend.tsx 的内容"]
  Page --> Canvas["ArchCanvas 画布列"]
  Canvas --> Conn["ConnectionNote"]
  Canvas --> Cap["标题区：说明、探索行、提交行、Seg 分组方式"]
  Canvas --> Bound["出入这一层的引用"]
  Canvas --> Stage["画布：模块节点和梳子、引用线和引用数、语义线和标签，或文件层；useCanvasPan、回到当前"]
  Canvas --> HC["HoverCard"]
  Page --> Frame["MapSide 侧栏的框（拖宽、收起）"]
  Frame --> Side["ArchSide 右栏"]
  Side --> Commit["ConfirmCard 提交架构图和注记"]
  Side --> Results["MapSearchResults 查找结果"]
  Side --> Sem["语义详情、语义总表"]
  Side --> Detail["节点或连线详情（本页的）"]
  Side --> Intro["层说明"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Bar,Crumbs,Search,Theme,LegendPop,Conn,HC,Frame,Commit,Results shared
```

### 0.3 读和写（一览）

- 读：`goals/read`（找范围、页头目标名）、`architecture/read`、`architecture/observation-state` + `architecture/query`（翻到底）、`files/list`、`lines/list`、`tasks/query`（有目标时）、`architecture/change-scope`（有目标时，`not_found` 不吞）、每个工作区的 `role-lines/operations` 和 `knowledge/status`、`architecture/find`（查找）、`architecture/work-scope`（只看当前工作）、`notes/list`（选中节点的注记）、`architecture/semantic-links` 和 `architecture/semantic-flows`（语义层开着时）。细节见 §3。
- 写：`workspaces/exploration/stop`、`/continue`、`/deepen`，`knowledge/commit`，`architecture/semantic-links/check`。细节见 §4。

### 0.4 用到的共用组件

`PageBar`（`ov`，含 `BackLink`）、`Crumbs`（加了 `className` 和每项的 `aria`）、`MapSearch` / `MapSearchResults`（加了 `className`）、`Seg`（加了 `className`）、`ThemeToggle` / `useTheme`、`HoverCard`（map 位置，经 `FloatingCard`）、`MoreMenu`、`ConfirmCard` / `useConfirmFocus`、`Button`、`Icon`、`ConnectionNote`；决定 121-178 第 3 包加的 `MapLegend`、`MapSide`、`useCanvasPan`、`bringNowIntoView` / `keepNowInView`。纯计算用 `maps/state.ts`、`view-model/text.ts` 的 `fmtCount`、`goalLabelOf`。

### 0.5 和旧页有意不同的地方

- 页头的目标名读 `goals/read` 的序号和名字（裁定 11）。旧页写死“目标 1 · 状态机可靠性改造”，连真数据页也显示这句。没有 `?goal=` 时空着。名字是短标题（“完成标准：”之前那段），写成“目标 n · 名字”（`goalLabelOf`，决定 121-178）。
- 查找单独读、停 300ms 才读（Q2）；旧页每打一个字整组重读（含 `architecture/query` 全部分页）。
- 当前层 `level`（项目层不写）和选中 `node` 用 replace 写进地址，刷新不丢（裁定 4）。`sem` 只在进来时打开语义层并选中那条联系，之后的开关不回写（B9-02）。
- 读取中写“正在读取…”；断流、页面太多、重读失败在画布顶上的 `ConnectionNote`（裁定 10）。旧页两样都没有。
- 没连上 Host 时是共用的“没连上 Host”，不画示例（裁定 5）。
- 变化通知按 kinds 失效（裁定 6）：`executions` 通知只重读改动范围，不重读目录和观测；旧页任何通知都整组重读。
- 提交框打开时焦点在“不提交”（共用 `ConfirmCard`，裁定 12）。
- 知识状态回 `unsupported`（不在 git 仓库里）时不往控制台记错误（合并时统一第 10 条）。
- 节点详情留在本页，不并进共用 `NodeDetail`：本页多引用数、连线箭头、灰的动作、“在工作台里看”、再深一层的两行（合并时统一第 9 条）。

## 1. 这页做什么

整个项目探索出的架构，一层一层看。顶层是项目的模块，按引用最长路径分层画成上下分层的引用图，没有引用的支撑目录一行“支撑”；不按本平台的路径套“外层 / 核心模块 / 共享”的分组（决定 121-178 第 3 包，M3）。点模块分支上的小格子进入下一层，最底层是文件列表。格子颜色是当前目标的任务状态，节点上写文件数和“改动 n”（没有改动信息时那一格空着）。右栏是查找结果、语义联系（Agent 写下的联系和流程）、节点或连线的详情；图例在页条的浮层里。标题区还有初始化探索的停止/继续、“再深一层”、“提交架构图和注记”。设计出处：UI-WORKBENCH §0 第 8 条、语义联系层（决定 87）。

- `goal` 决定格子用哪个目标的任务状态和改动；没有 `goal` 时不挑目标，只画项目层（E3A-05n）。
- `sem` 是从主对话右栏语义联系行跳来时选中的那条联系，同时打开语义联系层。

## 2. 区块和组件树

见 §0.2。主对话右栏的“架构图”页签是另一种画法（聚焦的方格树，不是分层图），和本页只共用 `HoverCard`、语义联系的数据层（view-model 的 `adaptArchSemantics`）。

## 3. 数据（读）

代码在 `pages/ArchOverview/queries.ts`。按接口分查询（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| A1 | `bootstrap` | 无 | `HostGate` 读一次 | 范围、工作区名 |
| A2 | `goals/read` | 每个工作区一次 | 有 `?goal=` 时 | 范围、页头目标名 |
| A3 | `architecture/read` | `{selection:{kind:'current'}}` | 每次；`not_found` = 还没有采用的架构图 | 模块树、标题区、层说明 |
| A4 | `architecture/observation-state` | `{workspace}` | 每次；`not_found` = 还没有观测结果 | 观测快照引用 |
| A5 | `architecture/query` | `{selection:{kind:'observed',capture}, depth:2, relations:['dependency','interface'], page:{limit:200,cursor}}` | 有观测快照时，翻到底（≤1000 页） | 引用边和计数、出入这一层的引用 |
| A6 | `files/list` | `{}` | 每次；随 `executions`、`tasks`、`other` 通知失效 | 节点计数、文件层 |
| A7 | `architecture/find` | `{needle, page:{afterCursor:null, limit:6}}` | 查找字非空、停 300ms 后 | 查找结果、计数说明、“另有 n 个” |
| A8 | `architecture/work-scope` | `{}` | “只看当前工作”开着时 | 正在处理的文件和模块 |
| A9 | `tasks/query` | `{goalRef}` | 有目标时；`not_found` = 没有计划 | 格子颜色、“n 个任务计划改它” |
| A10 | `architecture/change-scope` | `{goalRef}` | 有目标时；`not_found` 不吞，首读失败（B2-14） | “改动 n / 改动至少 n / 可能改过” |
| A11 | `role-lines/operations` | 每个工作区一次 | 每次；失败只丢这个工作区 | 探索行、再深一层按钮 |
| A12 | `knowledge/status` | 每个工作区一次 | 每次；失败只丢这个工作区；`unsupported` 是回答、不记日志 | 提交行、提交框 |
| A13 | `lines/list` | `{workspace}` | 每次 | 详情和悬停卡的“负责” |
| A14 | `notes/list` | `{anchor, limit:1, cursor:null}` | 选中一个文件或模块时；`not_found` = 空 | 详情的“语义” |
| A15 | `architecture/semantic-links`（每页 100）、`architecture/semantic-flows`（每页 50） | `{scope:{kind:'project'}, cursor, limit}`，各翻到底，>100 页算上限 | 语义层开着时（开关或 `?sem=`）；两块各自失败 | 语义线、标签、总表、详情 |

- 悬停节点、连线、文件不发请求（E3A-14）。关详情、上一层、进一层不发请求（E3A-15）。
- 选中连线、目录、支撑带时不读注记（锚点为空）。

## 4. 动作（写）

代码在 `pages/ArchOverview/actions.ts`。失败的字从 `api/error-text.ts` 取。

| # | 触发 | 路由和参数 | 成功后 | 失败的字和位置 | 确认 |
|---|---|---|---|---|---|
| AW1 | 标题区“停止探索”/“继续探索” | `workspaces/exploration/stop` 或 `/continue`，`input:{workspace}`，`expected:[]`；范围取那一行 | 那一行换成新状态 | `knowledgeWriteTextOf`（如“这台 Host 没有开放探索控制。”“这个工作区没有在进行的探索。”“探索没有停下，不用继续。”）；显示在发出它的那一行后（E3A-11），下次点或写成功清掉 | 不要；在途时这一行灰 |
| AW2 | 节点详情“再深一层” | `workspaces/exploration/deepen`，`input:{workspace, module:{projectId, moduleId}}`，`expected:[]` | 按钮没了，详情下写“正在再深一层。” | `knowledgeWriteTextOf`（如“初始化还没做完，不能再深一层。”“这一块不在当前的架构图里。”）；按模块记 | 不要；只灰这个模块的按钮 |
| AW3 | 标题区“提交架构图和注记”→ 右栏确认框“提交” | `knowledge/commit {message}`，只认 `ready`；说明没改过或只有空白时发 `null` | 框关，那一行消失 | `knowledgeWriteTextOf`（如“架构图和注记设置为只留在本机，不提交。”“提交没成功：<git 原因>”）；显示在框里 | 要。框：“只提交 .workbench/ 里的 n 个文件，提交到当前分支 b，不碰代码。”，说明预填“更新架构图和注记（n 个文件）”；在途两个按钮灰；在途或已开时再点不重开（E3A-10b）；文件数变了，没碰过的说明跟着变（E3A-10c） |
| AW4 | 语义详情“重新核对”（一条 / 一对 / 一条流程） | `architecture/semantic-links/check {items:[{noteId, version}]}`；有一条 `verification` 为 null 就是“已经不是联系了” | “正在核对…”；核完重读 | `SEMANTIC_CHECK_FAIL_WORD`（三句）；“没核成：…”+“重新读这一层”；`not_found` 后不再给重新核对 | 不要；一次只核一组，一对超过 20 条不给按钮 |

语义层开关、“重新读这一层”“再读一次”只改读，不是写。

## 5. 本页的界面状态

- 地址栏（replace，裁定 4）：`goal`；`level`（当前层，项目层不写）、`node`（选中的节点或连线）；`sem` 只进不回写。
- 页内：悬停的节点和连线、查找字、只看当前工作、图例、分组方式（只在 WorkGraph 层）、文件层折叠；探索行的在途和失败（按行）、再深一层的在途和失败（按模块）、提交框的开合、说明、在途、失败；语义层（开关、选中的联系 / 对 / 流程、悬停、在途、失败、被撤掉的）。语义层开关不进地址、不进存储，下次来是关的（B9-02）。
- 本机（裁定 15）：主题；侧栏的宽（`workbench.mapSide.arch`，决定 121-178 第 3 包）。侧栏收没收只在页里（裁定 P3a ①）。

## 6. 交互细节

- **键盘**：查找框回车 = 打开第一个结果（模块/分组进那一层并选中，文件进它所在的层并选中）；查找还在等时先读，读到再开。Esc 照裁定 12：第一次清掉查找词并收起结果，第二次离开输入框。
- **侧栏、画布和图例**（决定 121-178 第 3 包）：右侧栏左边缘拖宽（240 到窗格一半、最多 640），“收起侧栏”收成细边，同一颗按钮“展开侧栏”回来；画布会窄于 400 时默认收起，点了要在右栏看的东西（选中、查找字、提交框、语义）就展开。画布在空白处按住拖动平移（动不到 4px 算点击），滚轮照旧、Shift+滚轮横向；“回到当前”把这一层选中的、否则第一个在当前工作上的节点放回视野。页条“图例”开浮层，只列这一层画了的；不模态；关上后焦点回到“图例”，从“…”菜单打开的不动焦点（问题表 E6+E8）。
- **点击**：节点头单击选中（再点取消）；梳子小格单击进下一层并选中那个子节点；层头单击选中这一层；引用数单击选中那条线；外部引用项单击跳到对方那一层并选中那条线；面包屑回到上层（中间层折成“…”，读屏名是“上面 n 层：…”）。
- **悬停/聚焦**：节点、小格、层头、文件行出悬停卡；引用数悬停高亮那条线；语义标签悬停高亮这一对。超过 20 对模块时平时只画悬停或选中的那对语义线（B9-03）。
- **语义层**：开着时引用线变淡、引用数不显示（B9-04）；选中流程按顺序点亮经过的模块、画缺口线（B9-05、B9-06）。
- **在途**：探索、再深一层、提交、核对各自按键记在途，只灰自己。
- **定时器**：没有。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | 外框和“正在读取…”（裁定 10） |
| 首读失败 | 外框、失败的字加“重试”（改动读不到时也是，不写“改动 0”，B2-14） |
| 没有工作区 | “还没有采用的架构图”，没有重试 |
| 没有采用的架构图 | 标题区和右栏都写“还没有采用的架构图”，不画图，不显示分组切换（E3A-05e） |
| 还没有观测结果 | 标题区加“ · 还没有观测结果”，右栏说明多一行；声明的模块照画（E3A-07e） |
| 没有目标 | 不读改动；改动那一格什么都不写（B2-11；决定 121-178 W4 起不写“还没接通”） |
| 改动读不全 | “改动至少 n”；没列出的文件那一格什么都不写（W4） |
| 断流、页面太多、重读失败 | 画布顶上的 `ConnectionNote` |
| 没连上 Host | 共用的“没连上 Host” |
| 语义层 | 读取中“正在读联系和流程…”；空“这个项目还没有写下的联系和流程”加说明；出错“没读出来：…”加“再读一次”；一块出错只写那一块；超过 100 页写上限说明 |

## 8. 跨页链接

| 去哪 | 带什么 |
|---|---|
| 主对话（“返回工作台”“在工作台里看”） | `main?goal=<地址栏的目标>`；没有 `?goal=` 时不带目标（照旧） |
| 主对话右栏的某条流程（“在工作台右栏看这条流程”） | `main?goal=…#flow=<流程 id 去掉 f- 前缀>` |

从别处进本页：主对话（右栏“完整架构图”、语义行带 `&sem=`）、目标页、计划页、需要你决定页、交付页的右栏架构图。都带 `?goal=`（N51）。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/ArchOverview.test.tsx`（24 项，场景 `ArchOverview.scene.mjs`）和 `tests/web/maps/arch-layout.test.ts`（6 项，最长路径分层、逆向最少的破环、每行四个、依赖主干、计数成环，加上项目层布局的四种形状）；真 Host 冒烟 `tests/e2e/archoverview.e2e.test.ts`。编号沿用旧测试。

- **决定 121-178 第二批**：首屏就读工作范围，“正在处理 n 个”不看开关；项目层不画平台分组框；图例浮层里的语义读法；外面改了 `node`、`level` 时按地址选中（`ArchOverview.test.tsx`、`big-pane.test.tsx`）；没有数的连线不放标签（`arch-layout.test.ts`）；被侧栏盖住的节点选中后拿回视野（`tests/e2e/map-frame.e2e.test.ts`）；图例浮层不盖“回到当前”和“收起侧栏”（`map-text.e2e.test.ts`）；关上图例焦点回“图例”。真 Host 冒烟跟上侧栏的新名字“查找与详情”和图例浮层（`archoverview.e2e.test.ts`）。
- **决定 121-178**：项目层布局四种形状（没有业务组、G6 那样八个模块都在支撑、只有一行、空项目），给出的数都有限，两个模块不重叠（`arch-layout.test.ts`）。真 Host 冒烟在 1280 宽的大窗格里从“…”开图例（页条窄，开关收在里面）。`shrink.e2e` 量长目标名下的页条：1024×600 整页、1440×900 对话旁的大窗格、2560×1440，顶层和三层深，当前层级不缩、查找框至少 6rem、每个控件点得到；再加一格 900×700 整页，目标名可见、悬停是全名。

- **页头和读**：两个链接带目标（E3A-01）；首屏模块，页头数 10 个模块、8 个支撑目录（E3A-06、B2-16）；目标名读真数据，换个名字也跟着变（裁定 11）；没目标不读目标、任务、改动，项目层的数以“2,709 个文件”结尾、画布上没有“还没接通”（E3A-05n、B2-11，决定 121-178 W4 改的断言）；改动读不到时首读失败、给重试、不写“改动 0”（B2-14）；没有目录、没有观测各写本页的空字（E3A-05e、E3A-07e）；`executions` 通知只重读改动范围，不重读目录和观测（B2-12、裁定 6）。
- **地址和导航**：选中进地址、进层进地址，关详情和上一层不发请求（E3A-02、E3A-15、裁定 4）；地址带 `level`、`node` 打开就还原。
- **详情**：文件详情按锚点读注记，引用写“这里不列文件之间的引用”，没有“还没接通”（E3A-10、E3A-11，决定 121-178 A10 改的断言）；折叠行写“这一组的文件都列在上面”；连线详情“59 处引用”、来源文件那一行照小修 W4 补改成“这里不列引用出自哪些文件”（B2-03a/b）；悬停卡不发请求（E3A-14）；按文件夹观测来回切（E3A-07）；图例和主题只在本地（E3A-16）。
- **查找（E3A-03、E3A-04、Q2）**：打完一个词只读一次查找，小字和“另有 n 个”；回车进层并选中；Esc 和清除清空，清除后不再读。
- **只看当前工作（E3A-05）**：读一次工作范围，关掉撤回。
- **语义层（B9-01、B9-02）**：开关是唯一读口，关着不读，不写地址；`?sem=` 打开那条联系；重新核对只发那一条，再重读。
- **写（E3A-08–E3A-11）**：继续、停止；继续被拒的字留在那一行、按钮放开；再深一层后写“正在再深一层。”；提交被拒的字留在框里，改过的说明原样发；预填说明发 null，框和提交行消失，开着再点不重开。

没写成本页测试的：E3A-7（Host 重开后同一节点回来，是后端读口的事）；别的页链到本页的链接（归那几页）；E3A-12 里超 20 对只画选中、流程按步、空层、上限这些语义层画法（逐条照旧逻辑搬了，截图对过）；E3A-10b 的“在途再点不重发”（场景回答是同步的，造不出在途）。

## 10. 样式

- 本页 CSS `pages/ArchOverview/archoverview.css`：旧板的 `.ov*` 类原样（页头 48px、`.ov-canvas` 可滚、`.ov-stage` 绝对定位画布、`.ov-box` 分组底框、`.ov-node` 节点卡、`.ov-comb/.ov-crow` 梳子、`.ov-edge` 线（逆向虚线、声明点线、高亮/点亮/变淡）、`.ov-count` 引用数、`.ov-side` 右栏（决定 121-178 第 3 包起宽度只由 `MapSide` 写的 `--side-w` 给，CSS 只留 `clamp(15rem, var(--side-w), min(40rem, 50%))`）、`.ov-intro`、`.ov-lg` 图例线，≤960px 右栏挪到下面）。前缀 `:where([data-page="architecture"])`，根是 `.ov:where(...)`、浅色 `.ov.t-light:where(...)`。
- 页条（决定 121-178）：根 `.ov` 用 `overflow: clip`。页条只让目标名缩：查找框和目标名从零长进剩下的地方，查找框先到 6–18.75rem，再给目标名，最后给空白。层级导航不等它们，别的都让完了才缩，上面的层先缩，当前层从不缩；导航用 clip。页条是容器 `ovbar`，56rem 以下三个开关不画，换成“…”。目标名只在对话旁的大窗格窄于 56rem 时不画（`@container big`），宽的大窗格和整页窄时照旧显示、能缩。
- 提交说明框 `.dc-field/.dc-input` 和 `body` 规则在 `styles/shared.css`。
- 用到的 kit.css：方格、按钮、`.seg`、`.search`、`.crumbs`、`.decision/.dc-*`、`.legend/.detail/.d-*/.qlist`、`.hcard`、`.tree/.g-outline`、`.deps/.dl`（文件引用弧线）、语义层 `.sem-dot/.sem-line`、淡化。
- 布局：节点、线、引用数、分组框都是绝对定位，坐标由 `maps/arch-layout.ts` 算；画布宽高由布局给；右栏固定 360px。项目层只给有模块的分组排一行，空组不占行（多数项目没有业务模块）；没有模块的项目横坐标从 0 起算，是空画布（决定 121-178；原来没有业务模块的项目算出 `-Infinity`，节点叠成一团，有的目标的架构图页卡死）。

## 11. 示例数据和死代码（不搬）

本页旧板示例最重：约 1,100 行、约 136KB 只在没有令牌时跑。

- 写死的目标名（改成读真数据，见 §0.5）。
- 示例数据：40 个样例任务、约 98KB 的打包串（树、边、测试引用、WorkGraph 分配）、语义分组、语义来源、WorkGraph 拆分提案、目录语义、文件语义、示例仓库分支、示例快照。
- 24 处“有数据 ? 真 : 示例”的示例一侧，如“目标 1 改动其中 n 个”、示例来源句、拆分提案句、示例文件引用、WorkGraph 提案分层（Q9）。
- 桩 `noGoalText()`、真数据时直接回 `data.rail` 的那组工作线函数。

## 12. 边角功能

本页是“人看结果”时的辅助页。离主路远的：语义联系层整套（决定 87 进 MVP，不删）、WorkGraph 层的“按文件夹观测”、“只看当前工作”、初始化探索的停止/继续、再深一层、提交架构图和注记（用户 11-09 定要做，121-74）、图例、主题。

已定（裁定 9、23）：能用的都搬，这次不藏。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 3,578 行（模板约 383、板内样式 103、逻辑约 3,073，其中示例约 1,100） |
| 新页生产代码 | 页包约 1,830 行：`ArchOverviewPage` 195、`ArchCanvas` 152、`ArchSide` 201、`view.ts` 372、`facts.ts` 287、`semantic.ts` 259、`queries.ts` 188、`actions.ts` 82、`archoverview.css` 97；纯计算 `maps/arch-repo.ts` 270、`maps/arch-layout.ts` 572 |
| 新页测试 | `ArchOverview.test.tsx` 320、`arch-layout.test.ts`、`archoverview.e2e.test.ts` 45 |

## 15. 已定和待定

1. **写死的目标名**：已定，读 `goals/read` 的序号和名字（裁定 11）；没有目标时空着。adapter 不加字段，目标名直接用范围读到的。
2. **查找每打一个字整组重读**：已定，拆成独立查询、停 300ms 才读（裁定 7）；“清除不再发查找”照旧。
3. **地址栏**：已定，当前层 `level` 和选中 `node` 进地址（replace，裁定 4）；`?sem=` 只在进来时生效、之后不回写。
   - **待定**：选中连线时 `node` 写的是连线 id，还是只写节点。现在写连线 id。
4. **注记栏**（UI-WORKBENCH 121-173：节点详情里的“注记”一栏）：已定，这次不做，排在第 3 波（FW-U）；现在照旧只把第一条注记拼进“语义”一行。
5. **页面状态缺口**：已定，用共用状态件补上（裁定 10）。
6. **没连上时画示例**：已定，不画，显示共用的“没连上 Host”（裁定 5）。
7. **返回工作台的目标**：已定，照旧用地址栏的目标；没有 `?goal=` 时不带目标。
8. **整组读的量**：已定，按 kinds 失效（裁定 6）。`architecture/query` 只随 `architecture` 类通知重读；`files/list` 随 `executions`、`tasks`、`other` 重读（合并时核对过，是有意的：跑执行会改文件）。
9. **按文件夹观测的“拆分提案”句**：已定，只搬真数据一侧（裁定 5）。

另外合并时 lead 定的：本页节点详情留在页内，不并进共用 `NodeDetail`（第 9 条）；知识状态回 `unsupported` 时不记日志（第 10 条）。

## 来源

- 规格原稿：架构图页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/ArchOverview.dc.html`、读写在 `src/ui/boot.ts` 的 `readArchOverview`、`readSemanticPages`、`checkSemanticLinks` 和探索、再深一层、提交三个写口（已删，见 be2163fc）。
- 施工：架构图页包（四个共用小件加了可选 `className`，面包屑加了 `aria`）；第二批合并时按 lead 12-01 第 9、10 条统一。
