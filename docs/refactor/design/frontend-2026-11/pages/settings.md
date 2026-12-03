# 设置页（settings）

规格和落地（11-30 起草、12-01 按代码更新、12-03 按决定 121-178 第一批、第二批更新，lead 裁定见 README 和 [polish.md](../polish.md) 文末）。

**待定**（§15 逐条写）：
- Q5：规则有效期编辑在途时，那一行的日期框和模式钮不灰（已知缺陷，HANDOFF 记过）。新页照旧，没修。

## 0. 做成的样子

地址 `/workbench/settings?from=&goal=[&lineProject=&lineSession=][#g-ws|#g-auto|#g-lim|#g-know]`。代码在 `src/web/pages/Settings/`，路由表 `pages/rebuilt.ts` 里 `settings` 一行懒加载 `SettingsPage`。

### 0.1 目录

| 文件 | 管什么 |
|---|---|
| `SettingsPage.tsx` | 读地址（`goal` 定项目；`from` 定“返回工作台”和 Esc 回哪页，旧板名也认，`hrefs.ts` 的 `settingsBackHrefOf`）；页头（共用 `PageBar` 的 `st` 样子和 `ThemeToggle`）；左边四行分组导航（点了改 `#`，正文滚动时跟着亮）；正文。正文顶上是 `ConnectionNote`；读完之前写“正在读设置…”，首读失败写失败的字加“重试”。首读完以后按锚点滚到那一组、点亮导航，只做一次。整页 Esc 回去；输入框里的 Esc 只让输入框失焦。 |
| `queries.ts` | `useSettingsData(goal)`：目标所在的工作区、`settings/snapshot`、规则、工作线上限、git 判断。按接口分查询、并行；规则、上限、git 判断各自失败、各自“重试”。所有读都回答过一次才画整页（不画半页）。 |
| `actions.ts` | `useSettingWrite(路由)`：设置路由的写状态机（每行或整块一份：在途、已保存、尚未生效、失败）。`useProjectWrite`：三个项目写（改有效期、撤销规则、工作线上限），提交后重读这一块。 |
| `parts.tsx` | 页内小件：一组、块头、说明列表、输入框（Esc 只失焦）、折叠钮、已保存行、“已保存，尚未生效 · 重试”、按钮旁的“· 默认”。 |
| `WorkspaceSection.tsx` | 工作区与权限：每个工作区“允许改文件 / 允许跑命令”，检查行的行内“撤回”确认，“已撤回 n 条”折叠。检查行以检查 id 为名，命令用共用的 `Code` 画在下面（决定 121-178；原来拿命令当行名）。 |
| `AutomationSection.tsx` | 自动化与规则：两个结构开关、启动时自动续做三档加自动返工上限，再接 `RulesBlock`。 |
| `RulesBlock.tsx` | 规则：改有效期、撤销的行内确认、“已撤销 n 条”折叠。一个编辑槽全页共用；写成功后焦点交给接替的控件（`useFocusAfter`，工作线上限也用它）。 |
| `LimitsSection.tsx` | 运行上限：工作线上限（查看 / 编辑）、每次执行的 token 上限、命令的内存和进程数、命令审查线。四块的“保存”在没改动时都灰。 |
| `KnowledgeSection.tsx` | 架构图和注记：每个工作区“只留在本机”勾选。 |
| `DisplaySection.tsx` | 显示（只记在这个浏览器里，不用保存）：“字号”13/12/11/10（布局决定 121-176）；“正文宽度”一行（决定 121-178 第 5 包）：“设为 40rem，一行最多约 n 个字”（字数按正文字号和两侧内边距算；没拖过时后面带“· 默认”，问题表 C6）、“恢复默认”（已是默认时变淡、`aria-disabled`），下面一句“主对话这些中栏页共用。拖正文两侧的边调整，选中后左右方向键每次 1rem，双击边恢复。”。宽度读写 `useSize('read')`，和正文列同一个值。 |
| `settings.css` | 旧板 `<style>` 原样，前缀 `:where([data-page="settings"])`（直接加前缀会抬高优先级，输入框的焦点框会被压掉）。 |
| `README.md` | 本目录说明。 |

### 0.2 结构图

蓝框是共用组件。本页没有外框（`AppShell`），一整页盖住左栏（121-109）。

