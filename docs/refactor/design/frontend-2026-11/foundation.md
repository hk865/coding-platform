# 前端地基（foundation）

规格和落地（11-30 起草、12-01 按代码更新，lead 裁定见 README）。

**待定**（§11 逐条写）：
- C2：界面手抄的读模型类型和常量还在 `src/web/view-model/` 里。裁定 2 说“按页用到哪个挪哪个”，十页做完一个也没挪。什么时候收、谁收，没定（§1.3、§1.4）。
- `commands/read` 只在同一个 `commandId` 的通知时重读：现在按项目判，同项目任何命令的通知都让它重读。lead 在 F1 时说以后再细，细到什么形状没定（§3.6）。

**定了、还没做**：
- 在真世界里记一轮通知的 kinds 分布，看 `other` 有多宽（裁定 6，§3.6、Q9）。地基包没记，页面包也没记。
- `tests/architecture/production-reach.test.ts` 的 `LATER_USER` 里那条 `frontend-2026-11 package [SP]\d` 写法换成决定号（lead F1 裁定：落地时换）。现在还在（§5.1）。
- 两份 `tsconfig.web*.json` 去掉 node 类型（lead F1 裁定：先留到 C2/C3 收完，§5.3）。
- 切换（裁定 22）：另一棵树上在做（§8.2）。

这份文件只管“地基”：接口客户端、类型、令牌、变化流、查询缓存、Host 怎么发新界面、仓库接入、依赖版本、测试工具、从旧到新的切换。每页长什么样写在 [pages/](pages/)，共用组件写在 [components.md](components.md)。章节编号沿用规格原稿，代码注释里的“foundation §n”指这里。

---

## 0. 做成的样子

### 0.1 目录

| 位置 | 管什么 |
|---|---|
| `src/web/index.html` | Vite 入口：令牌 meta 的占位符、字体外链、`#root`。 |
| `src/web/main.tsx` | 在 React 外面调一次 `createBrowserRuntime`（令牌、客户端、查询缓存、ChangeHub），再挂 `<App/>`。 |
| `src/web/App.tsx` | `createBrowserRouter`（`basename` 是 `/workbench`）加 `ApiProvider`。 |
| `src/web/routes.tsx` | 路由表，从 `WORKBENCH_PAGES` 生成。`/` 和不认识的段都转到 `main`，保留查询和锚点。所有页面都在 `HostGate` 后面，第一次进页时才加载。 |
| `src/web/pages/rebuilt.ts` | `REBUILT_PAGES`：十个路由各自的懒加载入口。 |
| `src/web/hrefs.ts` | 拼页面地址的唯一地方。 |
| `src/web/api/` | 接口层：`client`、`token`、`change-stream`、`change-hub`、`invalidation`、`query-keys`、`query-client`、`runtime`、`hooks`、`error-text`。 |
| `src/web/view-model/` | 原来的 `src/ui/adapters`，整个搬来，纯函数；另有 `values.ts`、`not-connected.ts`。 |
| `src/web/components/` | 共用组件（[components.md](components.md)）。`status/` 是页面状态小件。 |
| `src/web/maps/` | 地图布局的纯函数。 |
| `src/web/styles/` | `kit.css`（旧画板的全局样式，原样搬来）、`shared.css`（几块板重复的规则）。 |
| `src/contracts/host-http.ts` | Host 和前端共用：传输常量、bootstrap、变化流类型、路由名、页面表 `WORKBENCH_PAGES`。 |
| 仓库根 | `vite.config.ts`、`vitest.config.ts`、`vitest.e2e.config.ts`、`tsconfig.web.json`、`tsconfig.web-test.json`。 |
| `tests/web/` | `api/`、`components/`、`maps/`、`pages/`、`view-model/`、`helpers/`，加 `routes.test.tsx`、`status.test.tsx`。12-01 共 53 个文件、507 项。 |
| `tests/e2e/` | 真 Host + Chromium：`smoke.test.ts` 加每页一份，11 个文件、12 项。 |

### 0.2 结构图

```mermaid
flowchart LR
  subgraph Browser["浏览器（一个页签）"]
    Entry["main.tsx：createBrowserRuntime"] --> App["App.tsx：路由和 ApiProvider"]
    App --> Gate["HostGate：没令牌 / 读 bootstrap"]
    Gate --> Pages["pages/*：十页，懒加载"]
    Pages --> VM["view-model/*：纯函数"]
    Pages --> Hooks["api/hooks.ts：读写 hook"]
    Hooks --> QC["api/query-client.ts：查询缓存"]
    Hooks --> Client["api/client.ts：HostClient"]
    Client --> Token["api/token.ts：TokenSource"]
    Stream["api/change-stream.ts：fetch 读 SSE"] --> Hub["api/change-hub.ts：ChangeHub"]
    Hub -- "按项目和 kinds 失效（api/invalidation.ts）" --> QC
    Stream --> Token
  end
  Contracts["contracts/host-http.ts：常量、类型、路由名、页面表"]
  Client -- "POST core/*、settings/*；GET bootstrap" --> Host["Host：src/app/server.ts"]
  Stream -- "GET changes" --> Host
  Host -- "页面路由回 index.html（带令牌）；assets/ 只发 manifest 里的" --> Entry
  Contracts -.-> Client
  Contracts -.-> Host
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Contracts,VM shared
```

蓝框是新旧两边共用的：`contracts/host-http.ts` 由 Host 和前端共用；`view-model/` 在并存期由旧运行时和新页共用（§8.3）。

### 0.3 读和写（一览）

- 页面只经 `api/hooks.ts` 读写。只有 `api/client.ts` 和 `api/change-stream.ts` 碰 `fetch`。
- 读：
  - `useBootstrap`：工作区、项目、`changesHead`。
  - `useCoreQuery`：一条核心路由的一次读。可以标 `final`（已结束 Run 的步骤），可以设 `refetchInterval`（活 Run 的步骤每 5 秒）。
  - `useCoreQueries`：同一条路由读好几份输入。可以 `orNull`（回 `not_found` 算 `null`，不算失败，键里另记一位）。
  - `useSettingsQuery`：设置快照。
  - `usePageQuery`：一页的组合读，读过哪些项目和路由会记账（§3.5）。
- 写：
  - `useGraphWrite`：`graph_write` 路由，默认只认 `committed`。
  - `usePlainWrite`：`plain` 路由，`accept` 必须写明认哪些状态。
  - `useSettingsWrite`：设置写，回答里的快照直接进缓存。
  - `useCheckedWrite`：决定卡的写口（原来的 `useCardWrite`），回 `{ok, value}` 或 `{ok:false, error}`，不抛。
  - 写成功后，让这个项目的读重读一次；变化流随后也会来通知，串行环会合并。
- 状态：`useStreamStatus`、`useRereadError`（给横条用）。
- 路由：核心路由 124 条、设置路由 9 条，加 `bootstrap` 和 `changes` 两个入口（§1.2）。

### 0.4 共用的件

- `src/contracts/host-http.ts`：Host 的页面回退、资源集合和前端的路由表都从同一张 `WORKBENCH_PAGES` 生成。
- `src/web/components/status/`：`NotConnected`、`PageLoading`、`PageReadError`、`ConnectionNote`、`HostGate`（[components.md](components.md) §13）。
- `src/web/api/error-text.ts`：失败文字表。旧 `boot.ts` 改成从这里 import，新旧只有一份。
- `src/web/view-model/`：旧运行时和新页共用一份（`Ui → Web`，§8.3）。
- `tests/web/helpers/`：场景假 Host、可控变化流、`renderRoute`、真 Host 夹具（§7）。

### 0.5 和规格稿有意不同的地方

1. 任务图的路由段是 `tasks`，不是 `task-map`（裁定 3）。
2. 版本按裁定 1：vite 钉 8.3.1（锁文件里已有），不是 8.3.8；user-event 用 14.6.10；浏览器测试用 `playwright` 库，不装 `@playwright/test`。
3. 两份 `tsconfig.web*.json` 都带 node 类型（规格写不带）。原因：view-model 经类型 import 碰到的 contracts 文件用了 `Buffer`、`node:crypto` 的类型。浏览器包里仍然不许有 `node:`，由 Vite 插件拦（§5.4）。lead 认了，留到 C2/C3 收完。
4. 首读被 `not_found`、`forbidden` 拒绝时不自动重读，等“重试”或变化通知（lead F1b 裁定 ②，A1 包做）。规格写的是“首读失败也 2 秒后再读”。
5. 后台页签关流、被 429 拒时每 15 秒全读一次（裁定 6）。规格把这两条列为疑问。
6. 场景模块的类型声明放在 `tests/web/helpers/scenes.d.ts`，不在 `tests/ui/scenes/`。
7. `ConnectionNote` 只有中栏顶部一种放法（裁定 10）。
8. `SettingsRouteSuffix` 暂时是 `string`。
9. api 多了 `useCoreQueries`、`useCheckedWrite`、`useRereadError`、`useApi`/`ApiProvider`。`useCoreQuery` 和 `useCoreQueries` 的键、ready 检查、`final`、`orNull` 收在一个 `coreRead` 里。
10. `test:web` 是 `vitest run tests/web --maxWorkers=2`（规格写按 project 选）。
11. `LegacyPage` 已删：十页都是新页（第二次合并裁定 1）。旧画板仍由 Host 按旧名发（裁定 21）。
12. 原稿数的 123 条核心路由漏了 `queries/resolve-unknown`：成员页的“核对未知结果”用它，路由名来自 Host 给的控件，所以按字面量 grep 时没数到。现在是 124 条。

---

## 1. 接口清单

### 1.1 传输层（四种入口）

常量都在 `src/contracts/host-http.ts`。

| 入口 | 方法 | 请求 | 令牌 | 成功 |
|---|---|---|---|---|
| `/api/real/core/bootstrap` | GET | 无体 | 头 `x-platform-token` | 200，`BootstrapResponse`（不包 `status`） |
| `/api/real/core/changes` | GET | 头 `last-event-id`（可无） | 同上 | 200，`text/event-stream` |
| `/api/real/core/<route>` | POST | JSON：`{scope, input}` 或 `{scope, request:{input, meta}}` | 同上 | HTTP 200，体里的 `status` 按路由定 |
| `/api/real/settings/<route>` | POST | JSON：体就是 input | 同上 | 200，`{status:'ready', value}` |

