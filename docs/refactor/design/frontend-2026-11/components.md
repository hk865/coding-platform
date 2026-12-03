# 共用组件

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](polish.md) 文末）。

**待定**（§E 逐条写）：
- E-Q12：计划页的你的气泡不画文件引用（主对话画）。共用 `UserBubble` 有引用就画，计划页现在不传。
- 成员页不用 `LineViewContainer`，用线视图导出的 hook 自己组装 `LineView`（同 [pages/member.md](pages/member.md) 的待定）。

代码在 `src/web/components/`，每个组件（或一组很小的组件）一个文件夹：`.tsx`、需要时的 `.css`、`index.ts`、`README.md`。只给一页用的组件放在那一页的文件夹里。地图的布局纯函数在 `src/web/maps/`。各文件夹的 README 写了每个文件管什么和导出，本文件写为什么这样、以哪份旧板为准、各页怎么用。

章节编号沿用规格原稿（代码注释里的“共用组件规格 §n”指这里）。

## 0. 总的做法

1. **展示组件不读 Host。** 只收视图数据和回调。读写放在 hook 里：页面自己的在 `pages/<页>/queries.ts`、`actions.ts`；几页共用的读写跟着组件走，做成“容器”（`RailContainer`、`GoalBarContainer`、`useAutonomyMenu`、`LineViewContainer`、`AuxPanelContainer`、`MapNodeDetail`、`useRunSteps`、`useDecisionQueue`、`DecisionCard/actions.ts`、`useSeenAll`），容器里只用 `api/` 的 hook。
2. **视图数据来自 view-model。** `src/ui/adapters` 原样搬成 `src/web/view-model/`（纯函数）。旧板里拼视图的规则搬成组件旁边的纯文件：`Rail/rail-view.ts`、`LineView/line-view.ts`、`GoalBar/goal-bar-view.ts`、`RunBlock/run-steps.ts`、`AuxPanel/views.ts`、`MapThumb/map-card.ts`、`NodeDetail/node-views.ts`、`DecisionCard/node-review.ts`。示例模拟（本地状态机、示例快照、“先画示例再覆盖”）一律不搬（裁定 5）。
3. **组件状态只放界面状态。** 开关、悬停、草稿、焦点。数据都在查询缓存里。本机偏好（主题、宽度、右栏开合、显示档）存 localStorage（裁定 15，`AppShell/prefs.ts`）。
4. **样式。** `kit.css` 全局引一次，类名一个不改；几块板各抄一份、值也一样的规则收进 `styles/shared.css`（§A）；只属于一个组件的规则放组件文件夹；只属于一页的随页走。不用 CSS-in-JS（裁定 14）。
5. **链接。** 地址只由 `src/web/hrefs.ts` 拼（`hrefOf(路由, 查询)`、`linePageHref`、`settingsHrefOf`、`settingsBackHrefOf`），组件只收 `to` 交给 Router 的 `<Link>`，不自己拼，不再出 `.dc.html`。
6. **“还没接通”。** 只在示例里有、灰着写“还没接通”的控件不画（裁定 9），所以按钮类组件没有 `notConnected`。
7. **走样的副本合一份。** 各组件以最新的一份为准，缺的部分从别的副本补齐（裁定 12）；各节写了取的是哪份。
8. **测试。** 组件测试在 `tests/web/components/`，地图布局在 `tests/web/maps/`，view-model 纯测试在 `tests/web/view-model/`，都用 Testing Library（jsdom）或 node；期望值照旧测试和裁定原文抄。几何（遮挡、浮层、停靠区、收缩、固定断点）jsdom 量不了，在 `tests/e2e/` 用场景数据开真浏览器量（`frame`、`floating`、`shrink`、`dock`、`breakpoints`，决定 121-178 规则 7；第二批加了 `map-frame`、`map-text`、`detail`、`reading`、`guide`）。

组件怎么拼起来（只画共用组件；页面在中间插自己的部分）：

```mermaid
flowchart TB
  AppShell["AppShell 外框"] --> RailC["RailContainer 左栏"]
  AppShell --> Centre["中栏（页面给）"]
  AppShell --> AuxC["AuxPanelContainer 右栏"]
  AppShell --> Split["SplitHandle 分隔（外框、停靠区、正文的边、地图）"]
  AppShell --> Help["HelpLayer ? 表、Tip 提示条"]
  Centre --> Read["ReadColumn 正文列"]
  RailC --> HC1["HoverCard（FloatingCard 放）"]
  RailC --> TT["ThemeToggle"]
  Centre --> CH["CenterHead / PageBar"]
  CH --> Small["ConvTabs、Tabs、DensityMenu、PanelToggle、AutonomyMenu"]
  CH --> More["MoreMenu 窄时的“…”"]
  Centre --> Conv["对话小件：SysLine、UserBubble、AgentProse、FoldRow"]
  Conv --> Text["文字件：Markdown、InlineText、Code、StructuredOutput、TextParts"]
  Centre --> Run["RunSteps、useRunSteps"]
  Centre --> Dock["Dock 停靠区"]
  Dock --> GB["GoalBarContainer"]
  GB --> CC1["ConfirmCard"]
  Dock --> DC["DecisionCard"]
  DC --> NR["NodeReviewBody"]
  Dock --> Comp["Composer"]
  Centre --> LV["LineViewContainer / LineView"]
  LV --> RB["RunBlock"]
  LV --> CC2["ConfirmCard"]
  LV --> MS["ModeSwitch"]
  LV --> HC2["HoverCard"]
  AuxC --> Strip["AuxTabStrip、FilesTab、FilePage、CommandsTab、DiffTab"]
  AuxC --> MapParts["地图（页面组）：MapToolbar、MapSearch、ScopeSwitch、Crumbs、MapThumb、MapLegend"]
  AuxC --> ND["NodeDetail / MapNodeDetail（DetailUnder 分界）"]
  AuxC --> CD["CardDetailPane 决定卡的“详情”页签"]
  Centre --> Status["ConnectionNote、PageLoading、PageReadError"]
```

## 1. 外框：AppShell、ReadColumn（分隔件见 §19）

**做成的样子**（`components/AppShell/`）：`AppShell` 是 左栏 | 分隔 | 中栏 | 分隔 | 右栏 五列网格。props：`page`（小写路由名，写成根元素的 `data-page`，页面 CSS 的 `:where([data-page="…"])` 前缀挂在这里）、`variant`（`split` 可拖分隔：主对话、计划、需要你决定、交付、目标；`plain` 固定宽度：成员、执行链）、`rail?`（目标页不给）、`centre`、`panel`、`panelLabel`、`className?`（`cx`、`gx`）。根元素按状态加 `t-light`、`no-panel`、`panel-max`、`is-dragging`，宽度写在 `--rail-w`、`--panel-w`。`usePanel()` 给外框里的控件用：右栏显示没有、放大没有、开合、隐藏、打开（`show`）、放大。外框的五条分隔写成 `AppShell.tsx` 的 `SPLITS`，用通用的 `SplitHandle`（§19，决定 121-178 第 3 包从这里搬出去）。`usePanesBeside()`：窗格区在不在页面旁边（右栏显示、不是全部收起、宽过 960），决定卡的详情放不放进窗格看它（§14），只在窗口跨过 960 时重画。`prefs.ts`：`useTheme`、`usePanelShown`、`useSize`（原来叫 `useWidth`：两栏宽度、开着决定卡时停靠区的高度 `workbench.dockHeight`、两张图侧栏的宽 `workbench.mapSide.tasks`/`.arch`、正文宽度 `read`，存成 rem 的 `workbench.readWidth`）、`useShare`（原来的 `useBigSplit`，还管地图和详情、DAG 和轨道的比例 `mapDetail`、`decideDetail`、`dagTrack`）、`useFolded`（这三块下面那块收没收，人亲手点了才记，`workbench.*Folded`）、`useHintsSeen`（收起的提示，`workbench.hintsSeen`）、`useDensity`（都存本机，读写包 try/catch）。外框 `.app` 用 `overflow: clip`，≤960 一栏排时 `clip visible`（决定 121-178 规则 2）。

决定 121-178 第 5 包加的：
- `ReadColumn`：中栏页的正文列（kit 的 `.col`，主对话、计划两处、交付、成员两处、需要你决定、执行链两处、目标页、线视图的记录共十一处）。宽度 `useSize('read')`，没拖过是 `READ_DEFAULT` 640（40rem），范围从 `READ_MIN` 448（28rem）起。列两侧是 `SplitHandle` 的边（类 `for-read`，`within="main"` 量中栏，`half` 指左右哪条）：中栏比正文宽时两条都画、对称拖；中栏没拖过（`useReadRoom().follow` 不是 null）时只画右边一条，拖它中栏跟着变。上限是中栏宽（没拖过时是中栏能跟到的宽）减两侧留白 `READ_GAP` 88；画出来的宽已经比这宽（中栏窄、铺满）时上限是中栏宽本身，拖窄了拖得回、→ 和 End 回到铺满（同一次拖动里窄到“中栏宽 − 88”以下后，这次的上限回到“中栏宽 − 88”，收尾 K-R1）。中栏用 `useBoxSize` 量，第一帧就有。CSS 在 `app-shell.css`：正文列宽 = min（`--read-w`，中栏宽），中栏窄时两侧留白连续缩到 0，只剩 kit 的 `--col-pad`（2rem，≤960 时 1rem）就是铺满；边的值和读屏值按画出来的宽算，拖和按键从它开始（小修 R-2）。留白窄于“内边距减抓取区 0.5rem”时边往里收差的那么多（`--edge-in`），最多收到字边、不压字，铺满时正文边和中栏分隔的抓取区隔开 1.25rem。`.dock-col`（输入框的列）= 列宽减两侧 `--col-pad`，和正文的字一样宽。外框拖过正文边以后把 `--read-w` 写在根元素上。
- 中栏默认宽：有左栏的页中栏没拖过时 = 正文宽 + 88，但窗格区不比原来的默认宽窄（`centreDefault`，CSS 是 kit.css §15.1 和 ≤1240 那两条网格的同一条式子），宽屏多出来的给窗格；大窗格旁的对话是 `min(centreTop, 正文宽 + 88)`。
- 隐藏左栏的小把手：左边缘感应区 12px，鼠标靠近出线和一颗 `.rail-grip`（`rail` 图标，包在 `Tip` 里，提示“展开左栏 Ctrl+\”），在页头下面、对话的留白里；键盘能到，外框收起左栏后焦点落在它上面。Ctrl+\ 的按键判断读 `Help/keys.ts`（§22）。

**以哪份为准**：分隔规则五份相同（左栏 180–360，默认 232，≤1240px 时 208；右栏至少 360、最多“总宽 − 左栏 − 360”，默认 480，≤1240px 时 420）。右栏分隔按 → 是往右移、右栏变窄（冻结原型和主对话、计划、需要你决定、交付的规则；目标页旧板是反的，没照它，lead 定）。

**行为**：左键拖（捕获指针）；聚焦后 ← → 移 16px、Shift 64px；Home 回默认；End 到上限；双击回默认。`role="separator"` 等 aria 照旧。主题、宽度、右栏开合存本机，换页不变（裁定 15）。没有外框的整页（任务图、架构图、设置）用 `useTheme` 给自己的根加 `t-light`。

**测试**：`tests/web/components/AppShell.test.tsx`；页面里的 G40–G42（目标页）、主对话的显示档；中栏默认宽在 `rail-centre.test.tsx`；正文列在 `tests/e2e/reading.e2e.test.ts`（40rem、拖边和方向键、中栏默认宽、窄中栏铺满、拖中栏分隔跨过“正文 + 88”时正文宽连续、铺满时边的值是画出来的宽、抓取区和中栏分隔隔开 20、End 和拖回都回到铺满、输入框和字同宽、长代码和宽表格在列里横滚、目标页共用宽度）；把手在 `tests/e2e/guide.e2e.test.ts`。

## 2. 左栏：Rail

**做成的样子**（`components/Rail/`）：六个有左栏的页（主对话、计划、需要你决定、交付、成员、执行链）共用。

- `rail-view.ts` 的纯函数 `railViewOf(nav, 选项)`：从 view-model `adaptNav` 的 `NavData` 出左栏各行。点了做什么由页面给（`pickGoal`、`pickLine`、`openInbox`），没给的行是链接。页面差别都做成选项：
  - 主对话：收件两行开卡位；目标段有“调整顺序”链接（`reorderTo`，只在主对话）；“只在点了才重排”（`keepOrder`、`keptLineOrder`）。
  - 计划：`ownGoal`（本页目标是静的亮行，开着线时是回主对话的按钮，未来目标是静的，其余链到主对话）；`decideCount`（“需要你决定”只数本目标的卡）。
  - 需要你决定：目标行点一下筛选；`linkGoalId`（去别页的链接带导航选中的目标，因为本页 `goalId` 是筛选）。
  - 执行链：秘书线链到主对话。
  - 成员：目标行是静的；`lineName`（行名执行者前缀 + 模块）、`cardRows`（线卡第五行“建它的”）。
  - 已完成的目标（导航列表 `phase === 'COMPLETED'`）在交付页、成员页以外是去交付页的链接，title“查看这个目标的交付”（裁定 18）。
  - 线卡统一用 view-model `railCardOf` 的四行（负责、正在做或原因、最近一步、叫醒）；行上的词是两段词 `railWord`；状态字颜色 `lineTxOf` 按 `NavLine.attention` 的码判断，不比中文词。