```mermaid
flowchart TB
  Page["SettingsPage：div.kit.st"] --> Bar["PageBar st：返回工作台、设置、项目名"]
  Bar --> Theme["ThemeToggle"]
  Page --> Nav["分组导航：四行，滚动跟随"]
  Page --> Body["正文 .st-body"]
  Body --> Conn["ConnectionNote"]
  Body --> States["PageLoading 正在读设置 / PageReadError"]
  Body --> WS["WorkspaceSection 工作区与权限"]
  WS --> Access["每个工作区两个勾选"]
  WS --> Checks["检查行（检查 id、Code 命令）、行内撤回、已撤回折叠"]
  Body --> Auto["AutomationSection 自动化与规则"]
  Auto --> Mode["ModeSwitch：结构提案、结构修补、自动续做三档"]
  Auto --> Rules["RulesBlock 规则"]
  Body --> Lim["LimitsSection 运行上限"]
  Lim --> LimParts["工作线上限、token 上限、内存和进程数、审查线"]
  Body --> Know["KnowledgeSection 只留在本机"]
  classDef shared fill:#eef4ff,stroke:#3b6db3,stroke-width:2px,color:#111
  class Bar,Theme,Conn,States,Mode shared
```

### 0.3 读和写（一览）

- 读：`goals/read`（找 `goal` 的工作区，`Rail/queries.ts` 的 `scopeOfGoal`）、`settings/snapshot`、`autonomy-rules`（另读 `goals/list`、`messages/read`、`decisions/card` 拼规则副行）、`projects/role-limits` + `role-lines/allocation`、每个工作区的 `knowledge/status`。细节见 §3。
- 写：设置路由 `workspaces/access`、`checks/withdraw`、`structural-approval/save`、`automation/save`、`run-budget/save`、`resource-caps/save`、`command-review/save`、`knowledge-local`；项目写 `projects/role-limits/set`、`autonomy-rules/update`、`autonomy-rules/revoke`。细节见 §4。

### 0.4 用到的共用组件

`PageBar`（`st`，含 `BackLink`）、`ThemeToggle` / `useTheme`、`ModeSwitch`（`inline`，五处：两个结构开关、自动续做、有效期）、`Icon`、`ConnectionNote`、`PageLoading`（本页给了 `text`）、`PageReadError`、`Code`（检查行的命令）。规则副行的目标名用 `view-model/text.ts` 的 `goalLabelOf`。按钮直接写原生 `<button className="btn …">`：本页要原生 `disabled`，共用 `Button` 的 `busy` 是 `aria-disabled`。确认是行内 `.rl-edit`，不是 `ConfirmCard`。

### 0.5 和旧页有意不同的地方

- 正文顶上有断流、页面太多、重读失败的横条（裁定 10）；旧页没画。
- 写状态统一成一个状态机（规格 §5 的建议）：一块保存失败时清掉之前的“已保存”行；改字或换档清掉“尚未生效”；“尚未生效”时也清草稿，框里显示重读到的值。
- 写成功时用回答里的快照直接放进缓存，不另读（`api/hooks.ts` 的 `useSettingsWrite`）；“已保存、还没确认”时重读快照。
- 规则、上限、git 判断三块的“重试”只重读这一块；首读失败照地基规则 2 秒后自动再读（旧页整页重读、不自动）。三个项目写成功后也只重读自己那块。
- 审查线的“保存”在没改动和在途时灰（Q4，和别的块统一）。
- 主题跟着全应用的本机偏好（裁定 15）；旧页每次进来都是深色。
- 规则来源卡读到了但没有日期或主体时，写“你答卡时存的”但不记日志。
- `from` 用小写路由名（`from=main` 等），读到旧值（`Main` 等）照表对上（裁定 3）。

## 1. 这页做什么

- 一整页设置，盖住左栏（121-109）。四组：工作区与权限、自动化与规则、运行上限、架构图和注记。
- 每一块读 Host 的设置快照和三项项目读，改了就写一次，写成功用回答里的新快照重画；Host 回“已保存、还没确认”时写“已保存，尚未生效”加“重试”。
- `from` 只认六个有左栏的页（main、plan、decide、done、member、chain），别的或没有都回 main。`goal` 决定读哪个项目；`lineProject`、`lineSession` 只是原样带回。锚点 `#g-lim` 由主对话“调高上限”带来。
- 返回目标按 `from` 加其余参数拼（深链进来时没有浏览器历史可退）。

## 2. 区块和组件树

