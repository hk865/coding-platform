# 工作台前端重写（2026-11-30 起）

把工作台界面从“冻结画板 `.dc.html` + 自写小运行时”换成标准的前端写法：React + TypeScript 组件，连上 Host 的接口。**样子和交互保持现在这样。**

## 来由

- 用户 11-30 定：“我目前希望先把前端的设计搞干净，你来搞吧。就是变成之前说的ts组件。而且各个页比较清楚，我没怎么学过前端，希望按照标准前端的方式进行构建，如果要连上后端也顺便连上。”
- 11-29 核对了一份外部意见，现在的写法有这些问题：
  - 画板里约 3.6 万行逻辑是没有类型检查的 JS，在浏览器里用 `new Function` 现编译；
  - 同样的小块在 6–7 块板里各抄一份，已经改得不一样（线视图有 4–5 个版本，地图布局函数有 7 份）；
  - 测试跑在假 DOM 上，真 Host 下设置页 404 一直没被发现；
  - 一有变化就整页重读，开着长线时一次重读几百个请求。
- 当初这样做的原因：11-02 直接跑用户批准的冻结原型，仓库里没有框架（决定 111-3、E3-1）；11-03 只许改原型副本，是因为 DSH 做界面走样（决定 112-3）。现在由 Opus 施工，并用截图对比防走样，这两条原因都不再要求这种写法。
- 依赖：用户 11-03 允许装开源依赖；这次用户点名要“标准前端”。[UI-WORKBENCH](../../../UI-WORKBENCH.md) §0 那句“除此之外不引入别的依赖”由本决定改掉。

## 给没写过前端的人：这套东西各管什么

| 名字 | 管什么 |
|---|---|
| **TypeScript** | 带类型的 JavaScript。字段名写错、少传一个值，编译时就报错。 |
| **React** | 把页面拆成一个个组件（函数），数据一变，React 只更新变了的那部分。 |
| **Vite** | 构建工具：把 TS、CSS 打包成浏览器能直接用的文件。 |
| **React Router** | 一个页面应用里的“页”：地址变了就换显示的组件，不整页刷新。 |
| **TanStack Query** | 管“从后端读来的数据”：缓存、什么时候重读、读失败怎么办。 |
| **Vitest + Testing Library** | 测试：像人一样按文字、按钮去点组件，看屏上出现什么。 |
| **Playwright** | 开一个真浏览器，打开真 Host 上的页面，检查有没有报错、截图对比。 |

## 结构

### 一页长什么样

```mermaid
flowchart LR
  subgraph AppShell["AppShell（页面外框）"]
    direction LR
    Rail["Rail 左栏<br/>项目、需要你决定、目标、工作线、设置"]
    Center["中栏<br/>每页自己的内容"]
    Aux["AuxPanel 右栏<br/>任务图、架构图、文件、命令、Diff"]
    Rail --- Center --- Aux
  end
  Bar["ConnectionNote<br/>断流、页面太多、重读失败"] -.-> Center
```

目标页（Goals）、任务图页（TaskMap）、架构图页（ArchOverview）、设置页（Settings）没有左栏，外框只用中间和右边一部分。

### 页面和共用组件

```mermaid
flowchart TB
  subgraph Pages["页面 src/web/pages/"]
    Main["主对话 main"]
    Tasks["任务图 tasks"]
    Plan["计划 plan"]
    Decide["需要你决定 decide"]
    Done["交付 done"]
    Member["成员 member"]
    Chain["执行链 chain"]
    Goals["目标 goals"]
    Arch["架构图 architecture"]
    Settings["设置 settings"]
  end
  subgraph Shared["共用组件 src/web/components/"]
    Rail["Rail"]
    GoalBar["GoalBar"]
    LineView["LineView"]
    RunSteps["RunSteps"]
    DecisionCard["DecisionCard"]
    Conv["对话小件 + Composer"]
    AuxPanel["AuxPanel"]
    Maps["Map（树、大纲、轨道、日历）"]
    Small["HoverCard、ConfirmCard、按钮、图标、状态条"]
  end
  Main --> Rail & GoalBar & LineView & DecisionCard & Conv & AuxPanel
  Plan --> Rail & GoalBar & LineView & DecisionCard & Conv & AuxPanel
  Decide --> Rail & LineView & DecisionCard & AuxPanel
  Done --> Rail & GoalBar & DecisionCard & Conv & AuxPanel
  Member --> Rail & LineView
  Chain --> Rail & RunSteps
  Goals --> AuxPanel & Conv
  Tasks --> Maps
  Arch --> Maps
  LineView --> RunSteps
  AuxPanel --> Maps
```