- 路由不在表里：404 `{code:'not_found', reason:'unpublished core route …'}`。方法不对：405。
- 失败一律是 `{status:'rejected', code, reason, …}`。HTTP 码由 Host 的 `statusForCode` 按 code 给：`invalid` 400、`forbidden` 403、`not_found` 404、`revision_conflict`/`idempotency_conflict`/`dependency_blocked`/`cycle`/`busy`/`source_stale`/`incomplete` 409、`capacity` 429、`unsupported` 501、`unavailable` 503、`cancelled` 408。
- **但是**路由自己的结果哪怕是拒绝，也按 HTTP 200 发回。所以客户端同时看 HTTP 码和体里的 `status`。读的结果还可能是 `{status:'not_found'}` 或 `{status:'not_ready', …}`：不是拒绝，也不能当成功。
- 体超过 1MB：413 `capacity`。请求超时 120 秒。
- 同源检查：`Host` 头必须是本机回环加本端口；有 `Origin` 时必须同源。

**写入请求的 meta。** `graph_write` 的 `meta` 是 `{ requestId, expected: [{ref, revision}] }`。
- `requestId` 一次点击一个。重试同一次点击要用同一个（例如断线后重发的节点审核）。
- `expected` 取自上一次**成功**读到的数据，点击后不另读。重读失败时 TanStack 保留上一次成功的 `data`，所以天然满足。

### 1.2 界面用到的路由（逐条）

原稿按旧界面里的引号字面量 grep 出来。种类取自 `src/app/core-routes.ts` 的 `CORE_ROUTE_SPECS`。12-01 按 `src/web` 再核一遍：原表 123 条都还在用，另加漏数的 `queries/resolve-unknown`。

“成功状态”是界面认的那个：`readyValue` 认 `ready`，`committedValue` 认 `committed`，其余用 `acceptedReply` 或页面自己判（`queued`、`released`、`needs_decision`；`decisions/answer` 认 `committed`，或 `ready` 加内层 `committed`）。“推导自”是回答类型从哪个端口推导（`src/app/core-http-types.ts` 的 `SecondArgument`/`MethodResult`）；“只在 `CoreRouteBindings`”表示没有别名，类型只在 `src/app/core-routes.ts` 的绑定方法上。

| 路由 | 种类 | 成功状态 | 推导自 |
|---|---|---|---|
| `activity/backfill` | plain | ready | WorkflowPort (business/workflow/ports) |
| `activity/calendar` | plain | ready | ActivityReadPort (core/work-graph/views/activity-read-model) |
| `activity/runs` | plain | ready | ActivityReadPort (core/work-graph/views/activity-read-model) |
| `activity/track` | plain | ready | TrackReadPort (core/work-graph/views/track-read-model) |
| `architecture/change-scope` | plain | ready | ArchitectureChangeScopePort (core/work-graph/views/architecture-change-scope-reader) |
| `architecture/find` | plain | ready | ObservedArchitecturePort (core/work-graph/architecture/contracts) |
| `architecture/observation-state` | plain | ready | 只在 `CoreRouteBindings` |
| `architecture/proposal-batch-files` | plain | ready | ArchitectureProposalService (core/work-graph/architecture/proposal-service) |
| `architecture/query` | plain | ready | ObservedArchitecturePort (core/work-graph/architecture/contracts) |
| `architecture/read` | plain | ready | ArchitectureCatalogPort (core/work-graph/architecture/catalog-contracts) |
| `architecture/semantic-flows` | plain | ready | SemanticLinksReader (core/work-graph/notes/semantic-layer-read) |
| `architecture/semantic-links` | plain | ready | SemanticLinksReader (core/work-graph/notes/semantic-layer-read) |
| `architecture/semantic-links/check` | plain | ready | SemanticLinksReader (core/work-graph/notes/semantic-layer-read) |
| `architecture/work-scope` | plain | ready | ArchitectureWorkScopePort (core/work-graph/views/architecture-work-scope-reader) |
| `autonomy-rules` | plain | ready | AutonomyRulePort (core/work-graph/tasks/autonomy-rule-service) |
| `autonomy-rules/create` | graph_write | committed | AutonomyRulePort (core/work-graph/tasks/autonomy-rule-service) |
| `autonomy-rules/revoke` | graph_write | committed | AutonomyRulePort (core/work-graph/tasks/autonomy-rule-service) |
| `autonomy-rules/update` | graph_write | committed | AutonomyRulePort (core/work-graph/tasks/autonomy-rule-service) |
| `commands/read` | plain | ready | WorkbenchToolsPort (app/workbench-tools) |
| `commands/start` | plain | ready | WorkbenchToolsPort (app/workbench-tools) |
| `commands/stop` | plain | ready | WorkbenchToolsPort (app/workbench-tools) |
| `completion-policies/read` | plain | ready | CompletionPolicyConfigurationPort (core/work-graph/configuration/project-bootstrap-contracts) |
| `controls/read` | plain | ready | 只在 `CoreRouteBindings` |
| `controls/submit` | graph_write | committed | 只在 `CoreRouteBindings` |
| `decisions/answer` | graph_write | committed 或 ready+内层 committed | WorkflowPort (business/workflow/ports) |
| `decisions/candidate-card` | plain | ready | DecisionsCandidateCardRead |
| `decisions/card` | plain | ready | DecisionReadPort (core/work-graph/model/decision-contracts) |
| `decisions/notices/seen` | graph_write | committed | WorkspaceDecisionSettingsPort (core/work-graph/model/decision-contracts) |
| `decisions/queue` | plain | ready | DecisionReadPort (core/work-graph/model/decision-contracts) |
| `executions/brief` | plain | ready | 只在 `CoreRouteBindings` |
| `executions/history` | plain | ready | RuntimeExecutionPort (core/agent-runtime/ports) |
| `executions/list` | plain | ready | ExecutionReadPort (core/work-graph/model/execution-read-contracts) |
| `executions/read` | plain | ready | ExecutionReadPort (core/work-graph/model/execution-read-contracts) |
| `executions/resolve-unknown` | graph_write | committed | 只在 `CoreRouteBindings` |
| `executions/running-commands` | plain | ready | HostRunningCommandsPort (app/core-routes) |
| `executions/steps` | plain | ready | RuntimeExecutionPort (core/agent-runtime/ports) |
| `files/list` | plain | ready | WorkbenchToolsPort (app/workbench-tools) |
| `files/read` | plain | ready | WorkspaceToolsPort (core/workspace/ports) |
| `files/save` | plain | ready | WorkbenchToolsPort (app/workbench-tools) |
| `files/uncommitted` | plain | ready | WorkspaceToolsPort (core/workspace/ports) |
| `goals/accept-delivery` | graph_write | committed | GoalDeliveryPort (core/work-graph/model/goal-delivery-contracts) |
| `goals/accept-partial` | graph_write | committed | 只在 `CoreRouteBindings` |
| `goals/adviser-queue` | plain | ready | GoalAdviserQueuePort (core/work-graph/tasks/goal-adviser-queue-service) |
| `goals/confirm-draft` | plain | committed | GoalConfirmPort (core/work-graph/model/goal-card-contracts) |
| `goals/conflicts` | plain | ready | DecisionReadPort (core/work-graph/model/decision-contracts) |
| `goals/control` | graph_write | committed | 只在 `CoreRouteBindings` |
| `goals/copy-confirm` | plain | ready | GoalCopyPort (core/work-graph/model/goal-card-contracts) |
| `goals/copy-draft` | plain | ready | GoalCopyPort (core/work-graph/model/goal-card-contracts) |
| `goals/delivery` | plain | ready | GoalDeliveryReadPort (core/work-graph/views/delivery-read) |
| `goals/display` | plain | ready | 只在 `CoreRouteBindings` |
| `goals/list` | plain | ready | GoalListReadPort (core/work-graph/model/decision-contracts) |
| `goals/overlap-gates` | plain | ready | OverlapGatePort (core/work-graph/tasks/overlap-gates) |
| `goals/overlap-release` | plain | released | OverlapGatePort (core/work-graph/tasks/overlap-gates) |
| `goals/read` | plain | ready | CoreRouteBindings (app/core-routes) |
| `goals/reorder` | graph_write | committed | GoalSettingsPort (core/work-graph/model/decision-contracts) |
| `goals/settings/set` | graph_write | committed | GoalSettingsPort (core/work-graph/model/decision-contracts) |
| `graph/detail` | plain | ready | NodeDetailReadPort (core/work-graph/model/work-line-contracts) |
| `graph/hover` | plain | ready | NodeDetailReadPort (core/work-graph/model/work-line-contracts) |
| `host/reconcile-report` | plain | ready | 只在 `CoreRouteBindings` |
| `knowledge/commit` | plain | ready | KnowledgeOpsPort (core/work-graph/model/knowledge-ops) |
| `knowledge/problems` | plain | ready | KnowledgeOpsPort (core/work-graph/model/knowledge-ops) |
| `knowledge/recover` | plain | committed | KnowledgeOpsPort (core/work-graph/model/knowledge-ops) |
| `knowledge/recovery-items` | plain | ready | KnowledgeOpsPort (core/work-graph/model/knowledge-ops) |
| `knowledge/status` | plain | ready | KnowledgeOpsPort (core/work-graph/model/knowledge-ops) |
| `lines/archived` | plain | ready | WorkLineReadPort (core/work-graph/model/work-line-contracts) |
| `lines/list` | plain | ready | WorkLineReadPort (core/work-graph/model/work-line-contracts) |
| `lines/page` | plain | ready | WorkLineConversationPort (composition/work-line-conversation) |
| `lines/pin` | graph_write | committed | WorkLineSettingsPort (core/work-graph/model/work-line-contracts) |
| `lines/read` | plain | ready | WorkLineReadPort (core/work-graph/model/work-line-contracts) |
| `main/read` | plain | ready | MainSurfaceReadPort (core/work-graph/views/main-surface-read-model) |
| `materials/open` | plain | ready | MaterialPort (core/work-graph/model/material-contracts) |
| `messages/body` | plain | ready | SessionMailboxPort (core/work-graph/model/communication-contracts) |
| `messages/read` | plain | ready | SessionMailboxPort (core/work-graph/model/communication-contracts) |
| `messages/send` | graph_write | committed | SessionMessageCommandPort (core/work-graph/model/communication-contracts) |
| `messages/view` | plain | ready | SessionMessageCommandPort (core/work-graph/model/communication-contracts) |
| `network/read` | plain | ready | 只在 `CoreRouteBindings` |
| `nodes/commit` | graph_write | committed | TaskNodeCommitPort (core/work-graph/model/task-node-commit-contracts) |
| `nodes/rework` | graph_write | committed | TaskNodeCommitPort (core/work-graph/model/task-node-commit-contracts) |
| `notes/list` | plain | ready | `NoteMemoryReadResult<NoteListResultV1>` (core/work-graph/model/note-contracts) |
| `plans/abandon` | graph_write | committed | RequestCandidatePort (core/work-graph/model/decision-contracts) |
| `plans/apply` | graph_write | committed | PlanTaskPort (core/work-graph/model/plan-contracts) |
| `plans/proposal` | plain | ready | PlanTaskPort (core/work-graph/model/plan-contracts) |
| `plans/propose` | graph_write | committed | PlanTaskPort (core/work-graph/model/plan-contracts) |
| `plans/request-candidate` | plain | ready | RequestCandidatePort (core/work-graph/model/decision-contracts) |
| `plans/versions` | plain | ready | `ReadResult<VersionListPageV1>` (core/work-graph/model/note-contracts) |
| `projects/role-limits` | plain | ready | RoleLimitsPort (core/work-graph/sessions/role-limits-service) |
| `projects/role-limits/set` | plain | ready | RoleLimitsPort (core/work-graph/sessions/role-limits-service) |
| `queries/answer` | plain | ready | QueryJobPort (core/work-graph/queries/contracts) |
| `queries/ask` | plain | queued | LineAskResultV1 (business/workflow/ports) |
| `queries/cancel` | plain | ready | RuntimeExecutionPort (core/agent-runtime/ports) |
| `queries/read` | plain | ready | QueryJobPort (core/work-graph/queries/contracts) |
| `queries/resolve-unknown` | graph_write | committed | 只在 `CoreRouteBindings`（`resolveUnknownQueryRun`）；原稿漏数 |
| `requests/ask` | plain | queued | RequestSubmitPort (business/workflow/request-intake) |
| `requests/read` | plain | ready | MainSurfaceReadPort (core/work-graph/views/main-surface-read-model) |
| `requests/recipient` | plain | ready | GoalSecretaryPort (core/work-graph/tasks/goal-secretary) |
| `requests/select-idea` | plain | queued | RequestSubmitPort (business/workflow/request-intake) |
| `requests/submit` | plain | queued | RequestSubmitPort (business/workflow/request-intake) |
| `role-lines/allocation` | plain | ready | RoleLineAllocationReadPort (core/work-graph/model/session-contracts) |
| `role-lines/operations` | plain | ready | RoleLineOperationReadPort (core/work-graph/views/role-line-operations-read) |
| `role-lines/read` | plain | ready | RoleLineReadPort (core/work-graph/views/role-line-read) |
| `secretaries/handoff` | plain | ready | SessionHandoffWorkflowPort (core/work-graph/model/session-handoff-contracts) |
| `sessions/archive-continue` | plain | ready | WorkflowPort (business/workflow/ports) |
| `sessions/archive-line` | graph_write | ready | WorkflowPort (business/workflow/ports) |
| `sessions/archive-release` | graph_write | committed | SessionLifecyclePort (core/work-graph/sessions/lifecycle-contracts) |
| `sessions/facts` | plain | ready | SessionFactsPort (core/work-graph/model/session-facts-contracts) |
| `sessions/history` | plain | ready | RuntimeExecutionPort (core/agent-runtime/ports) |
| `sessions/reactivate` | graph_write | committed | 只在 `CoreRouteBindings` |
| `sessions/read` | plain | ready | SessionDirectoryPort (core/work-graph/model/session-contracts) |
| `tasks/hold/release` | graph_write | committed | ClaimHoldPort (core/work-graph/model/action-request-contracts) |
| `tasks/query` | plain | ready | PlanTaskPort (core/work-graph/model/plan-contracts) |
| `tasks/requeue` | graph_write | committed（另认 needs_decision） | 只在 `CoreRouteBindings` |
| `tasks/timeline` | plain | ready | TaskTimelineReadPort (core/work-graph/views/task-state-timeline) |
| `unknown-call-reviews/hold` | graph_write | committed | UnknownCallReviewPort (core/work-graph/model/unknown-call-review-contracts) |
| `unknown-call-reviews/release-hold` | graph_write | committed | `WriteResult<UnknownCallReviewReleaseHoldValue>` |
| `verification/installed-checks` | plain | ready | ChecksConfirmationPort (core/work-graph/model/initialization-adoption-contracts) |
| `verification/reverify` | graph_write | committed | 只在 `CoreRouteBindings` |
| `verification/round` | plain | ready | VerificationCoreRouteDto |
| `workflow/driver-read` | plain | ready | CollaborationDriverPort (app/collaboration-driver) |
| `workflow/driver-start` | plain | ready | CollaborationDriverPort (app/collaboration-driver) |
| `workflow/waits` | plain | ready | WorkflowPort (business/workflow/ports) |
| `workspaces/exploration/continue` | graph_write | committed | CoreRouteBindings (app/core-routes) |
| `workspaces/exploration/deepen` | graph_write | committed | CoreRouteBindings (app/core-routes) |
| `workspaces/exploration/stop` | graph_write | committed | CoreRouteBindings (app/core-routes) |
| `workspaces/registration` | plain | ready | ProjectRegistrationPort (core/work-graph/configuration/project-bootstrap-contracts) |