见 §0.2。小件都在本页：`Section`、`BlockHead`、`Notes`、输入框（`.in` + `.is-bad`，Esc 只失焦）、`Fold`、`RowPending`、`SavedLine`、`withDefault`；行内确认是 `.rl-edit` 一行。

## 3. 数据（读）

代码在 `pages/Settings/queries.ts`。按接口分查询、互不依赖的并行（裁定 7）；失效按 [foundation.md](../foundation.md) §3.6 的表。

| # | 路由 | 参数 | 什么时候读 | 给谁用 |
|---|---|---|---|---|
| 1 | `bootstrap` | — | `HostGate` 读一次 | 页头项目名 |
| 2 | `goals/read` | 每个工作区试一次 | 只在地址有 `goal` 时（没给目标是第一个工作区） | 定项目和写范围 |
| 3 | `settings/snapshot` | `{}` | 每次 | 工作区、检查、结构开关、自动续做、token、资源上限、审查线、git 勾选的值 |
| 4 | `autonomy-rules` | `{projectRef:{projectId}}` | 有项目时；失败只空规则块 | 规则 |
| 5 | `goals/list` | 每个工作区一次 | 只在某条规则范围里有目标时；单个失败只少名字 | 规则副行的目标名（“目标 n · 短标题”，没有序号只写名字；`goalLabelOf`，决定 121-178） |
| 6 | `messages/read` → `decisions/card` | 规则的来源答复和卡 | 每条“生效且有来源卡”的规则一次，同一条答复、同一张卡只读一次；失败写“你答卡时存的” | 规则副行“你在 MM-DD 答的…卡上存的” |
| 8 | `projects/role-limits` | `{projectRef:{projectId}}` | 有项目时；失败只空上限块 | 工作线上限 |
| 9 | `role-lines/allocation` | `{}` | 和 8 并行；失败只让“现在”列写“—” | “现在”列 |
| 10 | `knowledge/status` | 每个工作区一次 | 有项目时；`ready`→是，`unsupported`→否（是回答不是失败），别的→读不到并记日志 | 只留在本机 |

- 没有项目时 4–10 都不读。
- git 判断是一个组合读：拆成单独的读会把 `unsupported` 当失败、每 2 秒重读。

## 4. 动作（写）

代码在 `pages/Settings/actions.ts`。失败的字从 `api/error-text.ts` 取（`settingsWriteTextOf`、`projectWriteTextOf`）。

设置路由（`POST /api/real/settings/<route>`，体就是 input）都走 `useSettingWrite`：

- 成功：回答里的快照直接放进缓存，不另读；“已保存 HH:MM · …”。
- Host 回“已保存、还没确认”（view-model 的 `isSettingsNotEffective`，按原因字匹配，裁定 8）：重读快照，那一行或那一块写“已保存，尚未生效”和“重试”，重试重发**同一个** input。
- 别的失败：认得的出中文；认不得的记日志，写“没有保存成功，可以重试”。