每页的组件树、读写的接口、按钮、失败时的字、测试要钉的行为，在 [pages/](pages/) 下各一份；共用组件在 [components.md](components.md)；接口、Host、依赖版本在 [foundation.md](foundation.md)。

### 数据怎么流

```mermaid
flowchart LR
  subgraph Browser["浏览器（一个页签）"]
    Page["页面组件"] --> Hooks["查询和写入 hook"]
    Hooks --> QC["QueryClient（缓存）"]
    Hooks --> Client["HostClient（带类型的接口客户端）"]
    Stream["一条变化流"] --> Hub["ChangeHub"]
    Hub -- "按项目和 kinds 让查询失效" --> QC
    QC --> VM["view-model（原 adapters，纯函数）"] --> Page
  end
  Client -- "POST /api/real/core/*、/api/real/settings/*" --> Host["Host"]
  Stream -- "GET /api/real/core/changes" --> Host
  Host -- "/workbench/… 回 index.html（带令牌）" --> Browser
```

- 一个页签只开**一条**变化流；切页不刷新整页，也不重连。
- 变化通知带项目和 kinds（goals、tasks、executions、sessions、messages、queries、project、architecture、other）。别的项目的通知不理；本项目的按表只让相关的查询失效，拿不准的一律重读（表在 [foundation.md](foundation.md) §3.6）。每次连上、重连、令牌变了都全部重读一次。
- 消息正文、材料这类出来以后不会变的，读一次就缓存，不再重读。
- 正在跑的 Run 只轮询它自己的步骤，不再整页 5 秒重读。

### 目录

```
src/web/
  index.html            入口（令牌 meta 由 Host 填）
  main.tsx  App.tsx  routes.tsx
  api/                  接口客户端、变化流、ChangeHub、查询键、失效表、hook、失败文字表
  view-model/           原 src/ui/adapters（纯函数，把 Host 的回答变成页面要的数据）
  components/           共用组件（每个组件一个文件夹：.tsx + .css）
  pages/<页>/           每页：<页>Page.tsx、queries.ts、actions.ts、<页>.css、子组件
  maps/                 地图的纯布局函数（树、大纲、DAG、轨道、日历）
  styles/kit.css        共用样式（原 src/ui/boards/kit.css）
tests/web/              组件和页面测试（jsdom）；view-model 的纯测试
tests/e2e/              真 Host + 真浏览器冒烟
```

### 地址

| 页 | 新地址 | 旧地址 |
|---|---|---|
| 主对话 | `/workbench/main?goal=` | `Main.dc.html` |
| 任务图 | `/workbench/tasks?goal=&view=&task=` | `TaskMap.dc.html` |
| 计划 | `/workbench/plan?goal=` | `Plan.dc.html` |
| 需要你决定 | `/workbench/decide?goal=&tab=&card=` | `Decide.dc.html` |
| 交付 | `/workbench/done?goal=` | `Done.dc.html` |
| 成员 | `/workbench/member?goal=&lineProject=&lineSession=` | `Member.dc.html` |
| 执行链 | `/workbench/chain?goal=&lineProject=&lineSession=` | `Chain.dc.html` |
| 目标 | `/workbench/goals?goal=` | `Goals.dc.html` |
| 架构图 | `/workbench/architecture?goal=&sem=` | `ArchOverview.dc.html` |
| 设置 | `/workbench/settings?from=&goal=` | `Settings.dc.html` |

`/workbench/` 转到 `/workbench/main`，保留查询参数。切换完成后，旧地址由 Host 302 到新地址。

## lead 裁定（11-30）

规格里各页的“疑问”按下面这些定；同类问题一处定，各页照用。

