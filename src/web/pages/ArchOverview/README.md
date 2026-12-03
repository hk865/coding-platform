# src/web/pages/ArchOverview/：完整架构图

`/workbench/architecture?goal=&sem=[&level=&node=]`。宽屏时这页是主对话旁边的大窗格（决定 121-176，`../workbench.tsx`），页条是窗格的标题行；窗口太窄时是整页，左上角“回到对话”；回主对话的链接都带着地址里开着的线（`lineProject`、`lineSession`，lead 12-01 裁定）；窗格窄时右栏让到 17.5rem（`archoverview.css` 末尾的 `@container big`）。整个项目探索出的架构，一层一层看：顶层是按语义分组（外层、业务、核心模块、共享、支撑）上下分层的模块引用图，点分支上的小格子进下一层，最底层是文件列表；右栏是查找结果、图例、语义联系、节点或连线的详情。取代旧画板 `ArchOverview.dc.html`（并存期旧页照旧能开，裁定 21）。样子、文字、类名照旧画板（`ArchOverview.dc.html:118-500`），只搬真数据一侧：示例数据和示例分支（约 1,100 行）不搬（裁定 5），没令牌时是共用的“没连上 Host”（`HostGate`）。

- 地址（裁定 4，规格疑问 3）：`goal` 定格子颜色用哪个目标的任务和改动；当前层 `level`（项目层不写）和选中 `node`（节点或连线）用 replace 写进地址，刷新不丢；`sem` 只在进来时打开语义层并选中那条联系，之后的开关不回写（B9-02）。
- 页头的目标名读 `goals/read` 的序号和名字（裁定 11，旧页写死“目标 1 · 状态机可靠性改造”）；没有 `?goal=` 时空着。“返回工作台”“在工作台里看”带地址栏的目标（规格 §8）。
- 页面状态（裁定 10）：读取中画外框和“正在读取…”；首读失败写失败的字加“重试”；没有工作区写“还没有采用的架构图”；断流、页面太多、重读失败在画布顶上的 `ConnectionNote`。