| 触发 | 路由 | 参数 | 成功后 | 失败的字 / 位置 | 确认 |
|---|---|---|---|---|---|
| 勾“允许改文件” | `workspaces/access` | `{scope, writeAllowed, commandsAllowed}`（关改文件连跑命令一起关） | 行内写“已保存 HH:MM · 下一次开工起生效” | “跑命令要先允许改文件”“这个工作区的权限由启动配置决定，这里改不了”“设置文件写不进去，可以重试”、固定工作区两句；写在这一行 | 否 |
| 勾“允许跑命令” | 同上 | 没允许改文件时不发 | 同上 | 同上 | 否 |
| 检查行“撤回”→ 行内“撤回” | `checks/withdraw` | `{scope, checkId}` | 这条移到“已撤回”；尚未生效时折叠强制打开 | Host 原句是中文就照用 | 行内确认“撤回以后，这条检查不再跑；要用得重新加” |
| 结构开关“自动 / 出卡问我” | `structural-approval/save` | `{projectId, value:{proposals, repairs}}`，另一项带当前值 | “已保存 HH:MM · 之后的结构提案自动采用；已经在等的卡照旧”等 | 通用；写在块底 | 否 |
| 自动续做三档 + 自动返工上限“保存” | `automation/save` | `{autoReworkLimit, resumeOnStartup}` | “已保存 HH:MM · 马上生效” | 本地：“自动返工上限要 0 到 10 的整数” | 否 |
| token 上限“保存” | `run-budget/save` | `{workRunTokenBudget}`，空 → `null` | “已保存 HH:MM · 下一次领取生效” | 本地：“要 1 到 <max>（<n> 亿）之间的整数” | 否 |
| 内存/进程数“保存” | `resource-caps/save` | `{memoryMaxMiB, tasksMax}` | “已保存 HH:MM · 之后启动的命令用新值” | 本地只拦非整数；Host：“内存超出这台机器能设的范围”等 | 否 |
| “填回默认值”（资源、上限） | 不发 | 清空或填默认 | — | — | 否 |
| 命令审查线“保存” | `command-review/save` | `{commandReviewLineMinutes}`，空 → `null` | “已保存 HH:MM · 马上生效；已经超过旧线的命令不再提醒” | “要 1 或更大的整数分钟；清空就回默认” | 否 |
| “只留在本机”勾选 | `knowledge-local` | `{projectId, workspaceId, localOnly}` | “已写进 info/exclude”或“已从 info/exclude 去掉，之后会出现在 git 的改动里”；写的那一格在途灰 | “不在 git 仓库里，没有这一项。”“读不到这个工作区的检出，可以重试” | 否 |
| 工作线上限“改”→“保存” | core `projects/role-limits/set` | `{commandId, expectedRevision, running?, open?}`，只带改过的格 | 退出编辑，“已保存 HH:MM · 改了 n 格，记下了你、时间和从几改到几”，焦点回“改” | 本地“每一格要 1 或更大的整数”“没有改动”；撞版本先重读这块再写“工作线上限刚被别处改过，已经重读，请再改一次。” | 否 |
| 规则“改有效期”→“保存” | core `autonomy-rules/update` | `input:{ruleId, expectedRevision, expectedSetRevision, expiresAt: null 或当天 23:59}`，`meta.expected:[]` | 关掉本行编辑，焦点回本行“改有效期” | “这条规则刚被别处改过，已经重读，请再点一次。”“这条规则已经不在了。”；失败把编辑槽和这次的日期还给发起的那一行 | 编辑框本身 |
| 规则“撤销”→“撤销” | core `autonomy-rules/revoke` | `input:{ruleId, expectedRevision, expectedSetRevision}` | 行移到“已撤销”，焦点回“已撤销 n 条”折叠 | 同上；失败留在确认行 | 行内确认“撤销以后，这类事又会先问你；已经照这条做了的不变。” |
| 块内“重试”（规则、上限、git 读失败） | 只重读这一块 | — | — | — | 否 |

## 5. 本页的界面状态

- 地址栏：`from`、`goal`、`lineProject`、`lineSession`（只为带回）、锚点 `#g-*`（点左边导航会改 `#`）。
- 页内：导航高亮；一个编辑槽（检查撤回确认、规则有效期编辑、规则撤销确认三者共用，开一个关别的）；各行、各块的写状态（`useSettingWrite` 一份状态机）；草稿（写成功或尚未生效后清回，显示读到的值）；折叠（已撤回、已撤销、上限编辑）。
- 本机（裁定 15）：主题。

## 6. 交互细节

- **Esc**：整页 Esc 回“返回工作台”的地址。输入框里的 Esc 只让输入框失焦、不冒泡，不离开页面（S-13）。
- **回车**：输入框没有回车提交，只有“保存”按钮。
- **焦点**：上限保存成功 → 焦点到“改”；规则写成功 → 焦点到本行“改有效期”或“已撤销”折叠；撤销让下面一行重建时，焦点还给那一行的“改有效期”（⑦c2）。
- **锚点**：首次读完后滚到 `location.hash` 那一组并点亮导航，只做一次（⑥b）。
- **滚动跟随**：正文滚动时按各组顶部位置点亮导航，滚到底点亮最后一组。
- 勾选框在固定工作区上灰掉，`title` 写原因。
- 写在途时整块的确认和取消都灰。
- **定时器**：没有。

## 7. 页面的几种状态