- `queries.ts`：导航读 `readNav`（翻页的读最多 1000 页）、`useNav`/`useNavData`（每页每个目标一个组合查询，左栏、目标栏、自治档菜单共用）、`useArchivedLines`（已归档，只在展开时读）、`scopeOfGoal`（按目标找工作区，设置页、目标页也用）。
- `RailContainer.tsx`：连上数据。项目名读 bootstrap（导航读选中的工作区的名字，没有就第一个，裁定 11）；“设置”带这一页的查询和 `from`；读到之前只画项目名和底栏。`navGoalId`：导航读用的目标，不给时就是 `goalId`（需要你决定页的 `goalId` 是筛选，看全部目标时为空，导航照旧按地址的 `goal` 读那个工作区，决定 121-178）。
- `Rail.tsx`、`RailInbox`、`RailGoals`、`RailLines`、`RailLineRow`、`RailFoot`、`RailTarget`。`RailLines` 两种样子：`list`（名字后面跟词，主对话、计划、需要你决定、交付）和 `twoLine`（词在名字下面，成员、执行链；两行行的规则在 `shared.css`）。悬停卡一次只开一张，由 `FloatingCard` 放在 `.rail` 里、和行一样宽；`defaultUp` 只是先开的那一边，放不下就翻过去。
- 目标行的名字是短标题（`goalTitleOf`：“完成标准：”之前那段），用 `InlineText` 画（行内代码和粗体照画）；点了在本页做事的行，原生悬停照旧是状态加目标全文（`NavGoal.tip`，决定 121-178 R3）。当前目标那一行下面只剩它自己的设置行（“已暂停，可继续”这类），不再列请知悉原文、不露 id（决定 121-178 第 4 包）。
- 决定 121-178 第 5 包：收件两行行首是需要你决定的 `decide`（菱形，有数时暖色）和请知悉的 `notice`（铃，一直灰），目标、工作线的分组名前是边条上同一个图标。目标行有要你决定的卡时数字暖色（`.row-meta.is-warm`，悬停“需要你决定：n”），只认 `RailGoalRow.waits`（`goal.n > 0`，已知有卡）；队列读不全时“至少 n / 暂时读不到”画灰（问题表 C2）。`RailStrip` 的角标只数要你处理的和新的：需要你决定（要决定的卡，暖）、请知悉（没读的，灰）、目标（`waits` 的目标数，暖）、工作线（`attention` 是 decide 的线，已归档不算，暖）；没有就不画；总数写在提示条里（“目标：3 个，2 个有要你决定的事。点一下展开左栏”），读屏名写清数的是什么。边条每颗图标包 `Tip`。底栏和边条最下面有 ? 按钮（`HelpButton`，§22）。

**以哪份为准**：线卡以 `railCardOf` 为准（最新，带“叫醒”）；目标行用 `aria-current`（不用需要你决定旧页的 `aria-pressed`），不带“目标 n ·”前缀（左边已有序号列，lead 定）；工作线也列秘书的线。项目菜单（第 11 批）这次不做，切换之后在新写法上做。

**测试**：`tests/web/components/S1-rail.test.tsx`（含左栏已完成目标去交付页）；`rail-centre.test.tsx`（边条角标只数要你处理的、提示条写总数；队列读不全时只暖有卡的目标）；各页的左栏测试（执行链 E3C-02/03/05/06、成员 R01–R03、需要你决定 D01/D03/D04/D06 等）。

## 3. 页头：CenterHead、PageBar 和页头上的小件

**做成的样子**：
- `CenterHead`：中栏的 `header.head`，标题、几段浅色副标题（可带 title），后面放页面自己的控件。决定 121-178 加了：
  - `titleNode`：标题是目标名时画什么（`InlineText`，行内代码和粗体照画）；`title` 照旧是悬停的字串（去掉记号的目标名）。
  - `gives`：放不下时谁先缩（规则 1，一行只缩一处）。默认 `title`：目标名带省略号，浅字不缩；`subs`（需要你决定页、执行链：标题是页名或线名）浅字先缩、后面的先让，浅字缩没了标题最后缩。按钮、菜单、页签一律不缩。
  - `secondary`：次要控件（自治档、`<span className="sp" />`、页签、显示档、清除筛选），中栏宽时原样画在页头里；`more`：同样的选择写成“…”菜单的行（`MoreMenu` 的 `MoreGroup`）。中栏（`.main` 是查询容器）窄于 32rem 时藏起 `secondary`、露出“…”（规则 4）。`children` 是始终在外面的（返回工作台、右栏开关）。
  - 标题先缩的页头在中栏窄于 33.75rem、28.75rem 时依次不画浅字（原来只有计划页有，`center-head.css`）。
- `PageBar` 和 `BackLink`：没有左栏的页的页条。四种 `variant`：`tm`（任务图）、`ov`（架构图）、`gx`（目标）、`st`（设置）。“返回工作台”的类名和 title 按页（任务图和目标“回到工作台主画面”，设置“回到点进来之前的页面（Esc）”，架构图没有 title）。目标名由页面读真数据传进来（裁定 11；架构图旧页写死的目标名改了），被截时悬停看全文。任务图、架构图的主题按钮由 `PageBar` 画在页条尾巴上，只在它们不在对话旁边（放大、整页）时画；在对话旁边时只有左栏底栏那一个（决定 121-178 第 5 包，地图工具条上重复的主题开关去掉）。目标页、设置页照旧自己放 `ThemeToggle`。
- `ConvTabs`（对话 / 轨迹，用 `Tabs`；计划、成员、执行链用）。主对话和交付页轨迹没接通（裁定 9），只用 `Tabs` 画一个“对话”页签。`convMoreGroup` 是同样两项写成页头“…”的行。
- `DensityMenu`：简洁 / 标准 / 详细 / 完全展开（用 `Menu`），给了 `hints`（执行链）每项多一句说明。`densityMoreGroup` 是同样四档写成页头“…”的行。按钮前是 `eye` 图标，悬停“显示档位：…”（自治档菜单同样加 `gauge`，决定 121-178 第 5 包：只显示取值的菜单图文并排）。
- `ThemeToggle`、`PanelToggle`（用 `usePanel`，只能放在 `AppShell` 里）。

**行为**：菜单选一项就关，Esc 也关、焦点回按钮；点菜单外面不关（旧板没有，lead 定照旧）。页头的“…”行做原控件的事；写的行（自治档）成功才关菜单，失败留着菜单和那一句失败的字。

**测试**：`tests/web/components/S1-head.test.tsx`、`small-parts.test.tsx`、`tests/web/pages/head-more.test.tsx`（主对话、计划、需要你决定的“…”行）、`tests/e2e/frame.e2e.test.ts`（长目标名在 1024×600、1440×900、2560×1440 下页头的每颗控件点得到）。

## 4. 目标栏：GoalBar、AutonomyMenu 和三张确认卡

**做成的样子**：
- `GoalBar/`：`GoalBar` 展示组件（状态方块和词、原因（悬停看全文；栏宽 30rem 以下原因整段藏起，词和原因都在状态的悬停里，决定 121-178）、“需要你决定 n”、进度（已取消、被替代的任务不算，和任务图一致）、控制按钮；`variant: 'task'` 是执行链的任务栏：任务状态、跳到最新、我来处理、继续）；`GoalConfirms.tsx` 三张卡：`GoalCancelConfirm`（列出会停下的执行）、`AcceptPartialConfirm`（要填理由）、`RequeueCopyConfirm`（复制成新目标，勾要带过去的干预），都用 `ConfirmCard`；`goal-bar-view.ts` 的 `goalBarFactsOf`；`actions.ts` 的写（`useGoalControls`、`useAcceptPartial`、`useGoalAutonomy`、`useRequeueCopy`，每个写都钉显示的那次读里的两个版本）；`GoalBarContainer` 连上数据（和左栏共用导航读，三张卡的开合和焦点，控制回执交给页面 `onReport`，卡开合告诉页面 `onCardChange`）。决定 121-178 第二批：“需要你决定 n”前面是左栏同一个 `decide` 图标（暖色，问题表 C3）；主对话的 n 是 view-model 的 `cardCountOf`，并掉的卡也数，和左栏同数（对核查的裁定 B2）；页面没有在显示的目标（`nav.hasGoal` 为假）时整条不画，不写“状态未读 0/0 已满足”，由页面的空状态顶上（W8）。
- `AutonomyMenu/`：主对话页头的自治档菜单。`AutonomyMenu` 展示；`useAutonomyMenu(page, goalId, lock)`（`useAutonomyMenu.ts`）连上数据，给菜单的 props 和 `pick`；`autonomyMoreGroup` 把两档写成页头“…”的行，失败的字同一句。主对话页头自己画 `AutonomyMenu`，没有另包一层容器（`AutonomyMenuContainer` 已删，决定 121-178 W1）。计划页目标卡的草稿用展示组件。

**以哪份为准**：主对话那份最新最全（按钮忙态、“接受现有结果”“重试恢复”、原因悬停全文）。页面差别用 props：主对话有“接受现有结果”“重试恢复”，目标完成后有“查看交付”（裁定 18）；交付页的按钮说明是补做任务的话；计划页不给“接受现有结果”。

**行为**：断流、重读失败的字不再写在原因位，只由中栏顶的 `ConnectionNote` 说（裁定 10，lead 主路合并时定）。写在途的按钮 `is-off` 加 `aria-disabled`，点了不动；一次只发一个控制。失败的字画在栏上。已取消的目标不能改档；页面给的 `lock` 让两项都灰并说明原因；写失败菜单不关、显示失败字；换目标时菜单和失败字都收起。回调要稳定：交付页曾因每次重画都新建 `onCardChange` 回调出现重画死循环，页面要用 `useCallback` 包住。

**测试**：`tests/web/components/S1-goal-bar.test.tsx`（含 E3U-4b ①–⑧、E35-6 6.1 改成钉“不重复”）；自治档菜单的 GAPA2 T1、T3 在主对话页上测（`tests/web/pages/main.test.tsx`）；进度的数法 `tests/web/view-model/goal-progress-pure.test.ts`。

## 5. 线视图：LineView

**做成的样子**（`components/LineView/`）：只有一个线视图（裁定 13），以主对话 = 计划那份为准；主对话、计划、需要你决定、成员都用它，执行链用它的写 hook。DOM、类名、aria、文字照主对话旧模板，样式全在 kit.css §19。
- `LineView.tsx` 展示组件（管悬停卡、确认卡、问一问还是直接干预、哪个 Run 块展开、直接干预的回执、信息块收没收）；`LineHead`、`LineFacts`、`LineControls`、`LineRecord`、`LineComposer`。
- 信息块（`.lv-mh`）最多占中栏 40%、内部滚，记录至少留 7.5rem；块尾一颗“收起工作线信息 / 展开工作线信息”，收起时只留状态 · 任务 · 尝试一行（不带键名），只有任务名缩、带省略号，悬停是“全名 · 点了做什么”（没有说明时只写全名）。没点过时，窗口 760px 高或更矮就收着（决定 121-178，occ-09）。
- `line-view.ts` 纯规则（页头、事实、控制、横幅、记录的行、Run 行的头、悬停卡的字、脚注、取消卡的句子）。
- `LineViewContainer.tsx`：按地址里的线（`lineKey`，裁定 4）读写；左栏里已经没有这条线就什么都不画（页面回到默认显示）。
- `queries.ts` 的 `useLineRead`：一次读一个路由，互不依赖的并行；消息正文读到一次不再重读（裁定 7）；整块读齐之前、分叉的线、读失败时只画左栏那一行（SPEC-6）；读齐过一次之后，后来的读没回来时照旧显示上一次的。
- `actions.ts` 的 `useLineActions`：暂停 / 继续 / 取消、暂停中断的任务的继续（`tasks/requeue`）、重新入队（理由可换，执行链是“人工重新入队”）、我来处理和放开、问一问、直接干预。目标可以是整条线，也可以是执行链任务条要的几项（`LineWriteTarget`）。失败的字写在输入框脚注，下一次写入时清掉（SPEC-9）。

**成员页的槽**（都是可选的，别的页不给就和原来一样）：`headExtra`、`body`、`recordTop`、`factCards`、`leadFacts`（“职责”“负责范围”）、`dockSlot`、`extraActions`、`notes`；`pageTo` 的一项给 `''` 时不画“整页查看”。成员页没用容器，用 `useLineRead`、`useLineActions`、`LineRunReaderContext` 自己组装，好让本页的写和线视图的控制共用一个脚注和“写入中”（待定，见 §E）。

**行为**：记录按真实时刻排序，不按显示的 `MM-DD HH:mm`（成员页规格 Q13，改在 view-model 的 `lvRecordOf`/`recordItemsOf`）。线视图的输入框不带主草稿的引用（SPEC-18）。消息按发件人画（view-model `member.ts` 的 `messageVoiceOf`，主对话线视图和成员页共用，决定 121-178 W6）：
- 你（`host` 发、`actor` 是人）发给这条线的：气泡，原文照旧，投递轨迹写“直接干预”。
- 智能体（`work_run`、`secretary_round`、`query_run`）发来的：`AgentProse`，正文按 Markdown 画，抬头“来自 X 的消息 · 要回复 / 不用回复 · 会叫醒 / 不叫醒”，时间悬停才显。
- 平台（`host` 发、`actor` 不是人）发的：安静的“对话”行，缩短的 id、路径、时间用 `TextParts`（悬停全值），整行悬停是原文；正文读不到（空）时照旧写“对话回合”。

比线自己状态的三处中文词这次不改（lead 定）。

**不搬的**：示例模式的本地模拟、示例里的引用气泡、“填入示例”（裁定 5）；参与者页、`sessions/facts` 线视图不读（裁定 7）。

**测试**：`tests/web/components/LineView.test.tsx`（控制类的 R09–R17、E3M-11/15/16 S1–S5 等）；页面里的线视图测试。

## 6. Run 步骤块：RunBlock、RunSteps

**做成的样子**（`components/RunBlock/`）：
- `RunBlock`：线视图记录里的 Run 块（头按钮、展开后的步骤、“再看 50 步”、“看原始记录”和计数说明）。只有一句话的回答（还没开始、没进入执行、读不到、读失败）整块就是这句话，没有箭头、点了不展开。
- `RunSteps`：步骤行（图标、动词、对象（只有“读取”的路径是按钮，点了在右栏打开）、meta 或 `+a −d`、停止和停止失败的字、细节（完全展开才画；思考和消息的细节是智能体写的字，按 `Markdown` 画，命令的照原文，决定 121-178 R2））。
- `run-steps.ts`：显示档（`densityFlags`：简洁不画思考，完全展开画细节，详细和完全展开默认展开）、每步的行、后读到的页按位置并进来、正在跑的命令。
- `useRunSteps`：一个 Run 块自己读步骤：先读第一页；活的 Run 在块开着时每 5 秒重读，最早在跑的一步在第一页之后时从它前一个位置读尾部；“再看 50 步”接着最后一页往后读；已结束的读一次就不再重读（裁定 7）。活的时候还读 `executions/running-commands`。