1. **版本**（发布满两周，确切版本）：react、react-dom 19.3.1；react-router 8.5.1；@tanstack/react-query 5.107.1；@types/react、@types/react-dom 19.3.0；vite 钉 8.3.1（锁文件里已有，不动 vitest 的运行环境）；@vitejs/plugin-react 6.3.0；@testing-library/react 16.3.3 + @testing-library/dom 10.4.2；@testing-library/user-event 14.6.10；@testing-library/jest-dom 7.0.1；jsdom 31.0.1（和 vitest 4.1.10 一起跑不通就退 30.1.3）；playwright（库）1.63.0，用 WSL 里已有的 Chromium。
2. **位置和边界**：新模块 `Web`（`src/web/`），只依赖 Contracts。并存期旧 `Ui` 暂时依赖 `Web`，adapters 只搬一次。界面要的传输常量、bootstrap、变化流类型、路由名挪进 `src/contracts`（foundation C1）；contracts 不再经 `fingerprint.ts` 把 `node:crypto` 带进浏览器（C3）；读模型 DTO（C2）按页施工时用到哪个挪哪个。
3. **路由名**用小写英文（上表）；`from` 参数用新名，读到旧值（`Main` 等）照表对上。
4. **什么进地址栏**：“现在看的是什么”进地址栏，用 replace：目标、打开的线（`lineProject`、`lineSession`）、Decide 的页签和卡、任务图的视图和任务。展开、悬停、草稿、菜单这些留在组件里。跨页跳转用 push。地址里的卡或线已经不在了，就回到默认显示。
5. **没有令牌**：一律显示共用的“没连上 Host”页。**示例数据一律不搬**，钉着示例行为的旧测试（如 D20、E3M-3 R26/R29 的“填入示例”）随旧页删除。
6. **变化流**：取代 E3-3 裁定 1（“通知就重读全部”，HANDOFF 1963 行）：按项目过滤，再按 kinds 表失效，拿不准的算全部；连上、重连、令牌变一律全读。施工时在一个真世界里记一轮 kinds 分布，看 `other` 有多常见。变化流和 ChangeHub 做成 React 外的单例。页签藏到后台就关流，回到前台重连并全读；被 429 拒的页每 15 秒慢速重读，不再冻住；重连遇到 403 才重取令牌，不再重下整页。
7. **查询的粒度**：按接口分查询（Host 那边本来就是组合读口的，照一个查询）；互不依赖的读并行；`messages/body`、`materials/open` 读到 ready 以后不再重读；活 Run 只轮询它自己的步骤。读了不用的（Member 的 `graph/hover`、Chain 的 `controls/read`）不搬。
8. **失败文字**：先把 `boot.ts` 里按原句匹配的那张表原样搬进 `api/error-text.ts`，文字不变。后端加结构化的 `cause` 码、界面按码查表，是另一个后端包，不在这次重写里。
9. **“还没接通”的控件不画。** 只在示例里有的、灰着写“还没接通”的按钮和区块（Main 卡位的延后/修复/放弃、Plan 的范围/约束明细和风险、Done 的用量请求数等），新页不画；钉着“没接通”的旧测试随旧页删。能用的功能都搬（包括边角功能），先藏哪些等用户另定。
10. **页面状态**：每页都有加载中（不再显示成“空”）、整页读失败（带“重试”）、空、断流/页面太多/重读失败横条（共用 `ConnectionNote`，放在中栏顶部）。
11. **写死的字改成真数据**：左栏项目名读 bootstrap（不再写死 `coding-platform`）；架构图页头读真的目标名；Member 发送方式的 aria-label 按真角色写。
12. **合并走样的副本**：各共用组件以最新的一份为准（[components.md](components.md) 逐个写了哪份最新），缺的部分从别的副本补齐，不从一块板照抄。地图搜索框的 Esc 统一成：第一次清掉搜索词并收起结果，第二次离开输入框。确认卡的焦点按 TaskMap 那份（重绘后也能把焦点还回去）。
13. **线视图只有一个** `LineView`，以 Main = Plan 那份为准。Member 自己的线、Decide、Plan 都用它。Done 的线视图在数据模式下用不上，不搬，Done 左栏的线点了去成员页。Chain 页在执行链下面多画的那块线视图，原型没有，没有裁定要它，不搬。
14. **样式**：`kit.css` 照用、类名不改（为了和现在一模一样）。各板 `<style>` 搬成每页一个 CSS 文件，选择器前面加 `[data-page="<页>"]`，防止单页应用里串页；共用组件的样式放组件文件夹里。不用 CSS-in-JS。
15. **本机偏好**（主题、宽度、显示档、右栏开合）存在浏览器的 localStorage，读写都包 try/catch。
16. **对话滚动**：开页滚到底；人在底部时新消息跟着滚，不在底部就不动。（现在完全没有滚动处理，算修缺陷。）发送快捷键等新交互不在这次做。
17. **只在页内的东西**（问秘书的问答、退回回执、系统行）这次照旧放在页内状态，以后由后端给读口再改。
18. **交付页入口**：主对话目标栏在目标完成后显示“查看交付”，左栏已完成的目标点了去交付页。
19. **Phone 板不搬**，切换时删。
20. **测试**：
    - 每页按规格第 9 节列的行为写业务流程测试（Testing Library + 场景假 Host），期望值照抄旧测试和裁定原文；
    - 每页做完，同一场景下旧页和新页成对截图对比，lead 看图；
    - 真 Host + 真浏览器冒烟用 vitest 调 playwright 库，复用现有的真 Host 世界夹具，不用 Playwright 自己的测试运行器；
    - 测试行数不超过生产行数。