| 状态 | 显示 |
|---|---|
| 读取中 | 正文写“正在读设置…”（`PageLoading` 带本页的字） |
| 首读失败 | 读失败码表的一句（如“暂时读不到，可以重试。”）加“重试”；导航照画 |
| 没有打开的项目 | 规则块和上限块写“还没有打开的项目。”，不给重试 |
| 工作区没有检查 | “这个工作区没有在平台里装上的检查。” |
| 没有规则 | “还没有规则。答完派活、叫停的卡时，平台会问你‘以后这类都这样吗’。” |
| 某块读失败 | 规则“暂时读不到规则。”+重试；上限“暂时读不到工作线上限。”+重试；git“暂时读不到这个工作区的 git 判断”+块底重试 |
| 断流、页面太多、重读失败 | 正文顶上的 `ConnectionNote` |
| 重读失败但已有数据 | 保留数据，横条写失败的字 |
| 没连上 Host | 共用的“没连上 Host” |

## 8. 跨页链接

- “返回工作台”和 Esc → `<from 页>?<其余参数>`，默认主对话（`settingsBackHrefOf`）。
- 进来的地方：六个有左栏的页的左下“设置”（`settingsHrefOf` 带上这一页的全部查询和 `from`）；主对话自动返工请知悉的“调高上限”→ `#g-lim`；成员页“重新启用”撞上限的失败字提到“到设置里调高上限”（只是字，没有链接）。
- 本页没有链到别的页的链接。

## 9. 测试钉住的行为

新测试在 `tests/web/pages/settings.test.tsx`（40 项，场景 `Settings.scene.mjs` 和它的 `SCENE_MODE`；每个用例重新导入一份场景，因为场景的写会改它自己的状态；时区钉 Asia/Shanghai），编号沿用旧测试；真 Host + Chromium 冒烟在 `tests/e2e/settings.e2e.test.ts`（S6A Host 世界，`openSettingsHost`）。

- **外壳和第一组**：S-1 四组标题都在，“返回工作台”回主对话且保留 `goal`；S-12（三例）从成员页等进来再返回，`goal`、`lineProject`、`lineSession` 都带回；S-2 取消“允许跑命令”只写一次 `workspaces/access`，行内写“已保存”，不另读快照；S-3 + S-11 计划带来的检查先出行内确认、不发，确认后写一次 `checks/withdraw`，进“已撤回”折叠带时刻；没有检查的工作区写那句空话。
- **开关和输入**：S-4 两个结构开关默认“自动”，点“出卡问我”写一次、带另一项的当前值；S-5 审查线存 30 写一次、清空存发 `null`、不另读快照，没改动时“保存”灰（Q4）；S-9（四例 abc/0/1.5/-3）审查线本地拒绝：不发、`is-bad`、写那句中文；S-13 审查线输入框里按 Esc 只失焦。
- **尚未生效和失败**：S-7 写“已保存，尚未生效”，重读一次快照，“重试”重发同一输入，成功后提示消失；S-8（三例）尚未生效时控件上是 Host 已存的新值，撤回的“重试”在已撤回折叠里；S-10（六例）已知原因各一句中文，未知原因写“没有保存成功，可以重试”并记日志；S-6 快照读不出写“暂时读不到，可以重试。”，重试后正常；裁定 10 的横条。
- **第 2 批快照块**：① 自动续做三档和自动返工上限一起保存，超过上限本地拦下；② token 上限存整数、清空回默认；③（三种本机状态）内存和进程数两格一起存、清空回默认。
- **工作线上限**：⑧ 显示默认值和“现在 n 条”；拒绝 0；只存改过的一格；撞版本后重读并保持可再改。
- **规则和只留本机**：⑥ 画两条规则，改一条的有效期，行内撤销另一条；⑦ 过期的规则写显示冲突句、重读，下一次写在途时按钮灰；⑦b、⑦c 撤销失败留在确认行，规则写只管自己那一行；⑦c2、⑦c3 撤销成功后焦点的去处；⑦d 有效期保存失败时编辑槽和原日期回到发起行；⑨、⑨b “只留在本机”按工作区画，每点一次写一次；⑥b `#g-lim` 首次画完后滚到那一组并点亮导航；⑩ 规则读失败只空规则块，“重试”重读。

- **决定 121-178**：真 Host 的 `tests/web/pages/settings-host.test.tsx` 里，S-3 改钉检查 id 是行名（`.rl-name`）；原来钉的是行里不出现检查 id。
- **决定 121-178 第二批**：`settings-display.test.tsx` 的“设置 · 显示 · 正文宽度”：存了 46rem 时写“设为 46rem，一行最多约 48 个字”，“恢复默认”回到 40rem 并带“· 默认”（C6 改的字）；按 ? 开快捷键表、再按 Esc 只关表，页面还在设置页（`guide.test.tsx`，问题表 C1）。