**以哪份为准**：主对话 = 计划那份 `lvSteps`（读取的路径可点、长命令的“停止”、“正在跑，已 n 分钟”）。成员、执行链、需要你决定、交付的旧版少这些，统一用新的（执行链因此有了“停止”）。

**各页**：主对话、计划每轮的 Run 块外形不同（`div` 里一个 `.run` 按钮），由页面自己画，里面用 `RunSteps` 和 `useRunSteps`；执行链的过程组也用 `useRunSteps`，行是它自己的一行一步按钮。

**测试**：`tests/web/components/RunBlock.test.tsx`（含活 Run 从 `runningFrom − 1` 续读、长命令的分钟数）、`tests/web/view-model/E3U-run-steps-text.test.ts`。

## 7. 悬停信息卡：HoverCard

**做成的样子**（`components/HoverCard/`）：`HoverCard` 画名字前的方块或点（`lead`）、状态字和原因（`state`）、键值行（`rows`，`clamp2` 是两行截断）、带方块的小列表和“还有 n 个”（`items`）、提示行（`hint`）。`role="tooltip"`，不接指针，出现的短延时是 CSS 动画。`useHoverCard`：一组行里开着哪张卡；鼠标进出和键盘聚焦失焦一样开关；`bind(id, 默认朝上)` 的“朝上”只是卡先开的那一边。

**位置交给 Floating UI**（`@floating-ui/react-dom` 2.1.9，决定 121-178 规则 5）：`FloatingCard` 在卡原来的位置画一个看不见的锚点 `.hc-at`（`at` 是被悬停的东西在定位框里的框，13px 设计稿的 px，按字号换算；不给就是整个定位框；第 3 包加了 `anchor`：被悬停的元素由用的地方拿着时直接给它，不画锚点，轨道的条、日历的格是这样），卡本身 `fixed`，开 offset、flip、shift、size（间距和贴边留白是 `HoverCard/float.ts` 的 `FLOAT_GAP` 6、`FLOAT_EDGE` 8，提示条 `Tip` 引同一份，问题表 C11）。`role` 默认 `tooltip`；图例弹层给 `dialog` 和名字 `label`：
- 先开在 `side`（下方、上方、下方靠右、右侧），放不下按顺序换一边，不盖住被悬停的东西；
- 推回 `within` 指的框里（离锚点最近的窗格 `.pane`、画布、左栏 `.rail`；不给就是页面），所以 `.dg-scroll` 这类滚动框和画布的裁切管不到它；
- 卡宽照 CSS 的 17rem（左栏的卡 `fit`，和行一样宽）；高度按那一边的空间封顶，放不下的裁掉（`.hcard` 是 `overflow: hidden`，卡不接指针、滚不了）；
- 滚动、窗口变化时跟着走。

三种位置都经它：`rail`（左栏的行下方，`up` 时先开在上方，在左栏里）、`map`（节点的框 `box`、`side` 下方或右侧、`within` 窗格或画布）、`anchor`（线视图的事实、控制、发送方式行，`side` 下方 / 下方靠右 / 上方；成员页右栏的组头，下方）。各处原来手写的翻转和量可见范围都删了。

**只画已经读到的数据，不为它另读。** 行上不再写 `title`，卡就是提示。

**各页**：任务图页用自己的 `TmCard`（状态行和提示行总是画，lead 收）：DAG 的节点、未排定、连线和大纲的卡给 `at`，轨道的条和日历的格给 `anchor`（`Track` 记着被悬停的元素），都由 `FloatingCard` 放在画布 `.tm-canvas` 里，不被滚动框裁、不压条（决定 121-178 第 3 包，原来按百分比给 `style` 的那套删了）。地图上的卡的字在 `MapThumb/map-card.ts`（§12）。

**测试**：`tests/web/components/HoverCard.test.tsx`；几何在 `tests/e2e/floating.e2e.test.ts`（DAG 节点头尾、左栏最下一条线：卡在框里、不压被悬停的东西、不滚）。

## 8. 就地确认卡：ConfirmCard

**做成的样子**（`components/ConfirmCard/`）：`ConfirmCard`（`role="alertdialog"`）：标题、每行一句、中间的 `children`（理由框、勾选、错误行），底下“不取消”（打开时拿焦点）和确认按钮（`busy` 时 `.is-off`、点了不动）。卡里按 Esc 等于“不取消”，什么都不发；`escape={false}` 时 Esc 不做事（成员页“归档部分完成”的恢复卡只能点“不归档了”，写入中的卡也不关）。只在打开时画。`useConfirmFocus`：`openerRef` 挂在打开卡的控件上，`opened(event)` 在打开时调；“不取消”和 Esc 把焦点还给打开者，打开者这时不在页面上或正在写入而禁用，就等它重新画出来、能用时再还。确认、或者卡因为别的原因消失，不动焦点。不做焦点陷阱。

**以哪份为准**：焦点规则以任务图页那份为准（重绘后也能把焦点还回去，裁定 12）。规则来源 121-127。

**用在**：取消目标、接受现有结果、重新入队复制（目标栏）、取消这次执行（线视图、执行链任务条、任务图）、任务图的处置和放开同模块门、成员页的认定、归档、换手、恢复卡、架构图的提交。设置页的行内确认（`.rl-edit`）不是这个卡。

**测试**：`tests/web/components/ConfirmCard.test.tsx`。

## 9. 对话小件：SysLine、UserBubble、QuoteRef、AgentProse、AttemptSep、DayLine、FoldRow

**做成的样子**（`components/Conversation/`）：
- `SysLine`：安静的系统行；前面可以是图标或方块；`after` 放读失败的“重试”；给了 `time` 才有右端时间；`lv-note` 是线视图的横幅；`onClick` 让整行可点（“还有更早的对话”）。
- `UserBubble`：你的话，引用画在字前面，时间悬停才显；“交给 秘书 n”给了 `onGo` 是按钮（打开那条秘书线），没给是一行字。
- `QuoteRef`：气泡里的一条文件引用（路径、行、草稿快照；带原文的点了展开原文）。
- `AgentProse`：智能体的回答，可带是谁说的、时间（`time`，跟在“是谁说的”后面，悬停才显）。先过 view-model 的 `structuredOf`：正文画 `Markdown`，计划回答、检查报告和别的 JSON 画 `StructuredOutput`（§16，决定 121-178 R1、R2）。主对话、计划、交付、目标页的回答，线视图里智能体的消息和回复，成员页的问一问答复和旧记录，需要你决定页问秘书的回答都用它。
- `AttemptSep`、`DayLine`：尝试之间的分隔线、线视图里的日期行。
- `FoldRow`：卡、请知悉、读不到的来源折成的一行（请知悉的平台句子用 `TextParts`，缩短的 id、路径、时间悬停看全值）；展开出小卡（详情和动作，写的时候动作都不能点，失败的字跟在后面；事实的命令用 `Code`）；卡已经不在卡位里时“打开”灰着、写原因。开合由页面管。行首图标：卡（等你决定、已答、已关闭、读不到）是 `decide`，请知悉是 `notice`；等你决定的那一行（`opens` 是卡）图标和“要你决定”三个字暖色、500 字重（`.is-waits`、`.fold-mark`），后面是卡的名字，卡没有名字时只写“要你决定”；请知悉、已答、已关闭照旧灰（决定 121-178 第 5 包，WI-4）。
- `useStickToBottom(content, start)`：裁定 16 的滚动：开页滚到底；人在底部（差 24px 以内）时新消息跟着滚；往上翻了就不动；`start` 变了（换目标、换线）当新开一页。
- `conversation.css`：气泡引用的 `.bq*`（原来只在主对话的板内样式里，别的页的引用没有样式，这次挪进组件，几页一样）和折叠行的两条。

**测试**：`tests/web/components/Conversation.test.tsx`。

## 10. 输入框：Composer、ModeSwitch

**做成的样子**：
- `Composer/`：`Composer` 从上到下是线视图的发送方式（`modeRow`）、发给谁（`to`）、关于哪张卡（`reference`）、引用到草稿的文件（`quotes`）、隐藏的标签和文本框、底行（`notes` 每句一个；`alert` 是目标页的发送失败，`role=alert`；最后是圆的发送按钮）。草稿由页面持有（跨“打开线 / 回主对话”要保留），这里只收 `draft`、`onDraft`。发送按钮 `off` 时变淡、`aria-disabled`、点了不发。`ComposerParts.tsx`：`ComposerRef`、`ComposerTo`、`ComposerQuote`，× 的名字由页面给。`submit.ts` 的 `useSubmitRequest`：直接问秘书的发送（主对话、目标页）：一次 `requests/submit`（接着改方案的请求不带目标），再读一次 `requests/read` 取最新的回答；只认 `queued`，读不到回答不算失败（第二批合并时从主对话挪来，lead 12-01 第 7 条）。
- `ModeSwitch/`：盒形切换（`role="radiogroup"`）：线视图输入框的“问一问（只读）/ 直接干预”和设置页的“自动 / 出卡问我”“有效期”。带图标的选项是线视图的样子；`off` 的选项变淡、点了不换；`inline` 时外框是 `span`。

**行为**：线视图的输入框不带引用（SPEC-18）。发送快捷键：Ctrl+Enter（Mac 上 ⌘+Enter）发送，单按 Enter 照旧换行，中文输入法组字时（`isComposing` 或键码 229）不算；和点发送一样，`off` 时不发；按了不多出一行（决定 121-178 第 5 包，重开裁定 16）。判断是 `Help/keys.ts` 的 `keyIs('send')`（§22），主输入框、问秘书、计划、交付、目标页的 `Composer` 和线视图的 `LineComposer` 都读它；发送按钮包 `Tip`，提示写“发送 Ctrl+Enter”。计划、交付、决定卡各自还有一份问秘书的写（读回答的方式不同），裁定只点了主对话和目标页，没并。

**测试**：`tests/web/components/Composer.test.tsx`。

## 11. 辅助区：AuxPanel

**做成的样子**（`components/AuxPanel/`）：右栏的内容（放在 `AppShell` 的 `aside.panel` 里）。
- `AuxPanel`（展示外壳）、`AuxTabStrip`（任务图、架构图不能关；工具页签、文件页、节点页带 ×；+ 菜单；放大 / 还原、隐藏右栏；放大时“草稿里 n 条引用”；页签不压缩名字，放不下的（滚出去或在边上被切的，滚动、变宽变窄、页签变了都重量）列在“…n”（`还有 n 个页签`），点一个就打开它，决定 121-178）、`FilesTab`（目录树，每个目录先显示 100 个）、`FilePage`（查看 / 编辑、点行号选行、Shift 选一段、引用到草稿、保存、磁盘改过时的冲突条）、`CommandsTab` / `CommandRow`（命令一行省略，悬停看全文）、`DiffTab`。
- `views.ts` 纯规则（页签名，同名文件用最短的不同上级目录区分；+ 菜单；文件树、Diff、命令行的显示）。
- `useAuxState`：右栏自己的状态，由页面持有（开着哪些页签、当前页签、展开的目录、Diff 选中、比较、文件草稿和保存状态、Diff 只看哪些文件 `diffOnly`、节点页 `openNodePage`）。`keepPage(页, 在不在, 切不切)`：页面跟着自己的状态加减一个节点页类的页签（决定卡的“详情”，§14）；去掉时它所在窗格的当前页签也清掉，再加回来不会自己跳到前面。

决定 121-178 第二批改的页签条和窗格：
- 每个页签是图标加名字（`tabIconOf`：任务图、架构图、文件、Diff、命令、文件页各自的图标，节点页和决定卡的“详情”是 `node`）；右边条收起的窗格也用它。窗格（查询容器 `pane`）窄于 28rem 时，没打开的页签只留图标，名字在提示条和 `aria-label` 里（裁定 P5b ②）。页签按钮带 `aria-label={名字}`，提示和名字相同时不挂说明，读屏不念两遍（问题表 C12）。
- 放不下的页签（`useHiddenTabs`：滚出去的、在边上被切的、压在当前页签下面的）带 `data-hidden`，列在“…n”里，自己 `visibility: hidden`，看不见也 Tab 不到（问题表 D2）。开着的页签不算：它永远画出来，比条宽时自己收窄（`max-width: 100%`），名字省略，× 留着（小修 R-1）。
- `AuxPanelContainer` 收 `yieldTo`：大窗格开着的那张图（主对话给）在窗格区让开，当前页签正是它时先显示下一个页签（`shownIn`），人在页签条上点它才照常显示（决定 121-178 第 3 包）。右边条的图标和名字也用 `shownIn`（问题表 A8+D3）。
- `Panes/panes.css`：窗格页签里的详情页（`.pane > .detail.is-page > *`：决定卡的详情、节点页）各段最宽是正文宽度 `--read-w`，地图下的节点详情和地图侧栏不受影响；不做两列（问题表 D4）。
- `queries.ts`：`files/list` + `files/uncommitted`（前 100 个）、`files/read`（文件页和 Diff 两侧）、`verification/installed-checks`、`commands/read`；`actions.ts`：`files/save`（`source_stale` 画冲突条并先重读项目）、`commands/start`、`commands/stop`。
- `AuxPanelContainer`：只读当前页签要的；右栏收起时不读；命令页的句柄按行键记在本页。

**怎么用**：页面持有 `useAuxState()`（目标页传 `'arch'` 让默认页签是架构图），把地图（`map`）和节点详情（`detail`）组好传进来，再传 `quotes`（页面输入框的引用；没有输入框可引用的页（需要你决定）传 `null`，文件页就不画“引用到草稿”，lead 定）。