21. **并存期**：新旧两套同时能用；旧站内的链接不汇到新页。每页的读取器在并存期新旧各一份，这是临时例外，旧代码冻结只修致命问题。设置页 404（Host 白名单漏了 `Settings.dc.html`）在地基包里修。
22. **切换**：全部页面换完以后，Host 把旧地址 302 到新地址；删 `src/ui` 的运行时、画板、`boot.ts`、绑运行时的测试、Phone 板、旧白名单；esbuild 没人用就删；`docs/ui-reference` 的冻结原型照旧保留作基线。
23. **暂不做**：Vite 开发服务器（要处理 Host 的 Origin 检查和令牌，以后再说）；失败文字的结构化码；边角功能的隐藏。

## 施工分包和顺序

```mermaid
flowchart LR
  F1["F1 地基<br/>依赖、脚手架、接口层、变化流、Host 发新页、外框最小件、测试工具"] --> S1 & S2 & S3 & S4 & S5
  S1["S1 外框和小件<br/>AppShell、Rail、页头、GoalBar、HoverCard、ConfirmCard、按钮图标"]
  S2["S2 地图布局<br/>纯 TS 合并 7 份布局函数 + Map 组件"]
  S3["S3 线视图<br/>LineView、RunSteps"]
  S4["S4 对话和决定卡<br/>对话小件、Composer、DecisionCard"]
  S5["S5 右栏<br/>AuxPanel、文件、命令、Diff、节点详情"]
  S1 & S2 & S3 & S4 & S5 --> P1["主路页面<br/>主对话、任务图、需要你决定、计划、设置"]
  P1 --> P2["其余页面<br/>交付、成员、执行链、目标、架构图"]
  P2 --> C["切换<br/>旧地址 302、删旧运行时和画板、文档"]
```

- 由 Opus 施工（界面走样风险，不交 DSH）。难包照决定 117：一个 Opus 施工，另一个 Opus 按同一份规格写测试，互相看不到。
- lead 裁定、看截图、叠树、跑全量和规模批、落地、改文档。
- 第 3 波四个界面包（第 11、13 批、FW-U、B6，后端已在 BK-E 落地）在新写法上做，排在切换之后。

## 文件

下表三份规格按 12-01 的代码更新过，每页开头有“做成的样子”和结构图，还没定的列在各文件顶上。

| 文件 | 内容 |
|---|---|
| [foundation.md](foundation.md) | 接口清单（135 条路由：核心 124、设置 9、GET 2）、令牌、变化流和失效表、Host 怎么发新页、仓库接入、依赖版本、场景复用、切换、地基包清单 |
| [components.md](components.md) | 共用组件：在哪几块板、各份差在哪、哪份最新、props 草稿、样式、测试、行数 |
| [layout.md](layout.md) | 工作台布局（12-01，决定 121-176）：边条、窗格、字号、阈值、风格原则；12-02 施工落地，做成的样子和施工中的裁定（决定 121-177）、以后要做的都在里面；12-03 两批打磨（决定 121-178）动到的布局各一节 |
| [polish.md](polish.md) | 审查后的五包（12-03，决定 121-178）：遮挡、文字件、地图侧栏和画布、需要你决定、正文宽度和图标；两批（第 1、2 包，第 3、4、5 包）各自做成的样子和施工中的裁定、要后端改的清单在文末 |
| [pages/](pages/) | 每页一份：组件树、读、写、本页状态、交互、页面状态、跨页链接、测试钉住的行为、样式、不搬的示例和死代码、边角功能、行数 |