没在本页测试里钉的：S-1 的“左栏设置链接”（左栏的测试管）；S-2 的“主对话命令页运行灰掉”（这边只保证回答里的 bootstrap 进了缓存）；S-3 的“整表批准后回到检查列表”（要真 Host 的批准流程）。

## 10. 样式

- 本页 CSS `pages/Settings/settings.css`：页面网格 `.st`（232px 导航 + 正文，头 48px）、导航 `.st-nav`、正文 `.st-body` 可滚、`.st-col` 最宽 720px、块 `.blk*`、工作区行 `.ws`、自制勾选 `.ck`、规则行 `.rl*`、开关 `.sw*`、`.saved/.err/.blk-foot`、字段 `.fld`、输入 `.in`（三种宽、`.is-bad`）、上限网格 `.lim`、`.machine`；窄屏 ≤820px 单列、导航横排。`.st` 用 `overflow: clip`（决定 121-178：外框不滚）。
- `body` 规则在 `styles/shared.css`；字体经 Google Fonts（`index.html`）。
- 用到的 kit.css：`.kit`、`.t-light`、`.head*`、`.row*`、按钮、`.mode/.mode-btn`、`.empty`、`.ico/.chev`、`.dot`。

## 11. 示例数据和死代码

- 设置页旧板本来就没有示例数据。
- 不搬的：用不上的结构开关兜底、只转调的 `renderVals()`、每次渲染清空的 `_refs`、view-model 里没用的参数和兜底、画板运行时写法和画布占位属性。

## 12. 边角功能

MVP 主路真正要用的：工作区“允许改文件/跑命令”、检查撤回。离主路远的：结构开关、自动续做和自动返工上限、规则、四个运行上限、“只留在本机”、滚动跟随、窄屏横排。第五组“模型和提示词”不在本页范围。

已定（裁定 9、23）：能用的都搬，这次不藏。

## 13. 截图

截图对比在 lead 的笔记里，不进仓库。

## 14. 量

| 项 | 行数 |
|---|---|
| 旧板 | 模板 522 行（板内样式 89）、逻辑 809 行；没有示例 |
| 新页生产代码 | 约 1,380 行：`SettingsPage` 106、`WorkspaceSection` 140、`AutomationSection` 140、`RulesBlock` 161、`LimitsSection` 290、`KnowledgeSection` 61、`parts.tsx` 80、`queries.ts` 203、`actions.ts` 109、`settings.css` 90 |
| 新页测试 | `settings.test.tsx` 560、`settings.e2e.test.ts` 52 |

## 15. 已定和待定

1. **断流横条**：已定，加（裁定 10）。
2. **地址**：已定，新地址 `/workbench/settings`，`from` 保留，用小写路由名、读到旧值照表对上（裁定 3）；旧 `Settings.dc.html` 在切换时 302 到新地址（裁定 22）。
3. **第 2 批的块照搬还是先藏**：已定，照搬（裁定 9：能用的都搬）。
4. **审查线“保存”没改动就灰**：已定，统一加（和别的块一样）。
5. **规则有效期编辑在途时日期框不灰**：**待定**。新页照旧，没修。
6. **按 kinds 失效**：已定，按项目过滤、按 kinds 失效，取代 E3-3 裁定 1（裁定 6）。
7. **画板 README 写“三组”**：已定，旧画板目录在切换时整个删，不再改。
8. **Host 白名单漏了 `Settings.dc.html`**：已定，地基包里修了（裁定 21）；切换后旧地址 302。
9. **“已保存，尚未生效”靠匹配原因字**：已定，照留在 view-model（`isSettingsNotEffective`）；结构化的 `cause` 码是另一个后端包（裁定 8、23）。

另外 lead 在主路合并时定的：页面 CSS 一律包 `:where([data-page="<路由名>"])`；`body` 规则只在 `shared.css` 写一条；设置写回答带快照时直接放进缓存。

## 来源

- 规格原稿：设置页规格（11-30，Opus 起草，只读调查 be2163fc 的代码）。
- 旧画板 `src/ui/boards/Settings.dc.html`、读写在 `src/ui/boot.ts` 的设置读取器、设置写口和项目写口（已删，见 be2163fc）。
- 施工：设置页包（`useSettingsWrite` 用回答快照、`PageLoading` 加 `text`、导出 `scopeOfGoal`、`openSettingsHost`）；主路合并时并入。