**以哪份为准**：文件页以计划 = 交付那份为准（保存失败字、“仍然保存”忙态、读失败说明、引用按钮的忙态和说明）；命令行合并主对话的运行提示和目标页的忙态、失败字；Diff 五份相同；节点详情见 §12。

**不在这里**：右栏的轨道（数据模式下没接通，裁定 9 不画）；交付页文件树的“新增”标记（只在示例里有）。

**测试**：`tests/web/components/AuxPanel.test.tsx`、`tests/web/view-model/P3-diff-pure.test.ts`、`P4C-commands-pure.test.ts`；窗格让开和右边条在 `tests/web/pages/big-pane.test.tsx`；“…n”、半截页签、开着的页签、详情页限宽在 `tests/e2e/detail.e2e.test.ts`、`shrink.e2e.test.ts`。

## 12. 地图

**布局纯函数**（`src/web/maps/`，阶段 A 的地图布局包）：右栏方格树缩略、大纲、当前工作、查找定位的计算，原来各板各抄一份的合成一份有类型的纯 TypeScript（`state.ts`、`tree.ts`、`rows.ts`、`flat-tree.ts`、`flat-outline.ts`、`focus-tree.ts`、`positions.ts`、`squares.ts`、`rest-line.ts`、`thumb.ts`）。每个函数取的是哪份、补了什么、丢了什么，写在 `src/web/maps/README.md`；测试里的期望值是旧函数在同样输入上算出来的（`tests/web/maps/S2A-*.test.ts`）。lead 定：全取消的组 `s-cancelled`；空组 `s-none`（任务图页要旧样子 `s-empty` 在页里自己写）；架构树里和模块同 id 的文件在 view-model 修掉（旧右栏会死循环）。

只有一页用的布局也放在 `maps/`：任务图整页的 `dag.ts`、`track.ts`、`calendar.ts`、`time.ts`；架构图整页的 `arch-repo.ts`、`arch-layout.ts`。

决定 121-178 改的：悬停卡的位置不再由布局算（`cardPos`、`thumbCardPlace` 换成锚点框 `cardBox`、`thumbCardAt`，卡由 `FloatingCard` 放，§7）；`arch-layout.ts` 的项目层只为项目有的分组排行（多数项目没有“业务”），一个模块都没有时横向从 0 起算，出来的数都是有限数（规则 6）；千分位 `fmtCount` 挪进 `view-model/text.ts`，只留这一个。

第二批（第 3 包）改的：
- `tree.ts` 的 `crumbNameOf`：路径、悬停卡的“归属”、返工行里目标写“目标 n”（没有序号时写名字），全名在悬停；`map-card.ts`、任务图、计划、交付共用这一处。
- `dag.ts`：名字截断宽由页面按画布宽给（任务图页的 `nameCap`，见 [pages/tasks.md](pages/tasks.md)）；同一节点有两条以上进线时，在它上方 11 处并成一段再进去（`BUNDLE`）。
- `arch-layout.ts`、`arch-repo.ts`：项目层不再按本平台的路径猜“外层 / 核心模块 / 共享”，模块按引用最长路径分层，没有引用的支撑目录一行“支撑”，不画分组框（M3）；边的种类只剩无、顺、逆。没有数的连线字是空的，不放标签（问题表 A10）。
- `thumb.ts`：树上方那行不再写“依赖在大窗格里看”这类读法，读法进图例。

**组件**：
- `MapToolbar`：树 / 大纲（`Seg`）、查找（页面传进来）、语义联系（架构图）、图例、在大窗格里打开（原来的“整页查看”，放大图标 `maximize`，不带 ↗）。轨道不画（裁定 9）。窗格（`.pane` 是查询容器 `pane`）窄于 26rem 时，语义联系、图例、在大窗格里打开收进“…”（`MoreMenu`，按钮“更多工具”，菜单“地图工具”；语义联系、图例是 `menuitemcheckbox`），查找框至少 6rem（决定 121-178 规则 4）。`legend` 可以不给：没有图时不画“图例”，任务图也不给“在大窗格里打开”（问题表 D8）；大窗格开着同一张图时页面不给“在大窗格里打开”“完整架构图”（第 3 包）。
- `MapSearch` / `MapSearchResults`：查找框（`SearchField`）加“清除查找”，Enter 去第一个结果；结果最多 6 行和“其余 n 个在图里保持高亮”。没有 `onGo` 的行是只有字的行（`.qrow.is-plain`）。`conflictRows(files, onMap)`：冲突卡的重叠文件给查找框旁的说明“两个目标都要改 n 个文件”（图上少了再加“，图上找到 m 个”）和图外文件的行（“不在架构图里”），主对话右栏和需要你决定页共用（问题表 A4）；说明截了有悬停全文（小修 F2）。
- `MapThumb`、`TreeRow`、`usePanZoom`：树上方那行字和“回到起点”、可拖的视口、行、依赖连线、语义弧、悬停卡（页面给）。根行的名字（目标或项目）用 `InlineText` 画，行内代码和粗体照画。拖动只认主键、树比视口大时才拖；移动满 5px 才捕获指针；Shift + 滚轮横向。
- `MapThumb/map-card.ts`：地图上的字和叠加物，以主对话 = 需要你决定的数据模式为准：状态字、组的计数行（没有任务的组写“0/0 已满足”）、悬停卡（任务卡归属后接 `graph/hover` 的模块名；“负责”在没有真负责人的页不画，`owner` 参数；锚点框是 `maps/thumb.ts` 的 `thumbCardAt`，卡开在节点下方、放不下翻到上方，留在窗格里）、依赖连线、点和固定（组先展开、再选中、再收起；最多固定 3 个）。`useMapNodes`（主对话右栏两张图的悬停、固定、层级、选中）、`useTaskModules`（`graph/hover` 的模块名）。
- `MapLegend`（决定 121-178 第 3 包，M8–M10）：图上常驻的字只留状态、要处理的事和动作提示，怎么读、怎么操作进标题栏“图例”按钮打开的浮层。一个壳，参数 `body`、`within`、`under?`、`onClose`。浮层是 `FloatingCard`（`role="dialog"`、名“图例”），挂在按钮那一行下面，在 `within`（窗格或整页）里放下；整页和大窗格的两张图给 `under`（任务图各视图的工具行、架构图的标题区），浮层挂在那一行下面、盖在图上，不盖“回到当前”和侧栏头的“收起侧栏”（问题表 D9）。不模态，图照常能点。关上：右上“关闭图例”、再点开关、Esc；Esc 只认这张图所在区域（`within` 那一块）里的和焦点在 body 上的，跳过别处处理过的（`defaultPrevented`）和输入法组字（小修 F1）。挂上时记住当时有焦点的元素，自己关上时还回去；那个元素已经不在（从“…”菜单打开的）就不动（问题表 E6+E8）。上半是方格和线的样子（`LegendBody.states`、`rows`），下半“怎么读”默认收起（`read`），只列这一层有的。内容由用的地方给：右栏两张缩略图 `thumbLegendOf(map, workScope)`，任务图整页 `pages/TaskMap/legend.tsx`，架构图整页 `pages/ArchOverview/legend.tsx`，计划、交付、目标页各自的；样子的小件（`squares`、`HOLLOW_ROW`、`SHADES_ROW` 和读法句子）在这里共用。
- `Crumbs`（每层是回到那一层的按钮，可带 `className` 和每项 `aria`）、`ScopeSwitch`（当前工作 / 全部、说明、“完整架构图”链接；`workTitle` 换悬停说明）。`ScopeSwitch` 的 `workNoteOf(work, onMap)`：“正在处理 n 个文件，在 m 个模块”的数取 `architecture/work-scope` 的 `counts`，和架构图页同一个数；读到的文件里树上没有的另写“其中 k 个不在架构图里”；主对话右栏和需要你决定页共用（问题表 A5）；说明截了有悬停全文（小修 F2）。

**节点详情**（`components/NodeDetail/`，地图补齐包收成一份）：
- `NodeDetail`：`section.detail`，以主对话 = 需要你决定 = 交付那份为准（已固定列表和标记、关系里的行、页面自己的动作）。`page` 为真是节点页；`agent`、`sem` 给 null 就不画那一行，`agent` 也可以不给（没有真负责人的页）；`notes`、`sections`、`children` 给任务图页放它多出来的块。决定 121-178 第 3 包改成摘要在前（M10）：
  - 标题 `InlineText wrap` 写全；状态行下面一行负责的 Agent（有才画）和关键数（关系前几组的个数、页面给的 `facts`，任务图是“计划要改 n 个文件”）。
  - 路径 `crumbs` 写短名（目标“目标 n”，全名在悬停）；目标节点有“目标原文”（`goalText`：目标全文第一次完整显示，Markdown）；目标原文、语义套 `Fold`，先露两行（§16）。
  - 关系（默认开）、返工、页面给的 `sections`（任务图的架构、参与）是带个数的折叠段（`details`），换节点开合不变。关系的说明句（“无”“另有 n 个任务也改这些文件”这类）走 `text`，画成一行 `.d-line`，不进数（问题表 A2）；“关系 n”只数和摘要行同一来源的组（依赖、后续、重叠、任务）的条目，“正在跑”“处置”这类一行一件的事不进数（小修 F4）；“返工 n”数它列出的东西：任务节点的轮次，目标、阶段、批次里返工过的任务（收尾 K-M1）。
  - `fold`：地图下的详情头上多一颗“收起详情 / 展开详情”，收起只画头一行（主对话、需要你决定页，§20 的 `DetailUnder`）；头上两颗按钮的间距用 `~` 选择器，开着的提示条是按钮的下一个兄弟（问题表 E1）。
  - 侧栏窄于 22rem 时标签在值上面（`.detail` 是查询容器）。
- `detailFileOf`：详情里一个路径怎么画（文件开文件页，目录在“文件”里展开，改过的多一个“看 Diff”）。
- `read.ts`：任务详情的读只留一份：`readNodeDetail` 读 `graph/detail` 的 summary，再并行读参与和风险各最多 10 页，按各自工作区读未提交行数（最多 100 个），要起名时读架构目录，再读处置所在计划的采纳时刻；`useNodeDetail` 是右栏用的（只在选中一个任务时读，读失败就只显示树上的详情，N12）。任务图、主对话、需要你决定、计划、交付都用它。
- `node-views.ts`：树上的详情（任务的依赖、后续、计划要改的文件；组列阶段或任务，最多 8 个；架构节点的任务、依赖、路径），读回来的叠上去。导出 `crumbRow(tree, id, go)`：节点详情的路径一行（`crumbNameOf` 的短名、悬停全名），主对话、需要你决定、交付、计划、目标页的详情都用它（问题表 A7）。
- `MapNodeDetail`：右栏地图下面和节点页的详情（主对话、需要你决定）：页面自己的第一个动作（主对话“在对话里问”，需要你决定“打开决定卡”）、“打开文件”、“进入这一层”、“新标签打开”、“固定 / 取消固定”；`fold` 照传给 `NodeDetail`。主对话的节点页给目标传 `objective`，有“目标原文”。

架构图整页的节点详情内容不同（引用数、连线箭头等），留在那页（lead 定）。计划页把读到的详情摆成 props 的那一步也留在页内。

**测试**：`tests/web/maps/S2A-layout.test.ts`、`S2A-thumb.test.ts`、`S2A-tree.test.ts`、`S5-map-parts.test.tsx`、`TM-layout.test.ts`（含汇入的线并成一段，按手算坐标）、`arch-layout.test.ts`（含没有业务行、只有一行、空项目：坐标有限、模块两两不相交；没有数的线不放标签）；窄窗格的“…”在 `tests/e2e/shrink.e2e.test.ts`；`tests/web/view-model/S5-arch-tree-ids.test.ts`（架构树根是项目名、声明的目录不当文件、计划要改的文件挂到所属模块下）；页面里的地图测试（`main-map`、`decide-map`、`TaskMap`、`ArchOverview`）；图例浮层、名字放宽、轨道卡在 `tests/e2e/map-text.e2e.test.ts`。

## 13. 页面状态：NotConnected、PageLoading、PageReadError、ConnectionNote、HostGate

**做成的样子**（`components/status/`）：
- `NotConnected`：没有令牌时整个应用只显示这一页，不读任何路由，没有示例数据（裁定 5）。
- `PageLoading`：加载中，不再画成“空”；可以带页面自己的字（设置页“正在读设置…”）。
- `PageReadError`：首读失败：码表的字加“重试”（样子同旧板 `p.empty` + `.btn-text`）。
- `ConnectionNote`：中栏顶部的横条。挑字照旧板：重读失败的码表字 > 页面太多 > 连接断开；`connectionNoteText` 是挑字的纯函数（任务图页用它写在页条原因位）。数据来自 `useStreamStatus` 和 `useRereadError`。
- `HostGate`：所有页面路由外面的一层：没令牌显示 `NotConnected`；先读 bootstrap（加载中、失败带重试），第一次读到就用它的 `changesHead` 开变化流。

**行为**：每页都有这四种状态（裁定 10）。旧板里执行链、成员、需要你决定、目标、架构图、设置都不显示断流，现在统一放在中栏顶（架构图在画布顶，设置在正文顶，任务图在页条原因位）。文字只从 `api/error-text.ts` 取（裁定 8）。

**测试**：`tests/web/status.test.tsx`；各页的状态测试。

## 14. 决定卡：DecisionCard

