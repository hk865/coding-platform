# AuxPanel/：右栏

右栏的内容（放在 `AppShell` 的 `<aside class="panel">` 里）：页签条、任务图/架构图页签的地图（页面传进来）、文件、文件页、命令、Diff，地图下面或节点页上的节点详情（页面传进来）。规格：共用组件 §11。DOM、类名、文字照 `Main.dc.html:1376-2029`；文件页以 Plan = Done 那份为准，命令行合并 Main 的运行提示和 Goals 的忙态、失败字。

| 文件 | 做什么 |
| --- | --- |
| `AuxPanel.tsx` | 展示层外壳：页签条 + 当前页签的内容 + 节点详情。 |
| `AuxTabStrip.tsx` | 页签条：任务图、架构图不能关；工具页签、文件页、节点页带 ×；+ 菜单（S0 的 `Menu`，Esc 关）；放大/还原、隐藏右栏；放大时“草稿里 n 条引用”。 |
| `FilesTab.tsx` | 文件：目录树（每个目录先显示 100 个，“再显示 100 个”），改动的文件带 git 的增删数。 |
| `FilePage.tsx` | 文件页：查看/编辑、点行号选行（Shift 选一段）、引用到草稿、保存、磁盘改过时的冲突条（重新载入、比较、仍然保存、先不保存）。选中和编辑开关是组件自己的状态。 |
| `CommandsTab.tsx` | 命令页外壳 `CommandsTab` 和一行 `CommandRow`。 |
| `DiffTab.tsx` | Diff：改动的文件、头一行、逐行区或原因。 |
| `views.ts` | 纯规则（`auxTabsOf`、`newTabItemsOf`、`cmdNumberOf`、`isCommandTab`、`fileRowsOf`、`diffRowsOf`、`commandRowViewOf`、`commandNoteOf`）：页签名（同名文件用最短的不同上级目录区分）、+ 菜单、文件树的行、Diff 的行、命令行的显示、命令页的说明行。 |
| `useAuxState.ts` | 右栏自己的状态，由页面持有：开着哪些页签、当前页签、展开的目录、Diff 选中的文件、比较、文件草稿和保存状态、Diff 只看哪些文件（`diffOnly`：Main 的节点审核卡只看这一步的文件，过滤在同一次 `files/uncommitted` 的结果上，`null` 撤掉）。节点详情里的文件链接用它的 `openFile`、`revealDir`、`openDiff`。 |
| `queries.ts` | 读（`useWorkspaceChanges`、`changesNoteOf`、`checkedNoteOf`、`useFilePageRead`、`useDiffView`、`useInstalledChecks`、`useCommandRun`）：`files/list` + `files/uncommitted`（前 100 个）、`files/read`（文件页和 Diff 两侧）、`verification/installed-checks`、`commands/read`。一个接口一个 `useCoreQuery`；新旧由变化流的失效表管。 |
| `actions.ts` | 写（`useSaveFile`、`useCommandWrites`）：`files/save`（`source_stale` 留码画冲突条，并先重读项目）、`commands/start`、`commands/stop`。失败的字取 `api/error-text.ts`。 |
| `AuxPanelContainer.tsx` | 连上数据的容器：只读当前页签要的；命令页的句柄按行键记在本页。 |
| `index.ts` | 对外导出。 |

## 怎么用

```tsx
const aux = useAuxState();            // Goals 传 'arch'
const panel = usePanel();
<AuxPanelContainer aux={aux} scope={scope} panel={panel} quotes={quotes} map={<地图 />} detail={<NodeDetail … />} />
```

`quotes` 是页面输入框里的引用：总数（放大时显示）、某个文件的条数（文件页的提示）和加一条；没有输入框可引用的页（Decide）传 `null`，文件页就不画“引用到草稿”（lead 12-01）。

## 不在这里

- 任务图、架构图页签里的地图和语义联系列表由页面组好传进来（地图的小件在 `MapToolbar/`、`MapSearch/`、`MapThumb/`、`MapLegend/`、`Crumbs/`、`ScopeSwitch/`）。
- 右栏的轨道（Main 的“轨道”视图）在数据模式下是“还没接通”，按裁定 9 不画。
- Done 文件树的“新增”标记只在示例数据里有，不搬。