**设置路由（9 条）。** 类型都在 `src/app/host-settings-types.ts` 的 `SettingsRoutes`，快照是 `HostSettingsSnapshot`。

| 路由 | 用在哪 | 回答 |
|---|---|---|
| `snapshot` | 设置页（`useSettingsQuery`），以及经 `view-model/settings.ts` 的 `readSettings` 读设置的地方 | `HostSettingsSnapshot` |
| `workspaces/access` | 设置页 | `{settings, bootstrap}` |
| `checks/withdraw` | 决定卡的“撤回登记检查” | 快照 |
| `automation/save`、`resource-caps/save`、`run-budget/save`、`command-review/save`、`knowledge-local`、`structural-approval/save` | 设置页 | 快照 |

设置写成功时，页面直接用回答里的快照，不另读。Host 回“已保存、尚未确认”时是 `unavailable` 加特定原句，见 §1.5。

### 1.3 类型在哪；界面还手抄了什么

**在哪。**
- 传输常量、`CoreScope`（就是 `MaterialSourceScope` 的别名）、bootstrap 一组、变化流一组（含 `WorkbenchCommandState`）、`CoreRouteKind`、`CoreRouteSuffix`、`WORKBENCH_PAGES`：`src/contracts/host-http.ts`（C1）。`src/app/core-http-types.ts`、`host-settings-types.ts`、`workbench-tools.ts`、`server.ts` 改成从这里 import 或再导出。meta 名 `platform-token` 原来是三处字面量，现在是一个常量 `PLATFORM_TOKEN_META_NAME`。
- 外壳 `CoreRejection`、`ReadResult`、`WriteResult`：`src/contracts/core/results.ts`。
- 每条路由的体和回答：仍由 `src/app/core-http-types.ts` 从端口方法推导。**这一层不挪**：它们是端口的影子，挪了等于把端口搬进 contracts。页面要的回答形状，contracts 里有正本的直接用；没有的沿用 view-model 里声明的窄类型（只声明页面读到的字段）。

**界面手抄的（C2，还没收）。**

| 抄在 | 抄的什么 | 原件 |
|---|---|---|
| `view-model/decide.ts` | `DecisionCardV1`、`DecisionQueueReadV1` 的子集，`noticeKind` 五个字面量，`TaskNodeReviewRowV1` | `core/work-graph/model/decision-contracts.ts`；`goals/delivery` 的读模型 |
| `view-model/decide.ts` | `ASK_ONLY_SOURCES`、`OPTION_REQUIRED_SOURCE_KINDS` | `core/work-graph/communication/decision-service.ts` |
| `view-model/nav.ts` | `NavGoalFacts`（`goals/display` 的事实子集） | `core/work-graph/state/goal-machine.ts` 的 `GoalDisplayV1` |
| `view-model/main.ts` | `GoalFanOutRunReadV1` | `app/goal-fan-out-driver.ts` |
| `view-model/settings.ts` | 设置快照的子集（约 25 个类型） | `app/host-settings-types.ts` |
| `components/LineView/queries.ts` | 咨询的 Query id：用 WebCrypto 重算 SHA-256 | `contracts/query-job.ts`（用 `node:crypto`） |

- 设置页原来抄的六个常量（自动续做、返工上限、职责顺序和上下限）已经由 C3 收掉：拆到 `contracts/task-automation-policy.ts`、`contracts/role-line-duties.ts`，view-model 直接 import。
- 执行链的接续说明词表：C3 以后可以直接 import `contracts/continuation-brief-render.ts`，`view-model/chain.ts` 里的抄写还在不在，没再核对。

### 1.4 往 `src/contracts` 挪的

规矩：contracts 只放类型、纯函数、纯常量。挪完后原处改成 `export type { … } from '../contracts/…'`，调用方不动。先例是 `contracts/task-graph.ts`。

**C1（地基包做了）。** 新文件 `src/contracts/host-http.ts`：
- 常量：`PLATFORM_TOKEN_HEADER`、`PLATFORM_TOKEN_PLACEHOLDER`、`PLATFORM_TOKEN_META_NAME`、`WORKBENCH_PATH`、`CORE_API_PREFIX`、`SETTINGS_API_PREFIX`、`BOOTSTRAP_SUFFIX`、`CHANGES_SUFFIX`、`LAST_EVENT_ID_HEADER`。
- `CoreScope`；bootstrap 一组（`BootstrapWorkspace` … `BootstrapResponse`）；变化流一组（`ChangeKind`、`ChangeEventName`、`ChangeNotice`、`ChangeReady`、`ChangeResetReason`、`ChangeReset`、`WorkbenchCommandState`）；`CoreRouteSuffix`、`CoreRouteKind`。
- `WORKBENCH_PAGES`：页名、路由段、旧文件名的封闭表（§4.2）。

**C2（没做）。** 上节表里的手抄。原计划：
- 决定卡和决定队列的类型、`noticeKind` 和两张来源表 → `contracts/goal-decisions.ts` 或新文件；服务端改成 import。
- `GoalDisplayV1` 一组 → `contracts/goal-display.ts`，`state/goal-machine.ts` 转出（state 只能依赖 contracts，方向是对的）。
- `HostSettingsSnapshot` 和设置写入的输入 → `contracts/host-settings.ts`。先核对它引用的 `PlanProposalRef`，可能要一并挪。
- `GoalFanOutRunReadV1` → contracts。
- 做完删掉手抄。

**C3（地基包做了）。** 让 contracts 的纯函数能进浏览器包：
- 只用 `canonicalJson` 的 contracts 文件改成 import `./canonical-json.js`，不再经 `fingerprint.ts` 带进 `node:crypto`。
- 设置要的常量拆到不带 `fingerprint` 的 `contracts/task-automation-policy.ts`、`contracts/role-line-duties.ts`，原文件再导出。
- 构建加一道闸：Vite 插件遇到 `node:` 开头的 import 直接报错（§5.4）。落地时验过：故意 import `node:crypto`，构建失败。