**做成的样子**（`components/DecisionCard/`）：主对话的卡位、计划页、交付页的卡和需要你决定页中间的卡共用一套块，页面按卡的种类给哪些块就画哪些（lead 收“由页面传各块”）。
- `DecisionCard`：卡头，然后是节点审核整块（`nodeReview`），或者标题、一行说明、选项、答复框、主对话的答复失败、详情、`children`（需要你决定的步骤表单、交付页的挑选）、待落实的话、失败的字、卡脚。窗格在旁边时，需要你决定和主对话的卡不给 `facts`，详情在窗格的“详情”页签（`CardDetail.tsx`，决定 121-178 第 4 包）；页签被 × 关掉时页面给 `reopenDetail`，详情的位置上画一颗安静的“详情”字按钮（`kind="text"`，和卡里原地展开的“详情”同一个样子，两者不会同时出现），点了重开页签（W5）。卡本身 `tabIndex=-1`，列表上按 Enter 打开时焦点交给它。卡头和卡脚之间这一段包成 `.dc-body`：停靠区限高时只有它滚，卡头和按钮留在屏上（§17，决定 121-178 规则 3）。`title` 可以是节点（请知悉卡的标题用 `TextParts`）。`placement`：`dock`（主对话、计划、交付，在输入框上面）答复框在选项前；`page`（需要你决定中间）选项在答复框前、详情叫“详情”、卡脚的动作收进 `.dc-acts`。
- 块：`DecisionCardHead`（方块、级别、路径按钮、位次、主对话才有的“全部”、下一条、稍后处理（钟 `wait`，不用 ×：卡还在队列里，决定 121-178 第 5 包）；只有路径缩，带省略号，悬停是“路径 · 点了做什么”，别的不缩、不折行）、`DecisionOptions`（单选，选中的展开“怎么做”，没有说明的不展开；冲突卡三个选项的说明是 view-model 的 `CONFLICT_HOW`，需要你决定、主对话卡位、计划页、目标页同一套；选项组的读屏名按卡给，`conflict` 时“怎么处理冲突”，默认“选一个处理办法”（W10）；Host 的选项没有推荐字段，“推荐”不画）、`AnswerBox` 和 `AnnotationBox`、`DecisionField`（带标签的文本框，步骤表单也用）、`DecisionFacts`（卡自己的“详情 / 收起详情”，打开是 `CardDetail`；需要你决定和主对话只在窗格不在旁边时给它：右栏隐藏、窗格全收起、≤960 一栏排，退回卡里原地展开；计划、交付的卡一直这样）、`CardDetail.tsx`（决定 121-178 第 4 包，3a-6：`FactValue` 画一格的值，计划页的方案事实、步骤表单的已知事实也用：字（有 `parts` 时用 `TextParts`，缩短的部分悬停看全值）、`items` 一条一行、每条按 `Markdown` 画（审阅意见、检查缺口、降标）、`md` 按 `Markdown` 画（目标全文）、`code` 用 `Code`（“会装上的检查”写检查 id，命令在下面；停止卡、失败卡“检查”一格每条没过的检查另起一行，命令用 `Code`）、文件名（悬停全路径，一个一行）、通知行的“恢复”；`CardDetail` 按 view-model 的 `cardDetailOf` 分段画：没有段的行在前，然后变化、理由、检查、审阅意见、参谋的说明、原文（`DETAIL_SECTIONS`），各段一行安静的段名，所有段的标签用 subgrid 对成一列、按最长的放宽到 8rem 为止；一段只有一行、行名就是段名时不画行名，值占两列（问题表 B13）；每一格套 `Text/Fold`（四行，§16），命令那一格不套（`Code` 自己折三行）；`CardDetailPane` 是窗格“详情”页签的页（方块、一行卡标题、全称在悬停，然后详情）；`useCardDetailTab(aux, key, quiet)` 跟着开着的卡用 `keepPage` 加减“详情”页签（`CARD_DETAIL_TAB`，提示“决定卡的详情”），卡变了就切到前面，从地图点开的卡给 `quiet`、地图留在前面；返回 `{ beside, reopen }`，页签被关掉后 `reopen` 重开它）、`DecisionFoot`（问秘书在左，次要动作和主按钮在右；五个以上把主按钮提到单独一行；`step` 时换成步骤的“返回”和确认；主按钮可挂 `ref`，确认卡取消后焦点回到它）、`NodeReviewBody`（节点审核，121-45、121-173）、`node-review.ts` 的 `nodeReviewFactsOf`（读到节点时标题是 `decide.ts` 的 `nodeDoneTitleOf`“「名字」做完了，等你审”，列表那一行同一句）。
- `seen-all.tsx`：“全部标为已读（n 条）”（决定 121-178）。单张请知悉上没有“标为已读”：Host 按位置标（`markNoticesSeen` 推进到给定位置），标不了一条。`useSeenAll(data, scope, onDone)` 给按钮的字、在途、失败字、确认卡开没开、`focus`（`openerRef` 挂在按钮上）和点击 `start`：n 是 `noticesShownOf` 数出的这一页显示的请知悉条数，写一次，token 和 `seenThrough` 取最后一条请知悉所在页的（Host 的翻页把前面的页算作已显示，最后一页的位置盖住前面所有页）；还有没恢复的文件时先问。`SeenAllConfirm` 是那张确认卡（“还有 n 个文件没恢复，标为已读后这里就看不到恢复入口了。”，取消 / 全部标为已读，写入中 Esc 不关）。需要你决定页的请知悉段头（`pages/Decide/SeenAll.tsx`）和主对话卡位的请知悉卡脚共用（裁定 W3）；`onDone` 收写的失败字（成功是 null），每页自己定写完做什么。
- `actions.ts`：卡的写口，一个写一个 hook：`useAnswerCard`（冲突卡按目标顺序；待落实时交回同一个请求供“重试落实”）、`useCandidateWrite`、`useMarkSeen`、`useAskCard`、`useNodeReviewWrite`（断线保留请求号，再点一次重发同一个命令）、`useSaveRule`、`useAttestCard`、`useRecoverKnowledge`、`useWithdrawCheck`。每个 hook 是 api 的 `useCheckedWrite` 包一个自己的发送函数；失败的 `error` 是 `CardWriteError`（卡上的字；节点审核的还带拒绝码、git 拒绝的原话、“别处审过了”）。成功后重读这个项目；`revision_conflict` 这类说事实变了的拒绝各页都重读（lead 收）。
- `queue.ts` 的 `useDecisionQueue`：主对话卡位和需要你决定页共用的决定队列读（lead 主路合并时只留一份）。队列翻页到底是一个查询；由它引出的读各自缓存、并行（别的目标的 `tasks/query`、候选的方案和事实、带请求的候选对现行计划的改动（`plans/request-candidate` 的 `impact.marks`，计划页同一读；`not_found` 是没有改动，读失败写“改动 暂时读不到”，决定 121-178 第 4 包）、结构卡的批次文件、知识通知的位置和恢复项、成员通知那条消息的 `messages/body`（只读一次）、“全部标为已读”钉的工作区版本：`revision: 'page'` 总读、失败算页面的；`'notices'` 有请知悉才读、失败记日志按 0）。细节读失败只是那张卡“暂时读不到”。计划页的卡读留在计划页（读法不同）。
- `decision-card.css`：只有需要你决定的卡用到的几条（详情里的文件一个一行 `.dc-detail .dc-facts > dd .d-file`（套了 `Fold` 也算），只管详情，目标页冲突卡并排的文件不受影响；详情的分段 `.dc-detail`、`.dc-sec`、`.dc-sec-h` 和单行同名段 `.is-bare`；`.dc-acts`、`.dc-step`、`.dc-row2`；修复步骤的勾选行 `.dc-check-row`：勾选框和范围一行，命令的 `Code` 在下面，勾选框的读屏名是“命令 · 范围”（问题表 B9））。

**不在这里**：需要你决定的步骤表单（十几种）和它们改计划、返工的写，归需要你决定页（`pages/Decide/`）。灰着写“还没接通”的副动作不画（裁定 9）。

**测试**：`tests/web/components/DecisionCard.test.tsx`、`card-writes.test.tsx`、`tests/web/view-model/E3D-15-cards-pure.test.ts`（含“全部标为已读”两页时 n 和窗口取哪一页、分组跨页时取到达顺序最后一条的窗口；列表每种卡的两行）、`P4-card-detail-pure.test.ts`（详情分段、检查一格拆开）、`Q-decide-unreadable.test.ts`；先问在需要你决定页的 D28 和主对话的 W3（`tests/web/pages/decide-notices.test.tsx`、`main-dock.test.tsx`）；窗格的“详情”页签、关掉后的“详情”字按钮在 `decide-detail.test.tsx`、`main-dock.test.tsx`；标签列不折行、长格折起、窗格里限宽在 `tests/e2e/detail.e2e.test.ts`。

## 15. 小件：按钮、图标、状态方块、菜单、开关、链接

**做成的样子**：
- `Button`（`size` md/sm/xs、`kind` plain/line/primary/text/icon、`busy` → `.is-off` + `aria-disabled`、点了不动、`icon`；原生属性照传，默认 `type="button"`）和 `buttonClass`（给长得像按钮的路由链接用）。设置页要原生 `disabled`，直接写 `<button className="btn …">`。`kind="icon"` 的 `title`（没有就是 `aria-label`）变成共用的提示条 `Tip`（§21），不再写原生 `title`；`keys`（快捷键）、`tipSide` 照传；带 `keys` 的有字按钮也出提示条（裁定 P5b ⑦）。原来手写 `btn btn-icon` 的几处（计划页地图、执行链轨迹、目标页上移下移、任务图查找框和轨道的 ×）都换成了它。
- `Icon` / `ICONS`：画板里约 560 份内联 SVG 收成一张按名字取的表，现在 54 个形状；16 单位 viewBox、描边用 currentColor、`aria-hidden`。名字说它的意思，不说样子。一个东西全站一个图标；× 只表示关闭或移除，↗ 只表示在新窗口打开（决定 121-178 第 5 包）：画板的 ↗ `external` 和第二个右栏图标 `panelHide` 删了（两个右栏开关都是 `panel`）；缺的照 Lucide（ISC）抄路径缩到 16 单位，加了 `help`（? 表）、`eye`（显示档位）、`gauge`（自治档位），不装 lucide-react。
- `StateSquare`、`StateDot`、`StateWord`：状态只用颜色和填充（决定 27：没开始的任务一律空心）。view-model 已经给出整串类名的地方页面直接用类名。
- `Menu` / `MenuItem`：开合由页面管；菜单里按 Esc 关上、焦点回按钮；点外面不关（lead 定）。`MenuItem` 给了 `checked` 是单选行（`menuitemradio`），再给 `toggle` 是各管各的开关（图例、语义联系：`menuitemcheckbox`，决定 121-178），否则是 `menuitem`。
- `.btn-text` 的字不折行（决定 121-178 规则 1：不再出现“展/开”）；整句长的按钮自己放开。
- `Seg`（一排文字开关，`aria-pressed`）、`Tabs`（文字页签，`aria-selected`）、`SearchField`（没有框的查找框；Esc 第一次清掉查找词并收起结果，框里已经空了再按就离开输入框，裁定 12；页面的 `onKeyDown` 先跑）、`FullPageLink`（“整页查看”路由链接，`title` 必给，字可换；图标是放大 `maximize`，不带 ↗：站内没有在新窗口打开的东西）。
- 只在示例里灰着的选项（“还没接通”的轨道）不画，所以 `Seg` 没有 `off`。

**测试**：`tests/web/components/small-parts.test.tsx`（图标表，`external` 不在）；纯图标按钮的提示条、需要你决定同一个图标、“稍后处理”不是 × 在 `tests/web/pages/guide.test.tsx`。

## 16. 文字件：Markdown、InlineText、Code、StructuredOutput、TextParts

**做成的样子**（`components/Text/`，决定 121-178 第 2 包，规则见 [polish.md](polish.md)“文字件”）：解析在 view-model（`view-model/text.ts`，node 纯测试），组件只画。样式守冻结设计稿：粗体 500 加 `--text-strong`；代码和 id 不画成带底色的小块，行内代码只换等宽字，代码块是一圈细线；不加新字号。
- `Markdown`：智能体写的正文。`marked.lexer`（gfm，`breaks: true`）的词法转成 React 元素，不用 innerHTML。段落、列表、行内代码、代码块（`Code` 的 `block`）、粗体、斜体、删除线、引用、表格（小一档字、细线、能横向滚）、分隔线；标题画成同字号加粗的一行。安全照旧 `src/ui/markdown.ts`：原始 HTML 当文字；链接只放行 http、https；图片只显示替代文字。命名实体（`&amp;` 等）按字显示。`className` 定字号（默认 `prose`；步骤细节传空，方案说明传 `opt-how`）。
- `InlineText`：短位置。同一个词法，只留粗体和行内代码，块级记号去掉，列表用“ · ”连，一行省略。`wrap` 为真时不省略、照常换行（节点详情的标题、计划页的版本说明，决定 121-178 第 3、5 包）。
- `Fold`（决定 121-178 第二批，W9）：一段长的先露 `lines` 行（行高 1.125rem），带“展开 / 收起”（`aria-expanded`）。量框和里面内容的高（`useBoxSize`），真被截了才有按钮；侧栏、窗格拖窄或字号变了都重量；截掉的部分 `overflow: clip`，不滚；焦点进到折着的部分（Tab 到里面的链接、按钮）就展开，键盘不会停在看不见的地方。节点详情的目标原文、语义 2 行，决定卡详情的每一格 4 行。替换了原来的 `LongText`、`Folded`、`factFolds`。
- `Code`：命令、检查、路径。等宽细框，一律换行；超过 3 行（按换行数，或一行很长、折行后量出超过 3 行）只露 3 行，带“展开”“复制”。`block` 是模型写的围栏代码块：默认横向滚，顶条写语言的第一个词、“复制”“换行”。
- `StructuredOutput`：JSON 输出。schemaVersion 2 的 `plan`、`needs_decision` 给摘要（Markdown）、候选任务或要你确认的问题、“采用后会装上 n 条检查”，折起的“完整结构化输出”；`registered-check-report` 写检查、命令、结果（“通过，退出码 0，3 秒”）、输出最后 5 行，折起的“报告原文”；平台见证检查的报告（`witness_report`）画它的 `reportText`（Markdown），原文折起；别的 JSON 折成“结构化输出（n 字）”。
- `TextParts`：平台拼好的句子（`textPartsOf`）：缩短的 id、路径、时间各包一层，悬停是全值。