| 文件 | 负责什么 |
| --- | --- |
| `ArchOverviewPage.tsx` | `ArchOverviewPage`：读地址、页内状态（旧画板的 `state`：当前层、选中、悬停、查找字、只看当前工作、图例、分组方式、写的在途和失败、语义层）、页头（共用 `PageBar` 的 `ov` 样子、`Crumbs`、`MapSearch`、三个开关、`ThemeToggle`；页条 56rem 以下三个开关收进“…”（共用 `MoreMenu`，开关行是 `menuitemcheckbox`），目标名不画）、标题区的探索行和提交行、提交确认框、再深一层和重新核对的在途状态。查找字停 300ms 才读（规格疑问 2），清空立刻撤回；回车开第一个结果（查找还在等时先读，读到再开）。选中文件或模块时按锚点读第一条注记。`?sem=` 到达时开语义联系并选中那条；页面开着时地址里来了新的 `sem`（对话旁窗格里的语义联系链接），照样开层换过去，别的页内状态不动；不写回地址。 |
| `queries.ts` | `useArchReads(goal, demand)`：`boot.ts` 的 `readArchOverview` 拆成按接口的查询（裁定 7）：范围（bootstrap，再按 `?goal=` 逐个工作区 `goals/read`）、架构目录、观测（`observation-state` 加 `architecture/query` 翻到底）、文件、工作线、任务（not_found = 没有计划）、改动（只在有目标时读，not_found 不吞）、每个工作区的探索行和知识状态（失败只丢那个工作区）、查找、工作范围、选中节点的注记、语义层两条路由（各自失败、超 100 页算上限）。回答原样交给 `view-model/arch-overview.ts` 的 `adaptArchOverview`；布局模型 `ArchMap` 只在决定树形的那几份读变了才重建（旧画板的 `dataVersion` 缓存）。`ArchScope`、`ArchDemand`、`ArchReads`。 |
| `actions.ts` | `useArchActions(scope)`：四个写（规格 §4）。停止/继续探索、再深一层是 graph 写（`expected: []`），提交是 `knowledge/commit`（只认 `ready`，没改过或只有空白的说明发 `null`），重新核对是 `architecture/semantic-links/check`（有一条 `verification` 为 null 就是“已经不是联系了”）。失败的字照 `knowledgeWriteTextOf` 和 `SEMANTIC_CHECK_FAIL_WORD`；每个写发到点它的那一行所在的工作区（boot `archRowScope`）。 |
| `view.ts` | `buildView`：一次画（旧画板 `renderVals` 的真数据一侧）：层和它的布局、选中经这一层的代表点亮、画布（分组框、层头、线、带梳子的节点、引用数、语义线和标签，或文件列表和弧线）、悬停卡的锚点（被悬停的东西的框，卡在旁边或下面，由 `FloatingCard` 放在画布里，决定 121-178）、详情、标题区两行、面包屑（中间折成“…”）、出入这一层的引用、查找结果、右栏层说明。`levelOf`、`showOf`、`showHit`；视图类型 `ArchView`、`GraphView`、`FilesView`、`NodeView`、`CellView`、`EdgeView`、`CountView`、`SemLabelView`、`FileRowView`、`Crumb`、`BoundItem`、`QRow`、`Placed`、`ViewHooks`。 |
| `facts.ts` | 字和详情：改动的一种说法 `changeText`（R32：读不全时写“改动至少 n”，没列出的写“还没接通”，没有目标写“还没接通”）、`countLine`、`cardCount`、`nodeCount`、`tip`、负责 `ownerOf`、注记拼成的语义 `noteTextOf`/`semOf`、连线的名字和字 `edgeName`/`edgeStatus`/`edgeWord`、悬停卡 `nodeCard`/`edgeCard`、同层引用 `nodeRefs`、节点/目录/连线详情 `nodeDetail`/`folderDetail`/`edgeDetail`、`crumbsOf`、`shortPath`、`sqAt`、`archSq`、`nt`；类型 `Ctx`、`Nav`、`ArchUi`、`Card`、`DetailView`、`DetailGroup`、`DetailItem`。 |
| `semantic.ts` | 语义层（决定 87，第 9 批）：`semanticLayer` 按这一层的代表把联系分对（4-1 甲）、右栏总表（流程、这一层的、连到外面的、归不到模块的）、一条联系 / 一对模块 / 一条流程的详情、要画的线（流程按步画、缺口线；超过 20 对只画悬停或选中的那几对并给节点计“联系 n”）；`semCardOf` 一对的悬停卡；`semDot`、`semWorstDot`。类型 `SemLayer`、`SemPanel`、`SemDetail`、`SemPair`、`SemRow`、`SemHooks`。 |
| `ArchCanvas.tsx` | `ArchCanvas`：画布列（AO:158-300；`section`，`aria-label="分层架构图"`；单独整页和放大时它是页面的 main（`role="main"`），在对话旁做大窗格时不给，页面上的 main 只有对话那一个）：标题区（两行说明、探索行、只看当前工作的说明、提交行、WorkGraph 的分组方式 `Seg`）、出入这一层的引用、读取状态、绝对定位的画布和共用的 `HoverCard`。`CaptionRow`、`CanvasProps`。 |
| `ArchSide.tsx` | `ArchSide`：右栏（AO:303-498）：提交确认框（共用 `ConfirmCard`）、查找结果（共用 `MapSearchResults`）、架构图版图例、联系详情、语义联系总表、节点或连线详情、层说明。节点详情用本页自己的 DOM（引用数、连线箭头、灰的动作、“在工作台里看”、再深一层的两行），不是右栏地图的共用 `NodeDetail`。`CommitBox`、`SideProps`。 |
| `archoverview.css` | 旧画板 `<style>`（`ArchOverview.dc.html:14-115`）原样搬来，选择器前缀包成 `:where([data-page="architecture"])`（裁定 14）；提交说明框 `.dc-field/.dc-input` 用 `styles/shared.css` 的那份，`body` 规则也在那里。页条只让目标名缩（规则 1，最先缩；只在主对话旁不到 56rem 的大窗格里不画，那里的页头和左栏写着目标，整页窄时照旧画、能缩、悬停全名），查找框留 6rem，层级当前格不缩、上面的层先缩，导航用 clip（规则 2）；页条是容器 `ovbar`，56rem 以下开关收进“…”（规则 4）。 |

分层布局、走线、标签避让、层内引用和循环这些只有这页用的纯计算在 `../../maps/arch-repo.ts`、`../../maps/arch-layout.ts`。

测试在 `tests/web/pages/ArchOverview.test.tsx`（场景假 Host，`tests/web/scenes/ArchOverview.scene.mjs`）和 `tests/web/maps/arch-layout.test.ts`，真 Host + 真浏览器冒烟在 `tests/e2e/archoverview.e2e.test.ts`。