**可选，没做。** 在 contracts 放一张 `CORE_ROUTE_KINDS`，让前端的 `write()`/`post()` 在类型上防止发错体形。不阻塞。

### 1.5 失败回答，以及按原句匹配的失败文字

**形状。** `CoreRejection = {status:'rejected', code, reason, current?, scopeOwned?, detail?}`（`src/contracts/core/results.ts`）。`code` 是 14 个闭集之一。`detail` 现在只有一种：`CapacityAtCapDetailV1`。另有 `lasting: true` 标记。设置路由多一个 `problems`。

**现在怎么翻（裁定 8）。** 旧 `boot.ts` 里那整张表原样搬进 `src/web/api/error-text.ts`：用脚本按行剪切，没手改。只换两处：`RouteReadError` 换成 `RouteError`；`ACCESS_FIXED_TEXT` 改从 `view-model/settings.ts` import。旧 `boot.ts` 改成从这里 import，所以新旧只有一份。A1 包又加了 `logReadError`（读失败的原文只进 `console.error`）。

| 函数 | 匹配方式 | 例子 |
|---|---|---|
| `READ_ERROR_TEXT` | 只认三个码 | — |
| `WRITE_ERROR_TEXT`、`writeTextOf` | 按码 | — |
| `archiveWriteTextOf` | 3 处前缀 | `archive_unknown_confirmation_required`（已经像码） |
| `gateWriteTextOf` | 1 处 | `already satisfied` |
| `controlWriteTextOf` | 7 处包含 | `Run already ended`、`already fenced by a queued cancel` |
| `reworkWriteTextOf` | 9 处 | `finalize_first:`、`round_chain_limit:`（像码）、`outcome is not known` |
| `planWriteTextOf` | 11 处 | `stopping_affected_work`（码）、`still holds its TaskLease` |
| `attestWriteTextOf` | 2 处 | `does not hold the Host instance lease` |
| `cardWriteTextOf` | 1 处 | `names neither a stored option nor the explicit other selection` |
| `settingsWriteTextOf` | 全等、包含，加“有汉字就照用” | `commandsAllowed requires writeAllowed` |
| `goalControlTextOf` | 3 处全等 | `the Goal is already paused` |
| `reviewWriteTextOf` | 1 处（中文原句） | `已经在等你处理` |
| `deliveryWriteTextOf` | 1 处 | `the delivery was already accepted` |
| `knowledgeWriteTextOf` | 约 15 处（英文包含，中文全等或前后缀） | `this exploration is not stopped` |

旧代码里另有几处散着的匹配（`already reviewed`、`an execution is not settled yet:`）和 view-model 里的两处（设置的“已保存、尚未确认”正则、主对话的 `auto-rework:` 前缀），照旧。

后果：后端改一句措辞，页面就退回通用失败话；设置页会把“已保存，尚未生效”画成失败。

**以后（不在这次，裁定 8、23）。** 后端给 `CoreRejection` 加一个可选的 `cause`，值取自 contracts 里一张闭集字面量表（按 owner 分组，约 45 处产生点，每处 1 行）。界面改成 `Record<cause, 中文>` 查表，删掉按原句匹配；`reason` 留给日志。已经像码的几个（`archive_*_required`、`finalize_first:`、`round_chain_limit:`、`stopping_affected_work`）可以先做。依据是 UI-WORKBENCH 的“Host 只返回码，给人看的文字由界面按码翻译”。

---

## 2. 令牌和连接

### 2.1 Host 怎么发令牌

- 每个 Host 实例一个令牌（32 字节随机数的十六进制）。CLI 只打印不带令牌的地址 `http://127.0.0.1:<port>/workbench/`。
- 发页时注入：
  - `GET /workbench/` 和每个页面路由：读 `index.html`，把占位符 `__PLATFORM_TOKEN__` 换成令牌，`no-store`。
  - 旧画板 `GET /workbench/<名>.dc.html`：在 `</head>` 前插 meta，`no-store`。切换后删。
- 每个 API 请求带头 `x-platform-token`，Host 全等比较。不对回 403 `{code:'forbidden', reason:'the local platform token is missing or stale'}`。
- 令牌不进 URL，不进日志。

### 2.2 旧页怎么重取（只为对照）

旧页第一次连流用 meta 里的令牌；之后**每次**重连都重下整张画板（主对话约 800KB，`no-store`）再读 meta，每 2 秒一次。被 429 拒的页签也这样，其实 Host 没换，不用重取。

### 2.3 新做法

- `src/web/index.html` 放 `<meta name="platform-token" content="__PLATFORM_TOKEN__">`。所有页面路由都由 Host 回这同一个 `index.html`，页面一打开就有令牌。
- `src/web/api/token.ts`：
  - `readDocumentToken(doc)`：从当前文档读；空串或没有就是 `null`。
  - `readTokenText(pageText)`：从页面文字里读 meta。
  - `createTokenSource(initial, fetchPage)`：`current()`、`refresh()`、`onChange(listener)`。同时多次 `refresh` 只发一个请求；令牌真变了才通知。重取只读 `/workbench/`（不到 1KB），不带令牌。
- 什么时候重取：
  - API 请求或流请求回 **403**：重取一次。令牌变了，用新令牌重发这一次；没变，把 403 当真的拒绝交给调用方。403 也可能是范围不允许，这样分得开，不用看原句。
  - 流请求**没回答**（Host 没开）：2 秒后用旧令牌重连。Host 换了实例时会回 403，走上一条。
  - **429**：不重取（Host 没换）。
  - 令牌变了：ChangeHub 全部重读。
- 没有令牌（直接打开构建文件，或 Host 没注入）：整个应用只显示“没有连上 Host。请用启动工作台时命令行打印的地址打开这一页。”，不读任何路由。**没有示例模式**（裁定 5）。

### 2.4 `HostClient`（`src/web/api/client.ts`）

```ts
/** 读到的原样回答；路由各自的成功状态由调用方判（§1.2）。索引签名带着原样的拒绝体。 */
export type RouteReply = { status: string; value?: unknown; code?: string; reason?: string; [field: string]: unknown };

/** 一次失败：HTTP 码不对、体是 rejected，或状态不是调用方认的。带原样的拒绝体（current、detail、lasting…）。 */
export class RouteError extends Error {
  constructor(route: string, code: string, reason: string, httpStatus: number | null,
    rejection: Readonly<Record<string, unknown>> | null);
}
/** 没回答（网络失败）。不是 RouteError，所以写失败的字走通用话。 */
export class HostUnreachableError extends Error {}

export function readyValue<T>(reply: RouteReply, route: string): T;       // 只认 ready
export function committedValue<T>(reply: RouteReply, route: string): T;   // 只认 committed
export function acceptedReply(reply: RouteReply, route: string, accept: readonly string[]): RouteReply;

export type HostClient = {
  post(route, scope, input, signal?): Promise<RouteReply>;        // plain
  write(route, scope, request, signal?): Promise<RouteReply>;     // graph_write：{input, meta}
  settings(route, input, signal?): Promise<RouteReply>;
  bootstrap(signal?): Promise<BootstrapResponse>;
};
export function createHostClient(options: { token: TokenSource; base?: string; fetch?: typeof fetch }): HostClient;
/** 重取令牌时只读 /workbench/。 */
export function workbenchIndexReader(base?: string, fetchImpl?: typeof fetch): () => Promise<string>;
```

- `base` 在浏览器里是 `''`（同源相对地址）；Node 测试传 Host 源地址。
- HTTP 码和体的 `status` 都查。体不是 JSON：算 `RouteError`，码是 `http-<n>`。别的异常算没回答。
- 遇到 403 先 `tokens.refresh()`，令牌变了就重发一次。每次请求最多重发一次。
- `signal` 来自 TanStack 的 `queryFn({signal})`，切页时在途的读自动取消；取消时原样抛出原来的错，TanStack 认得。
- 旧 `src/ui/host-client.ts` 用旧名转出（`RouteReadError`、`readyRouteValue`、`committedRouteValue`、两个令牌读函数），旧代码和新代码判失败用的是同一个类。

---

## 3. 变化流和查询缓存

### 3.1 帧格式（Host 侧）

- 一帧：`event: <ready|change|reset>`，可选 `id: <h0000000001>`，再 `data: <一行 JSON>`，空行结束。心跳是注释 `: hb`，每 15 秒。
- 响应头：`text/event-stream; charset=utf-8`、`no-store`、`connection: close`。
- 同时最多 4 条流，第 5 条回 429 `capacity`。积压超过 64KB 的流被关掉，页面用 `last-event-id` 接着读。
- 续读：请求头 `last-event-id: h<10 位数>`。
  - 等于当前头：只回 `ready`。
  - 在缓冲内（最近 512 条）：每个错过东西的项目回一条合并后的 `change`（`kinds` 取并集），按各项目最后一条的顺序。
  - 太旧、比头还新、格式不对：回 `reset`，`reason` 是 `cursor_too_old`、`cursor_unknown` 或 `cursor_invalid`。
  - Host 每次启动序号从 1 重来。所以换了实例后，旧游标可能落进新 Host 的缓冲，被当成“错过几条”，而不是 `reset`。**这就是每次连上都要全读一次的原因。**
- `data` 的形状：
  - `ready`：`{cursor}`，就是 Host 当前头，和 bootstrap 的 `changesHead` 是同一个值。
  - `change`（提交来的）：`{projectId, cursor, kinds, projects:[projectId]}`，有 `id`。
  - `change`（句柄来的）：`kinds:['driver']` 带 `scope, goalId, taskId`；`kinds:['command']` 带 `scope, commandId, state`。**没有 `id`，不重放。**
  - `reset`：`{cursor, reason}`。

### 3.2 kinds

`ChangeKind` 共 11 个。提交的 kinds 由聚合类型算：

| kind | 聚合类型 |
|---|---|
| `goals` | Goal、GoalPhase |
| `tasks` | PlanRevision、PlanProposal、VerificationRound、Evidence、ReviewWork、ReviewResult，以及所有 `Task…` 开头的 |
| `executions` | Run、ControlIntent、Control、DispatchOutboxEntry、ModelRequestPermit、CoreOperation |
| `sessions` | Session、SessionWorkLink |
| `messages` | SessionMessage |
| `queries` | QueryJob、QueryRun、QueryJobAnswer |
| `project` | Project、Workspace、RoleSpecRevision、ProjectRoleSpecActive，以及名字含 `Policy` 的 |
| `architecture` | 名字含 `Architecture` 的 |
| `other` | 其余全部（注记、决定、知识、闸门、交付确认、核对记录……） |
| `driver` | 协作驱动的内存句柄 |
| `command` | 工作台命令句柄 |

`other` 是个大桶，哪些聚合落进去没逐个数过（Q9）。

### 3.3 旧页怎么处理（只为对照）