**谁用哪个**：
- `AgentProse`（§9）先过 `structuredOf`，正文给 `Markdown`、JSON 给 `StructuredOutput`：回答、智能体的消息和回复都走它。
- 思考和消息步骤的细节（`RunSteps`、执行链）、方案说明（主对话方案卡、计划页）、一格事实里的多条（`FactValue` 的 `items`）直接用 `Markdown`。
- 交付页的检查报告直接用 `StructuredOutput`；不是 JSON 的报告照原样一段字（它是程序输出，不按 Markdown 画）。
- 能放节点的目标名用 `InlineText`：左栏目标行、主对话 / 计划 / 交付的页头、右栏地图的树根、目标页的行、任务图大纲的树根（第 3 包）、节点详情的标题（`wrap`）。只能放字的地方（原生悬停、aria、页头浅字、筛选行、页条）用 view-model 的 `goalNameOf`、`goalLabelOf`、`goalQuoteOf`，去掉行内记号。例外：左栏目标行的原生悬停照旧是目标全文（裁定 P2b 2）。
- 目标全文（含完成标准）用 `Markdown`：节点详情的“目标原文”、决定卡详情“原文”段末尾、计划页目标卡的草稿目标（决定 121-178 第二批）。
- 命令和检查用 `Code`：决定卡和计划页的“会装上的检查”、停止卡和失败卡“检查”一格每条没过的检查、步骤表单的修复勾选和撤回列表、任务图节点详情的失败事实、主对话检查通知的折叠、设置页的检查行、交付页的每条检查、执行链检查行点开后的详情。执行步骤（主对话、线视图、执行链）、轨迹摘要和成员页改过的文件里的命令、路径用等宽字 `.mono`，类由 `RunBlock/run-steps.ts` 的 `stepObjClassOf` 一处给（第 5 包）；kit 的 `.prose code` 只换等宽字、不画底色块，没人用的 `.code` 删了（问题表 C10）。
- 平台的句子用 `TextParts`：主对话请知悉的折叠行、需要你决定的请知悉行和卡标题、决定卡详情的理由和返工原因、任务图节点详情和交付页的返工行、线视图里平台的消息、旧记录里平台的系统行。只能放字的位置用 `textOf` 连成一行。

**view-model 的规则**（`view-model/text.ts`）：
- `goalTitleOf` 取“完成标准：”之前的第一段（目标的短标题）；`goalNameOf` 再去掉反引号和 `**`；`goalLabelOf` 写“目标 n · 名字”，`goalQuoteOf` 写“目标 N「名字」”；没序号时 `goalLabelOf` 只写名字，`goalQuoteOf` 写“目标「名字」”。
- `idTextOf`、`idPartsOf`、`textPartsOf`：认识的 id 换成名字（目标、工作线、项目、页面读到的任务）；不认识的带前缀 id 写类别词（目标 / 消息 / Session）加前 12 位，`sha256:` 写前 12 位；绝对路径给了工作区根时写根下的相对路径，否则写文件名（文件名里 16 位以上的十六进制切到 12 位；现在没有调用方给根，一律写文件名，见 polish.md“要后端改的”第 6 条）；ISO 时间写本地 `localShortAt`，悬停写本地完整时间；5 到 12 位的独立数字分位。每段的全值在 `full`。路径不从汉字、`~` 后起算；任务 id 在路径和文件名里不换。
- `fmtCount`（千分位，只这一份）、`shortIdOf`（12 位）、`shortCommitOf`（7 位）。

**测试**：`tests/web/components/Text.test.tsx`（旧 `session-rendering` 的四条安全用例：结构、注入的 HTML、链接协议、远程图片；收起和复制；三种结构化输出；命名实体）、`tests/web/view-model/text-pure.test.ts`（含名单里的目标 id 原样换名、`conflictTitleOf`）；铺到各页的在 `tests/web/pages/text-render.test.tsx`、`text-spread.test.tsx`；`Fold` 在真浏览器里量（`tests/e2e/map-frame.e2e.test.ts` 侧栏拖窄出“展开”、焦点进去就展开，`detail.e2e.test.ts` 卡里的目标全文折起）。

## 17. 停靠区：Dock

**做成的样子**（`components/Dock/`，决定 121-178 规则 3）：中栏底下那一块（kit.css `.dock`、`.dock-col`）：目标栏、决定卡、输入框，由页面放进来。主对话、计划、交付、需要你决定共用；成员页、执行链的底部没有决定卡，没换。
- `limit` 为真（开着决定卡）时限高：最多占中栏 55%，或横线拖过的高度。上面总留 `keep`（13px 设计稿的 px）：页面量的就用页面的（需要你决定页量到队列第三行的底，筛选行、段头都算，加队列底部 1.75rem 的渐隐，开着那一行下面的问答不算）；不给时是 19rem（页头加对话三行）。
- 决定卡只有正文 `.dc-body` 滚，卡头和按钮留在屏上。
- 上面那条横线是通用的 `SplitHandle`（§19，`axis="y" dir={-1}`，名字“调整决定卡的高度”：拖、↑ ↓、Home、双击恢复），范围 128 到“中栏高 − keep”，拖过的高度存本机（`workbench.dockHeight`）。只在开着决定卡时画。
- `limit` 为假时和原来的 `.dock` 一样。

第 3 包抽通用分隔件时，这条横线已经迁过去，行为不变。

**测试**：`tests/e2e/dock.e2e.test.ts`（1024×600、1280×720、1280×600，按长名目标筛选、两段队列、开着详情：卡的按钮都在窗口里，队列露三整行；横线 ↓ 两下矮 32，重开页面还是这个高度）。

## 18. 窄处的“…”：MoreMenu

**做成的样子**（`components/MoreMenu/`，决定 121-178 规则 4）：一条横栏窄的时候，把次要控件收成“…”菜单的行。中栏页头（`CenterHead` 的 `more`，中栏 32rem 以下）、架构图页条（三个开关，页条 56rem 以下）、右栏地图工具条（语义联系、图例、在大窗格里打开，窗格 26rem 以下）三处共用。什么时候露“…”、什么时候露原控件，由那条横栏自己的 CSS 按容器宽度定，不按窗口宽度。
- `MoreGroup`：组名一行浅字、行、失败的字；`MoreRow`：字、`checked`、`toggle`、`disabled`、`title`、`onSelect`。
- 行照 `MenuItem` 画：有 `checked` 是单选行，再有 `toggle` 是各管各的开关（`menuitemcheckbox`），否则是普通行。每行做原控件的事。
- 选一行就关菜单；`onSelect` 返回写的结果（Promise）时，成功才关，失败留着菜单和组里的失败字（自治档）。
- `className` 是外层的类（`head-more`、`pt-more`）；`label` 是菜单名，`trigger` 是“…”按钮的读屏名，默认都是“更多”（地图工具条是“地图工具”“更多工具”）。

**测试**：`tests/web/pages/head-more.test.tsx`（主对话、计划、需要你决定的行做原控件的事）；`tests/e2e/shrink.e2e.test.ts`（320px 窗格、架构图页条）、`tests/e2e/archoverview.e2e.test.ts`（从“…”开图例）。

## 19. 分隔：SplitHandle

**做成的样子**（`components/SplitHandle/`，决定 121-178 第 3 包，第一批问题表 D14）：能拖的分隔只有一个件，外框、停靠区、两张图和正文列共用（第 5 包正文的边在叠树时并进来，裁定 S1）。原来是 `AppShell/SplitHandle`，写死了外框五条的名字和方向；现在这些都由用的地方给：
- `axis`：`x` 是两栏之间的竖线，量宽度、← → 移动；`y` 是两行之间的横线（类 `is-h`），量高度、↑ ↓ 当 ← → 用。
- `dir`：1 时值是线前面（左、上）那块的尺寸，→ ↓ 让它变大；−1 时是线后面那块的（右栏、停靠区、侧栏、地图下的详情、轨道），→ ↓ 让它变小。
- `label` 是分隔的名字（说调什么），`title` 是悬停字（怎么拖、双击做什么），`className` 是放的位置（外框的 `for-rail`、`for-panel`…，正文的 `for-read`）。
- 规则照画板：左键拖（捕获指针）；聚焦后 ← → 16px、Shift 64px，Home 回默认，End 到上限，双击回默认；拖动、按键和读屏的值都从画出来的尺寸起（存的超出当前范围时先夹进去，存的不改）。值和范围是 13px 设计稿的 px，指针位移除以字号比例 `scale`。
- 只有外框用的：`fold`（拖到最窄以下收起中栏）、`spill`（拖过窗格区最窄时把挨着的窗格收进右边条）、`idle`（没东西可调：不进 Tab、读屏不念）。
- 正文列用的（第 5 包）：`within="main"` 量中栏而不是父元素；`half` 是居中的列左右两条边之一，指针移 d 宽度变 2d，`start` 那条只给指针（不进 Tab、读屏不念，类 `is-start`）。
- `useBoxSize`：元素的尺寸（`ResizeObserver` 跟着变，没排版时 null），ref 设上时先量一次，第一帧就有。地图侧栏、任务图画布宽、正文列量中栏、`Fold` 都用它（裁定 28：量尺寸的 hook 不收成一个，这一个是新加的共用件）。
- `split-handle.css`：横线 `is-h` 和没东西可调 `is-idle` 两种状态；线本身是 kit.css §15.1 的 `.split-handle`。

用它的地方：外框的五条（`AppShell.tsx` 的 `SPLITS`）、停靠区的横线（§17）、地图侧栏的竖线和地图下的横线（§20）、正文列的边（§1 `ReadColumn`）。窗格之间的分隔是 `Panes/PaneHandle`（两边都是窗格，规则不同，没有 End），只共用横线的样子。≤960 一栏排时 kit.css 把所有分隔藏起来。

**测试**：外框、停靠区的原有测试照过（`AppShell.test.tsx`、`rail-centre`、`panes`、`big-pane`、`dock.e2e`）；地图和正文的在 `tests/e2e/map-frame.e2e.test.ts`、`reading.e2e.test.ts`。

## 20. 地图的框：MapFrame

**做成的样子**（`components/MapFrame/`，决定 121-178 第 3 包，审查 M7、M11、M12、occ-05；用户 12-03“这个窗口可以拉，不是滑动条”“这个任务图的也是需要可以调整的”和拖动画布）：任务图和架构图两张图共用的框。
- `MapSide`：图右边的侧栏做成检查器。左边缘是竖分隔“调整侧栏宽度”，240 到“窗格一半、最多 640”（跟字号缩放），两张图各记各的（`workbench.mapSide.tasks`、`.arch`）；双击、Home 回页面给的默认宽 `defaultOf(窗格宽)`。拖过的宽或默认宽总写在 `--side-w`，页面 CSS 只留 `clamp(15rem, var(--side-w), min(40rem, 50%))`（问题表 E11）。头上“收起侧栏”（`chevRight`）收成右边一条细边，同一个 `aside`、同一颗按钮变成“展开侧栏”（`chevLeft`，`aria-expanded`），键盘按了以后焦点还在它上面；`panel` 图标只给整个右栏（问题表 E5、C4）。`pick`（页面给的“最后一次点了什么”）变成新值时展开。画布会窄于 400 时默认收起，有 `pick` 才展开；不做覆盖层。收起只记在页里（裁定 P3a ①）。≤960 一栏排时不按窄收起，`pick` 变了把侧栏里的 `.detail` 滚进视野。
- `LowerSplit`：图下面那块上面一条横线：拖、↑ ↓、Home、双击；比例记在 `useShare`；下面那块至少 `min`、上面留 `keep`；没拖过时高度照页面 CSS，拖过写 `--lower-h`；`folded` 时没有线，那块只画自己的一行，收没收由用的地方给，人亲手收起、展开都用 `useFolded` 存本机（W1）。用在任务图 DAG 和轨道之间（`dagTrack`，“调整 DAG 和轨道的高度”，轨道至少 96、DAG 至少留 128；没拖过时轨道最多 40%）。
- `DetailUnder`（`page` 是 `main` 或 `decide`）：主对话和需要你决定页右栏地图下的节点详情，套 `LowerSplit`（至少 96、上面留 200；没拖过按内容、最多 48%），把“收起详情”的开关交给 `NodeDetail` 的 `fold`；比例和收起两页各记各的（`mapDetail`、`decideDetail`，W1、W2）。
- `useCanvasPan`：画布按住空白处拖动平移（主键；按在按钮、链接、输入框、滑块、分隔或一段字上不算）；移动不到 4px 不算拖（还是一次点）；动了才捕获指针、清掉选中的字；滚轮是滚动框自己的，Shift+滚轮横向。光标 `is-pannable`（小手）/ `is-panning`。和 `MapThumb/usePanZoom` 是同一种“按下、移够了才算拖”，动的东西不同（那个移缩略图里平移的树，这里移原生滚动框），门槛各按来源：缩略图 5px 来自冻结画板，大画布 4px 来自第 3 包（问题表 E9，不抽共用 hook）。
- `now.ts`：`bringNowIntoView(box)` 是“回到当前”，把滚动框里标了 `data-now` 的节点放到中间；`keepNowInView(box)` 在它不全在框里时才这样做（一次选中打开了盖住它的侧栏）。DAG 标的是选中的节点，否则竖条时刻在做的第一个，否则最上一行的第一个；架构图是这一层选中的，否则第一个在当前工作上的节点，或选中的文件。
- `map-frame.css`：侧栏头、细边、平移的光标、地图下详情的高度、详情头上收起按钮的位置（`.btn ~ .btn`，问题表 E1）。

**测试**：`tests/e2e/map-frame.e2e.test.ts`（360 宽画布旁默认收起、选中展开；侧栏拖宽的范围；一栏排滚进视野；DAG 拖动平移和首屏的当前节点；架构图被侧栏盖住的节点拿回来；轨道、详情收起后刷新还在；键盘收起展开焦点留在按钮上；聚焦“收起详情”按钮不动、提示条看得见；侧栏拖窄后长字段出“展开”）；`breakpoints.e2e.test.ts` 的 DAG 可见量点得到的节点；需要你决定页的分界在 `tests/web/pages/decide-map.test.tsx`。

## 21. 提示条：Tip

