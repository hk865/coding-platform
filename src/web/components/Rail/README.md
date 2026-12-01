# src/web/components/Rail/：左栏

六个有左栏的页（main、plan、decide、done、member、chain）共用的左栏（共用组件规格 §2）。放在 `AppShell` 的 `<nav class="rail">` 里。

| 文件 | 负责什么 |
| --- | --- |
| `rail-view.ts` | 纯函数 `railViewOf(nav, 选项)`：从 `adaptNav` 的 `NavData` 出左栏各行。点了做什么由页面给（`pickGoal`、`pickLine`、`openInbox`），没给的行是链接（主对话那一行在 Main、Plan 以外链到主对话，Chain 的秘书线也链到主对话；Member 的目标行是静的；Plan 给 `ownGoal`：本页的目标是静的亮行，开着线时是回主对话的按钮，未来目标是静的，其余链到 Main；`decideCount` 让“需要你决定”只数本目标的卡）。线的卡统一用 `railCardOf` 的四行（负责、正在做或原因、最近一步、叫醒）；行上的词是两段词 `railWord`；状态字的颜色 `lineTxOf`（关注按 `NavLine.attention` 的码判断，不比字）；Main 的“只在点了才重排” `keptLineOrder`。`linkGoalId`：左栏去别页的链接（秘书（主对话）、线的成员页、收件箱去 Main）带的目标，默认是 `goalId`；Decide 的 `goalId` 是队列筛选，所以给导航选中的目标（原 boot `linksGoal`）。 |
| `queries.ts` | 导航读 `readNav`（照 boot.ts `readNav` 搬来；翻页的读最多 1000 页，同 boot：按目标找工作区（`scopeOfGoal`，设置页也用它定项目），没给目标时选第一个没结束的；目标列表、线、参谋队列、收件计数并行读）；`useNav`/`useNavData`：每页每个目标一个组合查询，左栏、目标栏、自治档菜单共用；`useArchivedLines`：已归档的线，只在展开时读（不重读 `lines/list`）。 |
| `RailContainer.tsx` | 连上数据的左栏：项目名读 bootstrap（裁定 11），“设置”带这一页的查询，已归档展开时才挂读取器，`keepOrder` 给 Main 用。读到之前只画项目名和底栏。 |
| `Rail.tsx` | `Rail`（整栏）和 `RailProject`。 |
| `RailInbox.tsx`、`RailGoals.tsx`、`RailLines.tsx`、`RailLineRow.tsx`、`RailFoot.tsx` | 各段。`RailLines` 有两种样子：`list`（名字后面跟词，已归档名单在折叠行下面的框里）和 `twoLine`（词在名字下面，已归档的线跟在折叠行后面）。悬停卡一次只开一张，打开时在 `.rail` 里量朝上朝下。 |
| `RailTarget.tsx` | `RailRowControl`：一行是按钮还是路由链接，内容一样。 |
| `index.ts` | 对外导出：`Rail`、`RailContainer`、`readNav`、`useNav`、`useNavData`、`railViewOf` 和类型。 |

页面怎么用：`<AppShell rail={<RailContainer page="main" goalId={…} currentLineId={…} pickGoal={…} pickLine={…} openInbox={…} keepOrder />} …/>`。成员页另给 `lineName`（开着的线的行名：执行者前缀 + 模块，Member:2866-2868）和 `cardRows`（线卡第五行“建它的”，`role-lines/read`）。