- 解析只看 `event` 和 `id`，不看 `data`。所以别的项目的提交、命令句柄的变化，都让本页整页重读。
- 刷新环的规则：首读失败不订阅；每次连上读一次；读的时候来的通知并成读完再读；断流 2 秒后重连、不设上限；已有数据时重读失败 2 秒后再读；首读用 bootstrap 的 `changesHead` 当游标。
- 开着一个在跑的 Run 块时每 5 秒整页重读（Run 的步骤来自 Kernel 会话记录，不是提交，没有通知）。
- 每个页签各开一条流；切页是整页刷新，重下页面、重连流、重读一遍。

### 3.4 新做法：一条流、一个 ChangeHub

| # | 旧规则 | 新写法（`src/web/api/change-hub.ts`） |
|---|---|---|
| 1 | 一个页签一条流 | 单页应用：一个页签一条流，在 `main.tsx` 里开，切页不断。流和 ChangeHub 是 React 外面的单例，`start` 多次调用只算一次（StrictMode 双挂载不开两条）。 |
| 2 | 每次连上读一次 | 每次连上（第一次、重连、页签回到前台）：全部失效，活的立刻重读，不活的标脏。 |
| 3 | 首读失败不订阅 | `HostGate` 读到 bootstrap 才开流，游标用它的 `changesHead`。bootstrap 失败：整页错误加“重试”。 |
| 4 | 通知并成读完再读 | 串行环（下面）。**不用**默认的 `invalidateQueries`：它的 `cancelRefetch: true` 会在一串通知里反复掐断在途的读。 |
| 5 | 断流 2 秒重连、不设上限 | 照旧。页签藏到后台就关流、停计时器（状态 `idle`）；回到前台重连并全读（裁定 6）。 |
| 6 | 429 标“页面太多” | 照旧标，不重取令牌。另外每 15 秒全读一次，页面不再冻住（裁定 6）。 |
| 7 | 已有数据时重读失败，2 秒后再读 | 查询缓存的 `onError`：每个查询最多一个 2 秒计时器，到点时还有人用才重读。首读失败也一样，**除了**首读被 `not_found`、`forbidden` 拒绝：那要等“重试”或变化通知（lead F1b 裁定 ②）。 |
| 8 | 横条：重读失败、页面太多、断流 | `ConnectionNote` 读 `useStreamStatus()` 和 `useRereadError()`，挑字顺序照旧：重读失败的码表字，然后页面太多，然后连接断开；连着的时候不显示。放在中栏顶部（裁定 10）。 |
| 9 | 通知不分项目 | 按 `projectId` 过滤，再按 kinds 查表（§3.6）。`reset`、令牌变了、读不懂的通知：全部。 |
| 10 | 活 Run 块每 5 秒整页重读 | 只给那个 Run 的 `executions/steps` 设 `refetchInterval: 5000`，块关上或 Run 结束就停。已结束 Run 的步骤标 `final`。 |
| 11 | 写成功后整页重读 | 写 hook 成功后让这个项目的读重读；流随后的通知由串行环合并。 |
| 12 | 失败的重读不能当写的 pin | 重读失败时 `data` 保留上一次成功的值，pin 从 `data` 取。 |

**串行环。**

```ts
type Dirty = { all: boolean; projects: Map<string, Set<ChangeKind>> };
let dirty: Dirty = { all: false, projects: new Map() };

async function flush(): Promise<void> {
  if (running) return;                       // 在跑：这次的脏标记留给下一轮
  running = true;
  try {
    while (dirty.all || dirty.projects.size > 0) {
      const round = dirty;
      dirty = { all: false, projects: new Map() };
      await queryClient.invalidateQueries(
        { predicate: (query) => queryAffected(query, round, touches) },
        { cancelRefetch: false },            // 在途的读不掐断
      );
      // 本轮里在途、还有人用的读进 again，下一轮再读一次：“通知时正在读”的那次读完后会再读
    }
  } finally { running = false; }
}
```

- `invalidateQueries` 对在途的查询返回它现有的 promise，读完后 `isInvalidated` 会被清掉；所以在途期间来的通知必须留到下一轮重新失效。`dirty` 换新对象就是做这个。
- 只有“还有人用的”在途读进 `again`，环不会空转。

**流客户端（`src/web/api/change-stream.ts`）。**
- 用 `fetch` 读（`EventSource` 带不了头）。
- `parseFrame` 连 `data` 一起解析；`data` 不是 JSON 时当 `null`（ChangeHub 把读不懂的通知算“全部”）。跳过心跳。
- `last-event-id` 放请求头。2xx 才算连上。
- 结束有三种：`closed`（Host 关了）、`too_many_pages`（429，不重取令牌）、`refused`。403 先重取一次令牌。

### 3.5 查询键（`src/web/api/query-keys.ts`）

```ts
export const qk = {
  bootstrap: () => ['bootstrap'],
  settings: (route, input) => ['settings', route, input],
  /** projectId 在第 2 位，按项目失效时只看这一位；orNull 的读在末尾多一个 'orNull'。 */
  core: (scope, route, input, orNull?) => ['core', scope.projectId, scope.workspaceId, route, input, ...],
  /** 一页的组合读（一个 queryFn 里串着读好几条路由）。 */
  page: (page, params) => ['page', page, params],
};
```

- `input` 进键：TanStack 用稳定 JSON（对象键排序）算哈希，同一个输入同一个键。
- 组合读怎么知道自己读了什么：`usePageQuery` 给 queryFn 一个“记账的”客户端，每次 `post`/`write` 记下 `scope.projectId` 和路由，成功后存进 ChangeHub 的 `touches`（按 queryHash）。还没记过账的，任何通知都算受影响。
- 页面可以自由选：每块用 `useCoreQuery` 读自己要的路由，或者用组合读。裁定 7 要求按接口分查询、互不依赖的读并行，所以各页大多用前一种。

### 3.6 kinds → 要重读的路由（`src/web/api/invalidation.ts`）

依据：每条路由的回答由哪些聚合算出来。只给有把握的窄表，其余一律“全部”（9 个提交 kind，不含 `driver`、`command`）。

| 路由 | 依赖的 kinds | 说明 |
|---|---|---|
| `bootstrap`、`settings/*`、`workspaces/registration`、`completion-policies/read` | project | `bootstrap` 和设置跟着**任意项目**的 `project` 通知重读。设置写直接用回答里的快照。 |
| `verification/installed-checks` | project、tasks | |
| `projects/role-limits`、`role-lines/allocation`、`role-lines/read`、`role-lines/operations` | project、sessions、other | |
| `autonomy-rules` | project、other | |
| `architecture/read`、`architecture/query`、`architecture/find`、`architecture/observation-state`、`architecture/proposal-batch-files`、`architecture/semantic-links`、`architecture/semantic-flows`、`notes/list`、`knowledge/status`、`knowledge/problems`、`knowledge/recovery-items` | architecture、project、other | |
| `architecture/change-scope`、`architecture/work-scope` | architecture、tasks、executions、sessions、other | 含实际改动的文件 |
| `files/list`、`files/read`、`files/uncommitted` | executions、tasks、other | 磁盘上的文件没有专门的通知，只能跟着别的通知重读；自己 `files/save` 后另重读。第二次合并时核过 `files/list` 会跟着重读。 |
| `messages/body` | messages | 读到 `ready` 以后不再重读（裁定 7）。这是“长线一次重读几百个请求”的主要解法。 |
| `materials/open` | — | 读到以后不再重读（裁定 7）。 |
| `messages/read`、`messages/view` | messages、sessions、queries | |
| `queries/read`、`queries/answer` | queries | |
| `executions/steps`、`executions/running-commands`、`network/read` | executions | 活 Run 另有 5 秒轮询；标了 `final` 的（已结束 Run 的步骤）读到以后不再重读。 |
| `executions/read`、`executions/brief`、`executions/history`、`executions/list`、`controls/read`、`host/reconcile-report` | executions、tasks、queries、sessions | |
| `activity/*`、`tasks/timeline` | executions、tasks、queries、goals、sessions | |
| `sessions/read`、`sessions/facts`、`sessions/history` | sessions、executions、messages、queries | |
| `workflow/driver-read` | driver、goals | 驱动状态不在 `goals/display` 里 |
| `commands/read` | command | 现在按项目判：同项目任何命令的通知都让它重读。细到同一个 `commandId` 待定。 |
| 其余全部（`goals/*`、`tasks/query`、`decisions/*`、`lines/*`、`main/read`、`requests/*`、`plans/*`、`graph/*`、`verification/round`、`workflow/waits` …） | 全部 | 组合读模型，拿不准 |

- 不再读的（`messages/body`、`materials/open`、标了 `final` 的）在全读时也跳过，前提是已经读到过。
- 老实说：主对话、需要你决定、计划页读的大多在“全部”那一行，kinds 过滤对它们省得不多。真正省下来的是：别的项目的通知不再触发；`driver`/`command` 句柄通知只碰对应的读；正文和材料不再每次重读。单页应用本身还省掉了“切页整页重读、每页签一条流”。
- 安全网：每次（重）连上、`reset`、令牌变了都全读。表里漏的依赖最多让某块晚一点更新，下一次相关通知或重连就补上。
- 裁定 6 要在一个真世界里记一轮通知的 kinds 分布，看 `other` 有多常见。还没记（Q9）。

### 3.7 查询缓存的默认值（`src/web/api/query-client.ts`）

```ts
new QueryClient({
  queryCache: new QueryCache({ onError: 每个查询挂一个 2 秒计时器，到点还有人用才重读；
                                       首读被 not_found、forbidden 拒绝的不挂 }),
  defaultOptions: {
    queries: {
      staleTime: Infinity,          // 新鲜度只由变化流决定
      gcTime: 5 * 60_000,
      retry: false,                 // 首读失败立刻给错误和“重试”（E3-2 裁定 6）
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: true,         // 被流标脏的，回到页面时再读
    },
    mutations: { retry: false },
  },
});
```

### 3.8 hook 一览（`src/web/api/hooks.ts`）