**做成的样子**（`components/Tip/`，决定 121-178 第 5 包“提示条”，审查 MISSED 原生 title）：纯图标控件的说明不再只靠原生 `title`（要等约一秒，键盘聚焦和触屏都不出现）。
- `Tip` 包住一个控件（元素，或把 `TipAnchorProps` 照传给元素的组件，如左栏的 `RailRowControl`）。鼠标停 400ms 出现，键盘聚焦马上出现（点下去带来的聚焦不算），离开、失焦、按下、Esc 收起。`keys` 给了就在字后写快捷键（读 `Help/keys.ts`，Mac 上 ⌘），控件加 `aria-keyshortcuts`；提示的字和控件名字不一样时，开着的提示是控件的 `aria-describedby`，一样时不挂（问题表 C12）。
- 位置交给 Floating UI：`side` 是 `below`（下面，翻上、左、右）或 `beside`（右边，翻左、下、上）；`fixed`、推回窗口里、不压控件、不接指针；间距和贴边留白引 `HoverCard/float.ts`（问题表 C11）。只在开着时画，开着的提示是控件的下一个兄弟元素 `span.tip`，所以被包的控件不要用 `+` 定位后面的兄弟，用 `~`（问题表 E1）。
- `tip.css`：弹层底、细边、一行小字、最宽 20rem；快捷键等宽浅一档；层级在菜单之上。
- 谁用：`Button` 的 `kind="icon"` 一处接上；不是 `Button` 的纯图标控件自己包一层（左右边条、窗格页签和它的 ×、大窗格的关闭、跳到最新、发送、隐藏左栏的把手、轨道和查找框的几颗、主对话右栏语义面板的流程链接）。有字的按钮照旧用原生 `title`。

**测试**：`tests/web/pages/guide.test.tsx`（图标按钮的字就是它的提示、提示写快捷键）、`tests/e2e/guide.e2e.test.ts`（几种尺寸下提示开在图标旁边）；原来查原生 `title` 的几条（S1-head G40、panes、Goals G05）改查聚焦后的提示条。

## 22. 快捷键和教用法：Help

**做成的样子**（`components/Help/`，决定 121-178 第 5 包“图标和引导”，审查 WI-9、WI-10）：
- `keys.ts`：全站的快捷键一张表 `KEY_ROWS`（每行键、`aria-keyshortcuts`、做什么、在哪）：?；Ctrl/⌘+\ 轮换左栏；Ctrl/⌘+Enter 发送（“发消息的输入框”）；Esc；竖分隔条和正文边的 ← →；横分隔条的 ↑ ↓；地图查找框的 Enter；需要你决定页列表的 ↑ ↓（移动不打开）、Enter（打开，焦点交给卡）、Esc（卡里回到那一行）（叠树 S3）。两行分隔条的 End 只说外框和正文的边，窗格之间的分隔没有 End（小修 R-3）。`keysText(id)` 按这台电脑写（Mac 上 ⌘），`ariaKeysOf(id)`；`keyIs(id, 事件)` 是自己听键的地方问的同一条规则：外框的 Ctrl+\、输入框的 Ctrl+Enter、?（输入框、文本框、下拉框、可编辑区里打的不算）、列表的三个键、地图图例的 Esc（`esc`，小修 F1）；输入法组字（`isComposing` 或键码 229）时发送、列表的 Esc 和图例的 Esc 都不算（问题表 B11）。提示条和快捷键表都读这张表。
- `HelpLayer`：在路由表旁边挂一次（`routes.tsx`），所有页面都有，用这一页的主题。按 ? 开关快捷键表；`HelpButton`（左栏底栏、图标边条最下面的 ?）打开同一张。表不是模态的，只占自己的框：上半全部快捷键，下半收起的说明（每条“再显示”）。Esc、? 或“关上”关掉，焦点回到打开前的地方。表开着时 Esc 在 window 的捕获阶段先到这里，只关表，焦点在不在表里都行，页面自己的 Esc（设置页回到来的那页）不跟着走（问题表 C1）。
- `hints.ts` 和 `Hint`：教用法的常驻说明改成一行带“知道了”的提示（计划、执行链、成员的轨迹，成员的工作记录，目标顺序，共五处；地图上的说明归图例，裁定 P5b ③）。点了这个浏览器就不再显示（`useHintsSeen`，`workbench.hintsSeen`），从 ? 表找回。点了以后焦点交给它在中栏或右栏里后面的第一个控件，后面没有就交给那一块开着的视图页签（轨迹、工作记录），不掉到页面开头（问题表 E5，小修 R ③）。
- 不做挡住页面的引导浮层。主对话空的时候的说明和示例在 `pages/Main/MainThread.tsx`。

**测试**：`tests/web/pages/guide.test.tsx`（? 打开一张表、键列；设置页上 Esc 只关表；一行提示“知道了”、焦点交给下一个控件；空对话的示例；没有目标时不画目标栏）、`tests/e2e/guide.e2e.test.ts`（隐藏左栏的把手）。

## A. 几块板重复的规则（`src/web/styles/shared.css`）

逐条比过值，收成一份，在 `kit.css` 之后引入：

| 规则 | 原来在哪几块板 | 现在 |
|---|---|---|
| `body` 的 `margin: 0` 和底色 | 每块板的第一条 | `body:has(.kit)`：只在挂着 `.kit` 页面时生效，`HostGate` 门口那几行照旧白底；浅色主题由 kit.css 的 `body:has(.kit.t-light)` 管 |
| `.dc-field/.dc-input`（含占位、焦点框） | 主对话、需要你决定、成员、任务图、架构图 | 收一份 |
| `.dc-checks/.dc-check` | 主对话、计划、需要你决定 | 收一份 |
| `.tp-bar/.tp-back/.tp-view*`（任务图缩略） | 主对话、计划、需要你决定、交付、目标 | 收一份 |
| 左栏工作线的两行行（`.row.wl-line` 等） | 成员、执行链（同值） | 收一份，包在 `:where([data-page="member"], [data-page="chain"])` 里，别的页的左栏不变 |
| `.rail-archived/.rail-arch-ln` | 主对话、计划、需要你决定、交付 | kit.css 已有同值，不收，页面也不再抄 |
| `.bq*`（气泡里的引用） | 只在主对话 | 挪进 `components/Conversation/conversation.css`，几页一样 |

只有一页有的规则（如需要你决定、交付的 `.pbody > .tp-view.is-pan`）留在那页的 CSS 里。每页的 CSS 选择器前缀一律包成 `:where([data-page="<路由名>"])`：直接写 `[data-page]` 会抬高优先级，压掉 kit 的焦点框（设置页截图查出，lead 主路合并时统一）。

决定 121-178 在 `shared.css` 加、改的是几页共用的规则，不是重复的：
- 长串换行（R5），按文字容器加、不全局设：`.prose`、卡标题和卡行、各种 `dd`、`.lv-rt`、折叠行的字用 `overflow-wrap: break-word`；你的气泡和系统行的字是按内容定宽的 flex 项，用 `anywhere`。
- 决定卡事实和计划方案里的文件（`.d-file`）放开最后一段（文件名；任务书是一长串），用 `anywhere`；kit 的全局规则不改。
- 一格事实里的多条（`.fact-items`，R8）一条一行。
- `.tp-view.is-pan` 用 `overflow: clip`：缩略图靠偏移平移，不靠滚动（规则 2）。

## B. 组件 × 页面

照实际代码的 import 填。✓ = 直接用；（）里写怎么用；“经 X” = 不直接 import，经别的共用组件用到；— = 不用。

| 组件 | 主对话 main | 任务图 tasks | 计划 plan | 需要你决定 decide | 交付 done | 成员 member | 执行链 chain | 目标 goals | 架构图 architecture | 设置 settings |
|---|---|---|---|---|---|---|---|---|---|---|
| AppShell | ✓ split | 只用 `useTheme` | ✓ split | ✓ split | ✓ split | ✓ plain | ✓ plain `cx` | ✓ split `gx` 无左栏 | 只用 `useTheme` | 只用 `useTheme` |
| Rail（`RailContainer`） | ✓ list | — | ✓ list | ✓ list | ✓ list | ✓ twoLine | ✓ twoLine | 只用 `scopeOfGoal` | — | 只用 `scopeOfGoal` |
| CenterHead | ✓ | — | ✓ | ✓ | ✓ | 经 LineView | ✓ | — | — | — |
| PageBar | — | ✓ tm | — | — | — | — | — | ✓ gx | ✓ ov | ✓ st |
| ConvTabs / Tabs | Tabs（只有对话） | — | ConvTabs | — | Tabs（只有对话） | ConvTabs | ConvTabs | — | — | — |
| DensityMenu | ✓ | — | ✓ | — | ✓ | ✓ | ✓（带说明） | — | — | — |
| ThemeToggle | 经左栏 | 经 PageBar（不在对话旁时） | 经左栏 | 经左栏 | 经左栏 | 经左栏 | 经左栏 | ✓ | 经 PageBar（不在对话旁时） | ✓ |
| PanelToggle | ✓ | — | ✓ | ✓ | ✓ | 经 LineView | — | ✓ | — | — |
| GoalBar | ✓ 容器 | — | ✓ 容器 | — | ✓ 容器 | — | ✓ 任务变体 | — | — | — |
| AutonomyMenu | ✓ `useAutonomyMenu`（页头和“…”） | — | ✓ 展示（目标卡） | — | — | — | — | — | — | — |
| MoreMenu | 经 CenterHead、MapToolbar | — | 经 CenterHead | 经 CenterHead、MapToolbar | 经 CenterHead、MapToolbar | — | — | 经 MapToolbar | ✓（页条的三个开关） | — |
| Dock | ✓ | — | ✓ | ✓（量出的 `keep`） | ✓ | — | — | — | — | — |
| ConfirmCard | 经目标栏、线视图、`SeenAllConfirm` | ✓ | 经目标栏、线视图 | 经线视图、`SeenAllConfirm` | 经目标栏 | ✓ | ✓ | — | ✓ | — |
| LineView | ✓ 容器 | — | ✓ 容器 | ✓ 容器 | — | ✓ 自己组装 | 只用 `useLineActions` | — | — | — |
| RunBlock / RunSteps / useRunSteps | RunSteps、useRunSteps | — | RunSteps、useRunSteps | 经线视图 | 只用显示档规则 | RunBlock | useRunSteps | — | — | — |
| HoverCard | ✓ | 自己的 `TmCard`（DAG、大纲、轨道、日历的卡经 `FloatingCard`） | ✓ | ✓ | ✓ | ✓ | 经左栏 | ✓ | ✓ | — |
| DecisionCard | ✓ dock + 节点审核、`CardDetailPane`、`useCardDetailTab` | — | ✓ dock | ✓ page + 步骤、`CardDetailPane`、`useCardDetailTab` | ✓ 请知悉外形 | — | — | `DecisionOptions`（`conflict`）、`useAnswerCard` | — | — |
| useDecisionQueue | ✓ | — | — | ✓ | — | — | — | — | — | — |
| 对话小件 | SysLine、UserBubble、AgentProse、FoldRow | — | SysLine、UserBubble、AgentProse | AgentProse（问秘书的回答）、经线视图 | SysLine、UserBubble、AgentProse | AgentProse（右栏侧线程、旧记录）、经线视图 | SysLine、AttemptSep | SysLine、UserBubble、AgentProse | — | — |
| 文字件（§16） | InlineText（页头）、Markdown（方案卡）、TextParts（卡标题），经 AgentProse、FoldRow | TextParts（节点详情的返工行）、InlineText（大纲根行）、Code（失败事实），经 NodeDetail 的 Fold | InlineText（页头、版本说明 `wrap`）、Markdown（方案说明、草稿目标），经 AgentProse、FactValue | TextParts（请知悉行、卡标题），经 AgentProse、DecisionFacts | InlineText（页头）、Code、StructuredOutput（报告）、TextParts（返工行），经 AgentProse | TextParts（旧记录），经线视图、AgentProse | Code、Markdown（检查行、步骤细节） | InlineText（目标行），经 AgentProse | — | Code（检查行） |
| useStickToBottom | ✓ | — | ✓ | — | ✓ | 经线视图 | — | — | — | — |
| Composer | ✓ + `useSubmitRequest` | — | ✓ | ✓ | ✓ | 经线视图 | — | ✓ + `useSubmitRequest` | — | — |
| ModeSwitch | 经线视图 | — | 经线视图 | 经线视图 | — | 经线视图 | — | — | — | ✓ |
| AuxPanel | ✓ | — | ✓ | ✓ | ✓ | 只用 `useWorkspaceChanges` | — | ✓ | — | — |
| NodeDetail | `MapNodeDetail`（地图下套 `DetailUnder`） | ✓ + `readNodeDetail` | ✓ + `readNodeDetail`、`crumbRow` | `MapNodeDetail`（地图下套 `DetailUnder`） | ✓ + `readNodeDetail`、`crumbRow` | — | — | ✓ + `detailFileOf`、`crumbRow` | 本页自己的 | — |
| MapToolbar | ✓ | — | — | ✓ | ✓ | — | — | ✓ | — | — |
| MapSearch | ✓ + `conflictRows` | 只用 `SearchField` | — | ✓ + `conflictRows` | ✓ | — | — | — | ✓ | — |
| MapThumb | ✓ + `useMapNodes` | — | ✓ | ✓ + `map-card` | ✓ | — | — | ✓ | — | — |
| MapLegend | 经 MapToolbar（`thumbLegendOf`） | ✓（`legend.tsx`） | ✓（本页的内容） | 经 MapToolbar（`thumbLegendOf`） | 经 MapToolbar（本页的内容） | — | — | 经 MapToolbar（本页的内容） | ✓（`legend.tsx`） | — |
| Crumbs | ✓ | — | — | ✓ | ✓ | — | — | — | ✓ | — |
| ScopeSwitch | ✓ + `workNoteOf` | — | — | ✓ + `workNoteOf` | ✓ `workTitle` | — | — | — | — | — |
| SplitHandle / `useBoxSize` | 经外框、Dock、ReadColumn、DetailUnder | `useBoxSize`（画布宽），经 MapSide、LowerSplit | 经外框、Dock、ReadColumn | 经外框、Dock、ReadColumn、DetailUnder | 经外框、Dock、ReadColumn | 经 ReadColumn | 经 ReadColumn | 经外框、ReadColumn | 经 MapSide | — |
| MapFrame | `DetailUnder` | `MapSide`、`LowerSplit`、`useCanvasPan`、`now` | — | `DetailUnder` | — | — | — | — | `MapSide`、`useCanvasPan`、`now` | — |
| ReadColumn | ✓ | — | ✓（对话、轨迹） | ✓ | ✓ | ✓（旧记录、轨迹） | ✓（对话、轨迹） | ✓ | — | — |
| Tip | ✓（语义面板的流程链接），经 Button、外框 | ✓（查找框、轨道），经 Button | 经 Button、Composer | 经 Button、Composer | 经 Button、Composer | 经 Button、线视图 | 经 Button | 经 Button、Composer | 经 Button | — |
| Help | `keysText`（空对话），经外框、左栏 | — | `Hint`（轨迹） | `keyIs`（列表） | 经左栏 | `Hint`（轨迹、工作记录） | `Hint`（轨迹） | `Hint`（顺序） | — | — |
| Seg | ✓ | — | — | — | ✓ | — | ✓（轨迹筛选） | ✓ | ✓ | — |
| FullPageLink | 经 MapToolbar | — | ✓ | 经 MapToolbar | 经 MapToolbar | 经线视图 | ✓ | ✓ | — | — |
| Button | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | — |
| StateSquare | — | — | — | ✓ | — | — | — | — | — | — |
| ConnectionNote | ✓ | 只用 `connectionNoteText` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| PageLoading / PageReadError | PageLoading（读失败页内画） | — | PageLoading（读失败页内画） | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| Icon | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

