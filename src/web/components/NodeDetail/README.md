# NodeDetail/：节点详情

地图下面、节点页上的节点详情（`section.detail`，`Main.dc.html:1963-2028`，Main = Decide = Done 那份：已固定列表和标记、关系里的行、页面自己的动作）。任务图整页（`TaskMap.dc.html:609-746`）也用这一份，它多出来的块放进三个位里。一个任务的 `graph/detail` 读也只在这里一份。

- `NodeDetail`（`NodeDetail.tsx`）：`page` 为真是节点页（`.is-page`），给了 `onClose` 才画关闭（字可换，任务图页固定着时写“关闭并取消固定”）。`agent`、`sem` 给 null 就不画那一行，`agent` 也可以不给（没有真负责人的页：目标页，lead 12-01 第 7、8 条）；不给 `acts` 就不画 `.d-acts`（任务图页自己画确认卡、停止和动作）。三个位：`notes`（状态行下面的几行）、`rows`（关系后面的行：任务图页的架构、参与）、`children`（列表后面：任务图页的更多、确认卡、动作、失败字）。
- `detailFileOf(path, listing, changed, open)`：详情里一个路径怎么画（原 `axFileItem`）：文件打开文件页，目录在“文件”里展开，改动过的文件多一个“看 Diff”，仓库里还没有的路径只是字。还没读到文件清单时一律当文件。
- `read.ts`：任务详情的读（原 boot `readNodeDetail`，任务图页原来的那份搬过来）。`readNodeDetail` 读 `graph/detail` 的 summary，再并行读参与和风险各最多 10 页，实际改过的文件按各自工作区的 HEAD 读未提交行数（合计最多 100 个），要给路径或模块起名时读架构目录，再读处置改动所在计划的采纳时刻；转换交给 view-model 的 `adaptTaskMapDetail`。`useNodeDetail` 是右栏用的读：只在选中一个任务时读，读失败就只显示树上的详情（N12）。任务图页自己的附加读（节点审核、失败事实、轮次链、异常锚点、同模块门）还在它的 `queries.ts`，借这里的 `nodeOf`、`optional`、`acceptedAtText`。
- `node-views.ts`：详情说什么（旧画板数据模式）。`taskTreeDetail`：树上的任务（依赖、后续、计划要改的文件）或组（目标列阶段、阶段列批次或进行中的任务，最多 8 个）；`archTreeDetail`：架构节点（改它的任务、依赖“—”、路径）；`withReadDetail`：读回来的详情叠在树的详情上（状态字和关系换成读到的，关系的行照样能点、悬停画线）。负责和语义没读到写“—”（lead 11-12 第 12、17 条）；任务列表里没开始的任务空心。
- `MapNodeDetail`（`MapNodeDetail.tsx`）：右栏地图下面和节点页的详情（主对话、需要你决定）。选中任务时读详情；动作是页面自己的第一个（主对话“在对话里问”，需要你决定“打开决定卡”）、列在文件清单里的架构文件“打开文件”，地图下面再加“进入这一层”（组，且不是现在画的那一层）、“新标签打开”、“固定/取消固定”和这张图的其他固定节点；节点页没有这些。文件清单和改动只用 文件、Diff 页签已经读到的，不为详情另读。`owner` 给 false 时不画“负责的 Agent”（需要你决定；主对话照旧写“—”）。

`index.ts` 是对外导出。