| hook | 做什么 |
|---|---|
| `ApiProvider`、`useApi` | 把 `createBrowserRuntime` 建好的 `{token, client, queryClient, hub}` 交给组件。 |
| `useBootstrap()` | 读 bootstrap。 |
| `useCoreQuery(scope, route, input, options?)` | 一条核心路由一次读；`scope` 为 `null` 时不读。选项：`enabled`、`final`、`refetchInterval`。 |
| `useCoreQueries(route, reads, {orNull?})` | 同一路由多份输入，每份一个查询。`orNull` 时回 `not_found` 算 `null`（还没写的正文、没有图的目标），不算失败。 |
| `useSettingsQuery(route = 'snapshot', input = {})` | 设置读。 |
| `usePageQuery(page, params, read)` | 组合读，带记账。 |
| `useGraphWrite(route, {accept?})` | `graph_write`。调用方给 `scope`、`input`、`expected`，可选 `requestId`（重试同一次点击时传原来的）。成功只认 `committed`，除非给了 `accept`。 |
| `usePlainWrite(route, accept)` | `plain` 写，`accept` 必填（`ready`、`committed`、`queued`、`released`…，见 §1.2）。 |
| `useSettingsWrite(route)` | 设置写，回答的快照写进 `qk.settings('snapshot', {})`；`workspaces/access` 的回答还带 bootstrap，一并并进缓存。 |
| `useCheckedWrite(send)` | 决定卡的写口：自己判成功条件（例如 `decisions/answer` 的内层 `committed`、断线保留请求号、候选过期先重读），回 `WriteResult`；成功后默认重读本项目，可以关。 |
| `useStreamStatus()` | `{state: 'idle' \| 'connecting' \| 'open' \| 'down', tooMany}`。 |
| `useRereadError()` | 本页活查询里“有数据但重读失败”的那个错，给横条用。 |

一条线一次只发一个写（旧 `withLineWrite` 的规则）属于页面行为：用 mutation 的 `isPending` 灰按钮，再加按键的门闩。放在用到的组件或页面里（`GoalBar`、`LineView`、`AuxPanel` 各自带）。

---

## 4. Host 怎么发新界面

### 4.1 改之前

- 静态目录是 `dist/app/public/workbench/`。`/workbench/<名>` 只发一张封闭白名单里的名字，其余 404 `unknown workbench asset`，不读文件。
- 白名单漏了 `Settings.dc.html`，真 Host 上点“设置”是一页 404 JSON；还留着已删的 `main.js`、`views.js`、`styles.css`。地基包修了（裁定 21）。

### 4.2 现在的路由规则（`src/app/server.ts`）

`WORKBENCH_PAGES`（`src/contracts/host-http.ts`）是唯一的页面表：

| 页 | 路由段 | 旧文件 |
|---|---|---|
| Main | `main` | `Main.dc.html` |
| TaskMap | `tasks` | `TaskMap.dc.html` |
| Plan | `plan` | `Plan.dc.html` |
| Decide | `decide` | `Decide.dc.html` |
| Done | `done` | `Done.dc.html` |
| Member | `member` | `Member.dc.html` |
| Chain | `chain` | `Chain.dc.html` |
| Goals | `goals` | `Goals.dc.html` |
| ArchOverview | `architecture` | `ArchOverview.dc.html` |
| Settings | `settings` | `Settings.dc.html` |

Phone 板不进表，不搬（裁定 19）。

`/workbench` 这一段：
1. `/workbench`、`/workbench/` → `serveIndex`（换令牌，`no-store`）。
2. 只认 GET 和 HEAD，其余 405。
3. `assets/<名>` → `serveWebAsset`（封闭集合，下面）。
4. 段里还有 `/` → 404。
5. `WEB_ROUTES`（从 `WORKBENCH_PAGES` 生成）里的段 → `serveIndex`。
6. 其余 → 旧画板的封闭白名单（并存期，含 `Settings.dc.html` 和 `Phone.dc.html`）。切换后这一步改成旧名 302 到新路由（§8.2）。

- 查询参数不变：`goal`、`lineProject`、`lineSession`、`sem`、`from`、`review`，以及新页加的 `tab`、`card`、`view`、`task`。锚点不变：`#flow=`、`#delivery`、`#live`、`#g-ws`、`#g-auto`、`#g-lim`、`#g-know`。
- `from` 用新名；读到旧值（`Main` 等）照表对上（裁定 3）。
- 未知的段照旧 404 JSON，保持“封闭集合，表达不出目录穿越”。
- 302 时浏览器会把原来的 `#锚点` 带到新地址，旧书签的锚点不丢。

**封闭的资源集合（`serveWebAsset`）。**
- Vite 开 `build.manifest`，产物里有 `.vite/manifest.json`。Host 第一次要时读一次，缓存在这个 server 实例里（Host 跑的是固定的 `dist/`，重新构建本来就要重启）。
- 集合 = manifest 里每个条目的 `file`、`css[]`、`assets[]`，再加每个 `.js`、`.css` 旁边的 `.map`。`.vite/manifest.json` 本身不在集合里，请求它回 404。
- 不在集合里：404 `unknown workbench asset`。manifest 没有或读不了：集合为空，资源全 404，`index.html` 照发。
- 类型按扩展名查一张封闭小表：`.js`、`.css`、`.map`、`.svg`、`.woff2`、`.png`。表外的扩展名不发。
- 缓存：资源 `public, max-age=31536000, immutable`；`index.html` 照旧 `no-store`（里面有令牌）。
- `kit.css` 没有 `url()` 和 `@import`，字体走 Google Fonts 外链，所以眼下不用担心 CSS 引的资源漏进 manifest。

### 4.3 改了什么

**地基包（已落地）：**
- 白名单加 `Settings.dc.html`，删 `main.js`、`views.js`、`styles.css`。
- 新函数：读 manifest 拼集合、`serveWebAsset`、扩展名类型表；`WEB_ROUTES` 回 `index.html`。头注释写明新入口。
- meta 名改从 `contracts/host-http.ts` import。
- `tests/app/R6-host.test.ts`：新页面路由回带令牌的 index、未知段 404、资源不在 manifest 回 404、`.vite/manifest.json` 404、`immutable`、`Settings.dc.html` 200。`tests/helpers/host-page.ts` 在要资源时写一份假 manifest。

**切换包（§8.2）：** 删旧画板白名单和 `.dc.html` 注入；旧名（含 Phone）302 到新路由，带查询；验收脚本改从 `/workbench/` 取令牌、改查新构建的产物。

---

## 5. 仓库接入

### 5.1 模块登记

- `docs/refactor/module-target.json` 加 `{ "id": "Web", "path": "src/web/", "dependencies": [] }`（只依赖 Contracts）。并存期 `Ui` 的依赖是 `["Web"]`（§8.3）。切换后删 `Ui` 整项。
- `scripts/check-boundaries.mjs`：
  - 规则不用改：`.tsx` 已经算源码；`Web` 只能 import Contracts 和自己；`Ui → Web` 由 module-target 放行。
  - 批准表加了 14 个新包（devDependencies 也查）。
  - 新的 `tsconfig.web*.json` 不在“不许路径别名”的检查范围里，但照同一规矩：不用 `@/` 之类的别名，一律相对路径。
- `tests/architecture/production-reach.ts`：
  - 加入口 `src/web/main.tsx`（`exports: 'none'`，只是挂载；由 `vite build` 从 `index.html` 打包）。
  - `src/web/` 用 `tsconfig.web.json` 单独建一个程序，每个文件只属于一个程序。**没有**塞进 `extraConfigs`：那里会把几个配置的选项合并，`Bundler` 解析会盖掉主程序的 `NodeNext`。
  - `production-reach.test.ts` 的 `LATER_USER` 加了一条 `frontend-2026-11 package [SP]\d` 的写法，给还没有页面用的 hook 记 `kept-for`。lead F1 裁定：落地时换成决定号。**还没换。**

### 5.2 目录

```
src/web/
  README.md
  index.html          Vite 入口：令牌 meta 占位符、Google Fonts 外链、#root
  main.tsx            createBrowserRuntime → <App/>
  App.tsx             ApiProvider + RouterProvider
  routes.tsx          路由表（WORKBENCH_PAGES）；/ 和未知段转 main；HostGate；懒加载
  hrefs.ts            页面地址
  api/                接口层（§2、§3）
  view-model/         原 src/ui/adapters，连同 values.ts、not-connected.ts
  components/         共用组件；status/ 是页面状态小件
  maps/               地图布局纯函数
  pages/<Page>/       各页：<Page>Page.tsx、queries.ts、actions.ts、<page>.css …；rebuilt.ts
  styles/             kit.css、shared.css
tests/web/
  setup.ts            jest-dom、cleanup
  helpers/            render.tsx、scene-host.ts、real-host.ts、change-stream.ts、scenes.d.ts
  api/ components/ maps/ pages/ view-model/
  routes.test.tsx、status.test.tsx
tests/e2e/            smoke.test.ts、<page>.e2e.test.ts
```

- 相对 import 一律带 `.js` 后缀。并存期必须这样：`view-model/` 同时被旧 `tsconfig.ui.json`（NodeNext）和新 `tsconfig.web.json`（Bundler）检查。
- 每个新文件夹都有 README（`src/AGENTS.md`）。
- 每页的 CSS 选择器前面加 `:where([data-page="<路由>"])`，防止单页应用里串页，又不加特异度（裁定 14）。页面根元素带 `data-page`。

### 5.3 tsconfig