几点说明：
- 任务图、架构图、设置没有外框，自己的根元素用 `useTheme`；任务图和架构图的“加载中 / 读失败”是页面自己的外壳（照旧页的字）。
- 主对话和计划的首读失败画成中栏一行字加“重试”（旧页就是 `sys-line` 写法），所以只用 `PageLoading`。
- 计划页的地图是它自己的一棵树（“目标 → 阶段 → 梳子上的任务”），只用 `MapThumb`；计划、交付、目标页图例的内容是页内的，外壳是共用的 `MapLegend`。
- `HelpLayer` 在路由表旁边挂一次，十页都有 ? 表；设置页、任务图、架构图没有左栏，没有 ? 按钮，按 ? 照样打开。

## C. 目录

```
src/web/components/
  status/        NotConnected、PageLoading、PageReadError（PageStates.tsx）、ConnectionNote、HostGate
  AppShell/      AppShell、ReadColumn、prefs（useTheme、usePanelShown、useSize、useShare、useFolded、useHintsSeen、useDensity）
  SplitHandle/   SplitHandle、useBoxSize、split-handle.css
  MapFrame/      MapSide、LowerSplit（DetailUnder）、useCanvasPan、now.ts、map-frame.css
  Tip/           Tip、tip.css
  Help/          HelpLayer（HelpButton）、Hint、keys.ts、hints.ts、help.css
  Rail/          Rail、RailContainer、RailInbox、RailGoals、RailLines、RailLineRow、RailFoot、RailTarget、rail-view.ts、queries.ts
  CenterHead/（CenterHead、center-head.css）  PageBar/  ConvTabs/  DensityMenu/  ThemeToggle/  PanelToggle/
  MoreMenu/      MoreMenu（MoreGroup、MoreRow）
  GoalBar/       GoalBar、GoalBarContainer、GoalConfirms、goal-bar-view.ts、actions.ts、goal-bar.css
  AutonomyMenu/  AutonomyMenu、useAutonomyMenu.ts（useAutonomyMenu、autonomyMoreGroup）、autonomy-menu.css
  LineView/      LineView、LineViewContainer、LineHead、LineFacts、LineControls、LineRecord、LineComposer、line-view.ts、queries.ts、actions.ts
  RunBlock/      RunBlock、RunSteps、run-steps.ts、useRunSteps.ts
  HoverCard/     HoverCard、FloatingCard、useHoverCard、float.ts（FLOAT_GAP、FLOAT_EDGE）
  ConfirmCard/   ConfirmCard、useConfirmFocus
  Conversation/  SysLine、UserBubble、QuoteRef、AgentProse、Separators（AttemptSep、DayLine）、FoldRow、useStickToBottom、conversation.css
  Text/          Markdown、InlineText、Code、StructuredOutput、TextParts、Fold、text.css
  Composer/      Composer、ComposerParts（ComposerRef、ComposerTo、ComposerQuote）、submit.ts（useSubmitRequest）
  ModeSwitch/
  Dock/          Dock
  DecisionCard/  DecisionCard、DecisionCardHead、DecisionOptions、AnswerBox、DecisionFacts、CardDetail（FactValue、CardDetail、CardDetailPane、useCardDetailTab、CARD_DETAIL_TAB）、DecisionField、DecisionFoot、NodeReviewBody、node-review.ts、actions.ts、queue.ts、seen-all.tsx（useSeenAll、SeenAllConfirm）、decision-card.css
  AuxPanel/      AuxPanel、AuxPanelContainer、AuxTabStrip、FilesTab、FilePage、CommandsTab、DiffTab、views.ts、useAuxState.ts、queries.ts、actions.ts
  NodeDetail/    NodeDetail、MapNodeDetail、node-views.ts、read.ts
  MapToolbar/  MapSearch/（含 conflictRows）  MapThumb/（MapThumb、TreeRow、usePanZoom、map-card.ts、useMapNodes.ts）  MapLegend/（MapLegend、thumbLegendOf、样子的小件、map-legend.css）  Crumbs/  ScopeSwitch/（含 workNoteOf）
  Button/  Icon/（Icon、icons.tsx）  StateSquare/（StateSquare、StateDot、StateWord）  Menu/（Menu、MenuItem）  Seg/  Tabs/  SearchField/  FullPageLink/
src/web/maps/    布局纯函数（§12）
src/web/styles/  kit.css、shared.css（§A）
tests/web/components/  tests/web/maps/  tests/web/view-model/
```

规格原稿建议的分组目录（`shell/`、`rail/`、`overlay/`、`ui/` 等）和 `src/web/view/`、`src/web/state/`（Context）没有照做：每个组件一个文件夹，视图规则放在组件旁边，主题和右栏状态放在 `AppShell` 的 `prefs.ts` 和 `usePanel` 里，草稿由页面持有。

## D. 名字对照（规格原稿和页面规格里的名字 → 代码里的名字）

| 原稿里的名字 | 代码里 |
|---|---|
| SquareTree、MapPane、TaskThumb | `MapThumb`（+ `TreeRow`） |
| MapTools | `MapToolbar` |
| CancelConfirm、StopConfirm、DispositionConfirm | `ConfirmCard` |
| EmptyNote、ReadErrorLine | `PageLoading`、`PageReadError`（或页面自己的一行） |
| StaleBar | `ConnectionNote` |
| LineRow、WorkLineRow | `RailLineRow` |
| GoalList、GoalRows、GoalSection | `RailGoals` |
| WorkLineList、LineSection | `RailLines` |
| LineViewHeader | `LineHead` |
| LineRows | `LineRecord` |
| LineDock | `LineComposer`（或 `dockSlot` 的卡） |
| PageFoldRows | `FoldRow` |
| Legend | `MapLegend` |
| FindResults | `MapSearchResults` |
| WorkLineTracks、ActivityCalendar、YearCalendar、Dag | 没有共用组件：只在任务图页（`pages/TaskMap/Track.tsx`、`DagView.tsx`，纯计算在 `maps/`）；主对话右栏的轨道不画 |
| DecisionStepForm | 需要你决定页的 `CardStep` |
| MainComposer、DoneComposer、PlanComposer | 各页用 `Composer` 组装 |
| AutonomyMenuContainer（12-01 的代码和页面规格） | `useAutonomyMenu`：容器组件 12-03 删了，页头自己画 `AutonomyMenu`（决定 121-178 W1） |
| 单张卡的“标为已读” | 没有了：段头和请知悉卡脚的“全部标为已读（n 条）”，`useSeenAll`、`SeenAllConfirm`（§14） |
| `AppShell/SplitHandle`（外框内部，`side`） | `components/SplitHandle`（通用件，`axis`、`dir`、`label`、`title`，§19；决定 121-178 第 3 包） |
| `useWidth`、`useBigSplit`（`AppShell/prefs.ts`） | `useSize`、`useShare`（§1） |
| `LongText`（节点详情）、`Folded` / `factFolds` / `.dc-fold`（决定卡详情） | `Text/Fold`（§16，W9） |
| `DagLegend`、`OutlineLegend`、`TrackLegend`、`ArchSide` 的 `Legend`、各页内联的图例块 | 共用 `MapLegend` 浮层，内容在 `pages/TaskMap/legend.tsx`、`pages/ArchOverview/legend.tsx`、`thumbLegendOf` 和各页（§12） |
| `RAIL_KEYS`（外框）、`isSendKey`（Composer） | `Help/keys.ts` 的 `KEY_ROWS`、`keyIs`（§22） |
| 图标 `external`（↗）、`panelHide` | 删了：站内不用 ↗，“整页查看”这类用 `maximize`；两个右栏开关都是 `panel`（§15） |
| 原生 `title`（纯图标按钮） | `Tip`（§21） |

## E. 已定和待定

- **Q1 adapters 出 `.dc.html` 地址**：已定，地址由 `src/web/hrefs.ts` 统一出（`hrefOf`、`linePageHref`），组件只收 `to`。
- **Q2 项目名和项目菜单**：已定，项目名读 bootstrap（裁定 11）；项目菜单（第 11 批）这次不做，排在切换之后。
- **Q3 没有目标栏的页显示断流**：已定，每页都显示，放在中栏顶（裁定 10）。
- **Q4 地图查找框的 Esc**：已定，统一成“第一次清掉查找词并收起结果，第二次离开输入框”（裁定 12）；需要你决定页清词时连冲突点亮一起清。
- **Q5 地图布局函数先合一份**：已定，单开了地图布局包（阶段 A），合成 `src/web/maps/`，再做组件。
- **Q6 主题跨页**：已定，存本机，全局（裁定 15）。
- **Q7 菜单点外面关**：已定，Esc 关，点外面不关（照旧板，lead 定）。
- **Q8 示例模式**：已定，示例数据不搬；没有令牌显示“没连上 Host”；钉“没有令牌显示示例”的旧测试随旧页删（裁定 5）。
- **Q9 `aria-current` 还是 `aria-pressed`**：已定，左栏目标行用 `aria-current`。
- **Q10 依赖规则**：已定，UI-WORKBENCH 那句“除此之外不引入别的依赖”由决定 121-174 改掉（见 README“来由”）。
- **Q11 `src/web` 的边界登记**：已定，新模块 `Web` 只依赖 Contracts，并存期 `Ui` 暂时依赖 `Web`（裁定 2），地基包里登记。
- **Q12 计划页的气泡不画引用**：**待定**。共用 `UserBubble` 有引用就画；计划页现在只传字。
- **成员页自己组装 `LineView`**：**待定**（同 [pages/member.md](pages/member.md)）。
- **第一批打磨（决定 121-178）**：施工中的裁定见 [polish.md](polish.md) 文末“施工中的裁定”，这里不重抄。
- **第二批打磨（决定 121-178 第 3、4、5 包）**：同上，见 [polish.md](polish.md) 文末“施工中的裁定（第二批）”。

另外各阶段 lead 定的：右栏分隔按 → 变窄；确认卡焦点照任务图那份；全取消组 `s-cancelled`、空组 `s-none`；左栏两段词照 view-model 的 `lineStatusView`；线视图四处行为差别收，线读失败又从没读到过时补一行读失败的字；决定卡由页面传各块，`revision_conflict` 各页都重读；文件页取计划 = 交付那份；收进 api 的一小包（目标栏的几句失败字和 `logReadError` 进 `error-text`、`useCoreQueries` 进 hooks、`orNull` 进查询键、卡的写口做成 api 的通用写 hook `useCheckedWrite`、`usePanel` 加 `show()`、`NavLine` 加注意力码、星期按真年份算、`hrefs` 挪进 `src/web/hrefs.ts`）；线视图三处比线自己状态的中文词这次不动；“负责”是桩时不画（主对话、交付页交切换包做）。

## F. 来源

- 规格原稿：共用组件清单（11-30，Opus 起草，只读调查 be2163fc 的十块画板：方法切出来去空白算哈希比同不同，模板块用 diff 比）。
- 旧画板 `src/ui/boards/*.dc.html` 和 `src/ui/boards/kit.css`（kit.css 已搬到 `src/web/styles/kit.css`；画板已删，见 be2163fc）。
- 施工：底座组件包（S0：外框、按钮、图标、状态方块、菜单、开关、页签、查找框、整页链接、悬停卡、确认卡）、地图布局包（S2a）、左栏页头目标栏包（S1）、线视图包（S3）、对话和决定卡包（S4）、右栏和地图组件包（S5）、收进 api 的小包（A1）、地图补齐包；两次合并时按 lead 12-01 的条目统一。
- 第一批打磨（12-03，决定 121-178，[polish.md](polish.md) 第 1、2 包）：浮层交给 Floating UI（`FloatingCard`）、停靠区（`Dock`）、窄处的“…”（`MoreMenu`）、页头只缩一处、全部标为已读（`useSeenAll`）、文字件（`Text/`）、消息按发送方画。
- 第二批打磨（12-03，决定 121-178，[polish.md](polish.md) 第 3、4、5 包）：通用分隔件（`SplitHandle`）、地图的框（`MapFrame`）、图例浮层（`MapLegend`）、节点详情摘要在前、一个折叠件（`Fold`）、决定卡的“详情”页签（`CardDetail`）、正文列（`ReadColumn`）、提示条（`Tip`）、快捷键和教用法（`Help`）、一个东西一个图标。