- `tsconfig.web.json`（只管 `src/web`）：`target ES2022`、`module ESNext`、`moduleResolution Bundler`、`jsx react-jsx`、`lib ES2024 + DOM + DOM.Iterable`、`types ["vite/client", "node"]`、`strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`isolatedModules`、`verbatimModuleSyntax`、`skipLibCheck`、`noEmit`。
- `tsconfig.web-test.json`：继承上面，`types` 再加 `vitest/globals`、`@testing-library/jest-dom`，开 `resolveJsonModule`，`include` 加 `tests/web/**/*`、`tests/e2e/**/*`。
- 两份都带 `node` 类型，和规格不同。原因见 §0.5 第 3 条。lead 认了，留到 C2/C3 收完再去掉。
- `tsconfig.json` 的 `exclude` 加 `src/web`、`tests/web`、`tests/e2e`；`include` 加 `vite.config.ts`、`vitest.e2e.config.ts`。否则它会把 `src/web` 下的 `.ts` 按 NodeNext、无 DOM 去查。
- `tsconfig.build.json` 的 `exclude` 加 `src/web`（前端由 Vite 打包，不进 `tsc` 产物）。
- `exactOptionalPropertyTypes` 照仓库保留。和 React 的可选 props 有摩擦时，写成不传，不关开关。

### 5.4 Vite 配置（仓库根 `vite.config.ts`）

放在仓库根：放在 `src/` 下会被 production-reach 当成“没人到达的源码”。

```ts
/** 浏览器包里不许出现 node: 内置模块。Vite 自己只警告，运行时才炸，所以构建时报错。 */
function noNodeBuiltins(): Plugin {
  return {
    name: 'no-node-builtins',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.startsWith('node:')) throw new Error(`browser bundle imports ${source} (from ${importer ?? '?'})`);
      return null;
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('./src/web', import.meta.url)),
  base: '/workbench/',
  plugins: [noNodeBuiltins(), react()],
  build: {
    outDir: fileURLToPath(new URL('./dist/app/public/workbench', import.meta.url)),
    emptyOutDir: true,   // 每次清空；旧画板由随后的 build-ui.mjs 再写进来
    manifest: true,      // .vite/manifest.json → Host 的封闭集合
    sourcemap: true,
    assetsDir: 'assets',
    target: 'es2022',
  },
});
```

- 不用 Vite 的 `public/` 目录：那里的文件不进 manifest，Host 发不出去。所有资源都经 import 进来。
- Vite 开发服务器暂不做（裁定 23）：Host 查 `Origin`，经 Vite 代理转过去的请求会被拒；还要把 Host 的令牌塞进 Vite 发的 index。

### 5.5 package.json

```json
"scripts": {
  "check:architecture": "node scripts/check-boundaries.mjs",
  "typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.ui.json && tsc --noEmit -p tsconfig.web.json && tsc --noEmit -p tsconfig.web-test.json",
  "build": "node scripts/build-platform-prompts.mjs --check && tsc -p tsconfig.build.json && vite build && node scripts/build-ui.mjs",
  "test": "vitest run --maxWorkers=1",
  "test:web": "vitest run tests/web --maxWorkers=2",
  "test:e2e": "vitest run --config vitest.e2e.config.ts",
  "test:scale": "vitest run --config vitest.scale.config.ts --maxWorkers=1",
  "verify:isolated": "node scripts/verify-isolated.mjs"
}
```

- 构建顺序：`vite build` 先清空并写 `index.html`、`assets/`、`.vite/`；`build-ui.mjs` 再写旧画板、`support.js`、`kit.css`。
- `scripts/build-ui.mjs` 不再写 `index.html`（否则会盖掉 Vite 的入口），`kit.css` 改从 `src/web/styles/kit.css` 复制。读旧目录页的 `tests/ui/E31-7-board-entry.test.ts` 删了。
- `typecheck` 跑 4 次 `tsc`，串行。WSL 里不要和别的 `tsc` 并行（内存）。
- 运行期的库放 `dependencies`（react、react-dom、react-router、@tanstack/react-query），构建和测试工具放 `devDependencies`，一律精确版本。只动根 `package-lock.json`；`vendor/coding-agent/package-lock.json` 不动。
- 切换后：`build` 去掉 `build-ui.mjs`，删 `tsconfig.ui.json` 和 `typecheck` 里那一段；`esbuild` 没人用就从依赖里删（裁定 22）。

### 5.6 vitest

`vitest.config.ts` 分两个 project（vitest 4 没有 `environmentMatchGlobs`）：

| project | 环境 | 收哪些 |
|---|---|---|
| `node` | node | `tests/**/*.test.ts`，排除 `*.scale.test.ts` 和 `tests/e2e/**` |
| `web` | jsdom | `tests/web/**/*.test.tsx`，`setupFiles: tests/web/setup.ts`，带 React 插件 |

- 规则：**`.test.tsx` 跑 jsdom，`.test.ts` 跑 node**。纯 view-model 测试写成 `.test.ts`，留在 node，快。
- web project 不 `extends` `vite.config.ts`：那里 `root` 是 `src/web`，会找不到测试。
- web project 加了 `server.deps.external`，让场景模块由 Node 直接加载。不加的话，浏览器式转换会把场景里的 `new URL('./x.json', import.meta.url)` 改成资源地址，场景互相借时报错。
- `vitest.scale.config.ts` 不用改。
- `vitest.e2e.config.ts`：node 环境，收 `tests/e2e/**/*.test.ts`，单 worker，测试和钩子超时都是 120 秒。

### 5.7 全量会受影响的地方

lead 的全量脚本在仓库外。换了前端以后要注意：
- 克隆和 DSH 副本的 `node_modules` 不会自己装上新包。改 `package.json` 的那一次，每个要跑全量的地方先 `npm ci` 一次（DSH 副本照旧复制根 `node_modules`）。没装的话 `build`、`typecheck`、`check:architecture` 都红。
- `build` 多一步 `vite build`；`typecheck` 四次 `tsc`，串行。
- `vitest run` 一起跑两个 project；失败行首还是 ` FAIL`，照旧抓得到。
- e2e 不在全量里，像规模批一样单独跑：先 `npm run build`，再 `npm run test:e2e`。
- `production-reach` 在全量里：新入口和单独的程序已经加了。
- `scripts/verify-isolated.mjs` 复制仓库、软链 `node_modules` 后跑检查和测试，新包在根 `node_modules` 里就行；它自己写的 `index.html` 照旧能拿到令牌。

---

## 6. 依赖版本

规则：发布满两周（以 2026-11-16 为界），确切版本（裁定 1）。下表是装上的版本。

| 包 | 版本 | 放在 | 说明 |
|---|---|---|---|
| react | 19.3.1 | dependencies | |
| react-dom | 19.3.1 | dependencies | peer `react ^19.3.1` |
| react-router | 8.5.1 | dependencies | 8.x 大版本，API 名按 8.x 文档 |
| @tanstack/react-query | 5.107.1 | dependencies | |
| @types/react、@types/react-dom | 19.3.0 | devDependencies | 支持 TS 5.6 起，仓库是 6.0.3 |
| vite | 8.3.1 | devDependencies | 钉锁文件里已有的版本，不动 vitest 的运行环境（规格建议 8.3.8，会连带升 rolldown） |
| @vitejs/plugin-react | 6.3.0 | devDependencies | peer `vite ^8` |
| @testing-library/react | 16.3.3 | devDependencies | `@testing-library/dom ^10` 是必需 peer，另装 |
| @testing-library/dom | 10.4.2 | devDependencies | |
| @testing-library/user-event | 14.6.10 | devDependencies | 留两周余量（14.6.12 正好卡线） |
| @testing-library/jest-dom | 7.0.1 | devDependencies | 用 `@testing-library/jest-dom/vitest` |
| jsdom | 31.0.1 | devDependencies | 和 vitest 4.1.10 一起跑通了，不用退 30.1.3 |
| playwright | 1.63.0 | devDependencies | 只用库。要的浏览器是 Chromium 构建 1243，WSL 里 Playwright 默认的浏览器缓存已经有，不用下载 |

- 和现有工具：vitest 4.1.10 接受 vite 6–8、任意 jsdom；typescript 6.0.3；node 24（`package.json` 要求 `>=24.15.0 <25`），所有包的 engines 都满足；esbuild 0.28.2 只剩旧构建在用。
- 不加的：vitest 5、happy-dom、eslint（仓库没有 lint）。
- 新依赖不用再问用户：决定 121-174 记下了，UI-WORKBENCH 那句“除此之外不引入别的依赖”同时改掉。

---

## 7. 场景复用和测试工具

### 7.1 场景

- 场景模块 `tests/ui/scenes/<板>.scene.mjs` 导出 `scene = { now, reply(route, input, body) }`。`reply` 按路由名和输入回一份原样的 Host 回答（`{status:'ready', value}` 或拒绝）；`bootstrap` 回不带外壳的 bootstrap。数据大多在同名 `.scene.json` 里。几个场景互相借（主对话借成员、需要你决定、目标）。模块用到 `node:crypto`、`node:fs`，只能在 Node 里跑。
- 设置页另有几份纯 JSON 场景。
- 切换时场景搬到 `tests/web/scenes/`（§8.2）。

### 7.2 组件和页面测试

- `tests/web/helpers/scene-host.ts`：`sceneHost` 把场景变成一个假 `fetch`，交给 `createHostClient({fetch})`。
  - `POST /api/real/core/<r>` → `scene.reply(r, body.input, body)`；`POST /api/real/settings/<r>` → `scene.reply('settings/' + r, body, body)`；`GET bootstrap` → `scene.reply('bootstrap')`。答 `undefined` 就回 404。
  - 会验令牌；`/workbench/` 回当前令牌。
  - 记下每次路由调用（`calls`）和所有请求路径，给“这次点击发了什么写”这类断言用。
  - `refuseNext(429)` 之类让下一次请求被拒。
- `tests/web/helpers/change-stream.ts`：可控的流，`stream.emit(...)`、`stream.end()`；请求被取消时流体报错。
- `tests/web/helpers/render.tsx`：`renderRoute(path, {host})` 用真路由表加 `HostGate`，返回 Testing Library 的 `screen`、`user`；测完关掉 ChangeHub、清缓存。纯组件测试直接 `render(<X …/>)`。
- `tests/web/helpers/real-host.ts`：`openRealHost()` 复用现有的 E3N 真 Host 世界夹具；设置路由要 `openSettingsHost()`。`built: true` 时把构建复制进世界的静态目录。jsdom 里的 `fetch` 不带 `Origin`，Host 的同源检查放行。
- `tests/web/helpers/scenes.d.ts`：场景模块的类型声明（通配模块声明）。
- 时钟：只假 `Date`（`vi.useFakeTimers({ toFake: ['Date'] })` 加场景的 `now`），计时器用真的（TanStack 和流要用）。
- 写法规矩（`src/web/README.md`）：按用户能看到的东西断言（`getByRole`、`findByText`），点用 `user.click`；不读数据库；期望值照旧测试和裁定原文抄（裁定 20）。

### 7.3 旧页和新页同场景对比

截图对比在 lead 的笔记里，不进仓库。

做法：对比工具放在仓库外，切换后就不用了。内层是真的 `createWorkbenchServer`（构建产物，令牌固定），外层只答 `/api/real/**`，其余反向代理给内层（改 `Host` 头、删 `Origin`）。这样截图同时验了 Host 的封闭集合、页面回退和令牌注入。每一步拍一对（旧画板和新路由，同一个场景），出两张截图、两份 DOM 提纲（标签、排序后的类、自己的文字、几个属性，`href` 归一成同一形式）和一份差异。差异不直接判红，lead 逐条认。

### 7.4 真 Host + 真浏览器冒烟

- 跑法：先 `npm run build`，再 `npm run test:e2e`。用 vitest 调 `playwright` 库，不用 Playwright 自己的测试运行器，这样能复用 vitest 写的真 Host 世界夹具（裁定 20）。
- 夹具：开一个世界，静态目录指向真构建产物。
- 文件和查的东西（12-01，11 个文件、12 项）：

| 文件 | 查什么 |
|---|---|
| `smoke.test.ts` | 入口转 `main`，保留查询 |
| `main.e2e.test.ts` | 主对话干净挂上：页头、左栏、对话 |
| `taskmap.e2e.test.ts` | 任务图干净打开，画出各区，能切到“大纲” |
| `plan.e2e.test.ts` | 计划页干净挂上：左栏、页头、Dock、右栏 |
| `decide.e2e.test.ts` | 需要你决定干净挂上：页头、页签、队列、右栏 |
| `done.e2e.test.ts` | 交付页干净挂上：左栏、页头、交付各节、目标栏、右栏 |
| `member.e2e.test.ts` | 成员页干净挂上：左栏、线、右栏 |
| `chain.e2e.test.ts` | 执行链干净挂上，能切“轨迹”和“对话” |
| `goals.e2e.test.ts` | 目标页干净挂上：顺序、冲突、记录、右栏 |
| `archoverview.e2e.test.ts` | 架构图干净打开，画出各区，能开图例 |
| `settings.e2e.test.ts` | 四组都画出来，`#g-lim` 点亮，Esc 带着别的查询值回到计划页；旧画板照旧能打开 |

- “干净”指：HTTP 200；没有 `pageerror`、没有 `console.error`；页面文字里没有“没有连上 Host”、`undefined`、`NaN`、`{{`。

---

## 8. 从旧到新的切换

### 8.1 并存期（现在）

- 入口 `/workbench/` 是新应用。十个路由都是新页（第二次合并裁定 1，`LegacyPage` 删了）。
- 旧画板照旧由 Host 按旧名发。旧画板里的链接照旧指向旧画板，从旧页进去会一直在旧站里走，直到切换（裁定 21）。
- **旧代码冻结。** `src/ui/boot.ts` 和画板不接新功能，只修致命问题。第 3 波的界面包做在新页上，排在切换之后。
- 每页的读取器新旧各一份，这是临时例外（裁定 21）。

### 8.2 切换（裁定 22）

12-01 时切换包在另一棵树上做，从第二次合并的结果开始。范围：
1. Host 把旧名（含 Phone）302 到新路由，带查询；删旧画板白名单和 `.dc.html` 注入。
2. 删 `src/ui/` 整个目录：运行时、渲染、模板、画板、`boot.ts`、`host-client.ts`、`refresh.ts`、README。`view-model` 早就搬走了。
3. 删 `scripts/build-ui.mjs`、`tsconfig.ui.json`；`package.json` 的 `build`、`typecheck` 跟着改；`module-target.json` 删 `Ui`；`esbuild` 没人用就删。
4. `production-reach` 删旧入口 `src/ui/boot.ts`。
5. 删 `tests/ui/` 里绑旧运行时和旧页面的测试。前提是它们钉住的行为已经由新测试接过去（每页包的门）。场景搬到 `tests/web/scenes/`。
6. 验收脚本改从 `/workbench/` 取令牌，改查新构建的产物。
7. 主对话、交付页上“负责”还是桩时不画（第二次合并裁定 8）。
8. `docs/ui-reference` 的冻结原型照旧保留作基线。
9. 文档：`src/README.md`、`src/web/README.md`、`tests/README.md`、STATUS、HANDOFF。UI-WORKBENCH 那句“不引入别的依赖”已经由决定 121-174 改掉。

### 8.3 adapters 和它们的测试怎么搬（地基包做了）

- 问题：`Web` 不能 import `Ui`，而 adapters 新页要用、旧 `boot.ts` 也还在用。不复制的办法只有两种：`Web` 暂时依赖 `Ui`，或 `Ui` 暂时依赖 `Web`。**选了后者**：新代码从第一天起路径就是最终的，切换时 `src/web` 一行都不用改；改 import 的只是终将删除的旧代码。
- 做法：
  1. `src/ui/adapters` 整个搬成 `src/web/view-model`；`values.ts`、`not-connected.ts` 一起搬。
  2. view-model 里对旧客户端的引用改成：`CoreScope` 从 `contracts/host-http.ts` 取；`readyValue`、`committedValue`、`RouteError` 和客户端类型从 `src/web/api/client.ts` 取。
  3. `line-shared.ts`、`settings.ts` 里带 IO 的函数只经传进来的客户端，搬过去不碍事。
  4. 旧 `boot.ts` 和 `tests/ui/**` 的 import 路径机械地改。
  5. `module-target.json`：`Ui` 的依赖改成 `["Web"]`。
  6. `kit.css` 搬到 `src/web/styles/kit.css`，`build-ui.mjs` 改源路径。
- 纯测试：10 个只碰 adapters 的搬到 `tests/web/view-model/`，只改 import 路径，断言一行不动。5 个（`E35-2-replay`、`E35-4-detail`、`E36-1`、`E36-2`、`E38`）用到旧的 `BoardView`，没搬，留到切换时随旧代码处理。
- `E33-auto-refresh`、`E35-6-refresh` 测的是旧 `refresh.ts`、旧客户端和真 Host 的流，留到切换时删。新的 `change-hub`、`change-stream` 另写了测试，期望值照它们的行（合并、2 秒、429、首读失败不订阅）。

---

## 9. 地基包施工记录

地基分两包，由 Opus 施工：
- **F1a**（规格 §9 第 1–4、6、9 步）：依赖、contracts C1 和 C3、搬家、脚手架、Host、production-reach 和 `build-ui.mjs`。
- **F1b**（第 5、7、8、10 步）：接口层、页面状态小件、测试工具和 e2e、文档。生产净 +842 行，其中 `error-text.ts` 的 352 行是原样搬来的，旧 `boot.ts` 那边 −344；测试净 +717 行。

两包在本地一起落地（`fff4919f`，决定 121-174）。之后 A1 小包把几页共用的读写收进 api：`useCoreQueries`、`useCheckedWrite`、`logReadError`、“首读确定拒绝不自动重读”。

落地时跑过：`npm run typecheck`（4 次 `tsc`）、`check:architecture`、`build-kernel-patch --check`、`npm run build`、`tests/web` 全部、受搬家影响的 `tests/ui` 文件、`R6-host`、`production-reach`、`npm run test:e2e`；全量和规模批由 lead 跑。

---

## 10. 风险（落地后再看）

1. **全量环境**：克隆和 DSH 副本的 `node_modules` 不会自己装上新包（§5.7）。仍然要记着。
2. **production-reach**：新入口和单独的程序已经加了，全量是绿的。
3. **浏览器包混进 `node:crypto`**：Vite 插件在构建时拦住，验过。
4. **单页应用里的 CSS 串页**：每页的规则前面加 `:where([data-page="<路由>"])`，共用组件的样式放组件文件夹，几块板重复的进 `shared.css`（裁定 14）。
5. **默认失效会掐断在途读**：用串行环加 `cancelRefetch:false`，有测试（E33-3 那一行）。
6. **kinds 表漏依赖**：某块会晚一点更新。安全网是连上、重连、`reset`、令牌变都全读；拿不准的写“全部”。`other` 多宽还没量（Q9）。
7. **StrictMode 双挂载**：流和 ChangeHub 是 React 外的单例，有测试。
8. **并存期修 bug 要两边改**：旧代码冻结，只修致命问题，直到切换。
9. **`tests/ui` 的页面测试是旧页的安全网**：新页测试接住之前不能删；切换包删的时候要对着每页规格第 9 节核对。
10. **版本**：jsdom 31 + vitest 4.1.10 跑通了；react-router 8.x 的 API 名施工时按 8.x 文档核过。
11. **设置页 404**：修了。
12. **Vite 升级连带**：钉 8.3.1，没有连带。

---

## 11. 已定和待定

原稿的 16 个疑问，按 README 的 lead 裁定和 F1 时的 lead 裁定：

1. **Phone 板**：已定，不搬，切换时删（裁定 19）。
2. **kinds 过滤**取代 E3-3 裁定 1：已定（裁定 6，决定 121-174），§3.6 的表照用。
3. **失败文字的 `cause`**：已定，是另一个后端包，不在这次重写里，暂不做（裁定 8、23）。
4. **后台页签关流、429 慢速重读**：已定，都做（裁定 6）。连续 429 不退避，照旧 2 秒重连。
5. **读取器在并存期两份**：已定，临时例外（裁定 21）。
6. **并存期旧站链接不汇到新页**：已定，不汇（裁定 21）。
7. **`Ui → Web` 的临时依赖边**：已定（裁定 2）。
8. **e2e 用 vitest 加 playwright 库**：已定（裁定 20）。
9. **`other` 有多宽**：定了要量（裁定 6），还没量。
10. **vite 版本**：已定，钉 8.3.1（裁定 1）。
11. **路由名**：已定，小写英文（`tasks`、`architecture`）；`from` 用新名，读到旧值照表对上（裁定 3）。
12. **`exactOptionalPropertyTypes`**：已定，保留（施工照规格，合并时收）。
13. **Vite 开发服务器**：已定，暂不做（裁定 23）。
14. **esbuild**：已定，切换时没人用就删（裁定 22）。
15. **任务里说的 WSL 现成 Playwright 目录不存在**：已定，不相干。浏览器测试的库装进仓库，用 Playwright 默认的浏览器缓存；仓库外的截图脚本由 lead 自己改。
16. **新依赖要不要用户再点头**：已定，不用；决定 121-174 记下并改了 UI-WORKBENCH 那一句。

F1 时 lead 另定的：
- 两份 `tsconfig.web*.json` 带 node 类型：先认，C2/C3 收完再去掉。**定了、还没做。**
- 某页取值 import 了用 `Buffer` 的 `render-template` 时，在那一页的包里修。12-01 时 `src/web` 里没有谁 import 它，没发生。
- production-reach 的 `frontend-2026-11 package [SP]\d` 写法：落地时换成决定号。**定了、还没做。**
- 首读 `not_found`、`forbidden` 不自动重读：已定，A1 做了（§3.4 第 7 行）。
- `commands/read` 细到同一个 `commandId`：以后再说。**待定。**
- kinds 分布：页面包第一次用真 Host 时顺手记。主对话包没记，之后各包也没记。**定了、还没做。**

还有一条没人问、也没人定：
- **C2**：裁定 2 说按页用到哪个挪哪个，十页做完一个也没挪，手抄还在 view-model 里（§1.3）。要不要在切换包或单独一包里收，**待定**。

---

## 来源

- 规格原稿：前端地基规格（11-30，Opus 起草，只读调查 be2163fc 的代码和 WSL 里的 `npm view`）。
- 旧运行时 `src/ui/boot.ts`、`src/ui/host-client.ts`、`src/ui/refresh.ts` 和旧画板 `src/ui/boards/*.dc.html`（已删，见 be2163fc）。
- 施工：地基包 F1a、F1b（本地落地 `fff4919f`，决定 121-174）；收进 api 的小包 A1；两次合并时按 lead 12-01 的条目统一。
- 代码：`src/web/api/`、`src/web/routes.tsx`、`src/web/components/status/`、`src/contracts/host-http.ts`、`src/app/server.ts`、`vite.config.ts`、`vitest.config.ts`、`vitest.e2e.config.ts`、`tsconfig.web.json`、`tsconfig.web-test.json`、`tests/web/helpers/`、`tests/e2e/`。
