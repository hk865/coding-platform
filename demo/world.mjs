// The task side of the complex demo: one adopted plan ("重建工作台前端") with 7 stages and ~80 tasks, its work lines,
// every Run / check / consultation bar over about six days, and the reads built from them (tasks/query, graph/hover,
// lines/*, activity/track, activity/calendar, tasks/timeline, executions/*, graph/detail). Pure data: built once from
// `now` (the anchor every time is placed against) and the workspace's real file list (planned files must exist).
//
// Time: the schedule is laid out in "work minutes" (09:00–24:00 Asia/Shanghai each day) and mapped back from `now`,
// so whatever the clock says when the server starts, the last finished bars end a few minutes before it and the
// live ones run through it. Earlier nights are quiet; when `now` is before 13:00, the whole time since midnight counts
// as work time, so "today" has finished bars also in the small hours and the morning.

export const P = 'e3w-scene';
export const W = 'e3w-scene';
export const GOAL = 'scene-goal';
export const PLAN = 'scene-plan';
export const OBJECTIVE = '重建工作台前端';
const CURSOR = 'c0000000042';

const goalRef = { aggregateType: 'Goal', projectId: P, goalId: GOAL };
const planRef = { aggregateType: 'PlanRevision', projectId: P, planId: PLAN };
const sessionRef = (sessionId) => ({ projectId: P, sessionId });
const runRef = (runId) => ({ aggregateType: 'Run', projectId: P, goalId: GOAL, runId });
const roundRef = (runId, taskId) => ({ aggregateType: 'VerificationRound', projectId: P, workspaceId: W, goalId: GOAL, taskId, runId, roundId: runId });
const queryRef = (id) => ({ aggregateType: 'QueryRun', projectId: P, workspaceId: W, queryJobId: id, runId: id + '-run' });
const taskTriple = (taskId) => ({ projectId: P, goalId: GOAL, taskId });

/* ------------------------------------------------------------------ the plan */

const STAGES = [
  ['S1', '地基：骨架、接口层、变化流', '新前端的骨架和与 Host 打交道的一层；只有 api/ 碰 fetch 和变化流。', 0.0],
  ['S2', '共用组件', '几页共用的组件：外框、左栏、目标栏、输入框、决定卡、Run 块、线视图、辅助区、节点详情。', 0.5],
  ['S3', '地图与布局纯函数', '各画板各抄一份的布局计算合成一份有类型的纯函数：树、大纲、缩略图、DAG、轨道、日历、架构图。', 1.0],
  ['S4', '十个页面', '十页逐页换成新页，旧画板照旧由 Host 发，切换时再删。', 1.7],
  ['S5', '布局包', '尺寸跟着字号走、左栏边条、窗格区、任务图和架构图的大窗格、宽屏多放信息（决定 121-176、121-177）。', 2.45],
  ['S6', '审查与返工', '四角度审查、逐像素比对、真 Host 冒烟；审出来的问题逐条返工。', 2.95],
  ['S7', '文档与切换', '各目录 README、前端规格回写、能力索引和 STATUS；旧画板地址 302 到新页。', 3.35],
];

/* [id, stage, title, story, deps, files, extra]
   story: done | done-fail | done-runfail | done-int | done-3 | gate-done | run | run-2 | check | fail-requeue | decide-cap
          | decide-unknown | incomplete | paused | claimable | pending | gate | future | deferred | cancelled | superseded */
const TASKS = [
  ['F01', 'S1', '前端骨架：Vite + React + TypeScript 入口（src/web/main.tsx、App.tsx）', 'done', [], ['src/web/main.tsx', 'src/web/App.tsx', 'src/web/index.html', 'vite.config.ts']],
  ['F02', 'S1', '接口层 HostClient 和令牌', 'done', ['F01'], ['src/web/api/client.ts', 'src/web/api/token.ts', 'src/web/api/runtime.ts']],
  ['F03', 'S1', '变化流与 ChangeHub', 'done-fail', ['F02'], ['src/web/api/change-stream.ts', 'src/web/api/change-hub.ts']],
  ['F04', 'S1', '查询缓存、查询键和失效表（src/web/api/invalidation.ts）', 'done', ['F02'], ['src/web/api/query-client.ts', 'src/web/api/query-keys.ts', 'src/web/api/invalidation.ts', 'src/web/api/hooks.ts']],
  ['F05', 'S1', 'Host 发新应用：静态目录和 manifest（src/app/server.ts）', 'done', ['F01'], ['src/app/server.ts']],
  ['F06', 'S1', '路由表和懒加载', 'done', ['F01'], ['src/web/routes.tsx', 'src/web/hrefs.ts', 'src/web/pages/rebuilt.ts', 'src/contracts/host-http.ts']],
  ['F07', 'S1', '失败文字收拢到 error-text.ts', 'done', ['F02'], ['src/web/api/error-text.ts']],
  ['F08', 'S1', '地基验收', 'gate-done', ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07'], []],

  ['C01', 'S2', '页面外框 AppShell：主题、宽度、右栏开合存本机', 'done', ['F04', 'F06'], ['src/web/components/AppShell/AppShell.tsx', 'src/web/components/AppShell/prefs.ts', 'src/web/components/AppShell/app-shell.css']],
  ['C02', 'S2', '状态方块与图标', 'done', ['F01'], ['src/web/components/StateSquare/StateSquare.tsx', 'src/web/components/Icon/icons.tsx']],
  ['C03', 'S2', '悬停卡与就地确认卡', 'done', ['C02'], ['src/web/components/HoverCard/HoverCard.tsx', 'src/web/components/HoverCard/useHoverCard.ts', 'src/web/components/ConfirmCard/ConfirmCard.tsx']],
  ['C04', 'S2', '左栏 Rail：目标、工作线、收件箱', 'done-fail', ['C01', 'C02', 'F04'], ['src/web/components/Rail/Rail.tsx', 'src/web/components/Rail/RailLines.tsx', 'src/web/components/Rail/RailGoals.tsx', 'src/web/components/Rail/rail-view.ts']],
  ['C05', 'S2', '目标栏', 'done', ['C02', 'F07'], ['src/web/components/GoalBar/GoalBar.tsx', 'src/web/components/GoalBar/goal-bar-view.ts']],
  ['C06', 'S2', '输入框 Composer 与文件引用', 'done-runfail', ['C01', 'F02'], ['src/web/components/Composer/Composer.tsx', 'src/web/components/Composer/submit.ts']],
  ['C07', 'S2', '决定卡与队列（src/web/components/DecisionCard/queue.ts）', 'done', ['C03', 'C05', 'F07'], ['src/web/components/DecisionCard/DecisionCard.tsx', 'src/web/components/DecisionCard/queue.ts', 'src/web/components/DecisionCard/actions.ts']],
  ['C08', 'S2', 'Run 块与步骤', 'done', ['C02', 'F03'], ['src/web/components/RunBlock/RunBlock.tsx', 'src/web/components/RunBlock/RunSteps.tsx', 'src/web/components/RunBlock/useRunSteps.ts']],
  ['C09', 'S2', '线视图 LineView', 'done-int', ['C08', 'C04'], ['src/web/components/LineView/LineView.tsx', 'src/web/components/LineView/LineViewContainer.tsx', 'src/web/components/LineView/queries.ts']],
  ['C10', 'S2', '辅助区：文件、命令、Diff', 'done', ['C01', 'F02'], ['src/web/components/AuxPanel/AuxPanel.tsx', 'src/web/components/AuxPanel/FilesTab.tsx', 'src/web/components/AuxPanel/DiffTab.tsx', 'src/web/components/AuxPanel/CommandsTab.tsx']],
  ['C11', 'S2', '节点详情（共用 MapNodeDetail，选中任务时读 graph/detail）', 'done', ['C03', 'M01'], ['src/web/components/NodeDetail/MapNodeDetail.tsx', 'src/web/components/NodeDetail/read.ts', 'src/web/components/NodeDetail/node-views.ts']],
  ['C12', 'S2', '共用组件验收', 'gate-done', ['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10', 'C11', 'F08'], []],

  ['M01', 'S3', 'finishTree 与状态顺序合成一份', 'done', ['F01'], ['src/web/maps/tree.ts', 'src/web/maps/state.ts'], { module: 'src/web/maps' }],
  ['M02', 'S3', '方格树与大纲的排行', 'done', ['M01'], ['src/web/maps/flat-tree.ts', 'src/web/maps/flat-outline.ts', 'src/web/maps/rows.ts'], { module: 'src/web/maps' }],
  ['M03', 'S3', '当前工作视图', 'done', ['M02'], ['src/web/maps/focus-tree.ts'], { module: 'src/web/maps' }],
  ['M04', 'S3', '右栏缩略图：平移、选中滚进来、放不下退到当前工作', 'done', ['M02', 'M03'], ['src/web/maps/thumb.ts', 'src/web/maps/positions.ts', 'src/web/components/MapThumb/usePanZoom.ts'], { module: 'src/web/maps' }],
  ['M05', 'S3', '任务图 DAG：最长路径分层、跨层哑点、重心排序', 'done', ['M01'], ['src/web/maps/dag.ts', 'tests/web/maps/TM-layout.test.ts'], { module: 'src/web/maps' }],
  ['M06', 'S3', '轨道模型', 'done', ['M01'], ['src/web/maps/track.ts', 'src/web/maps/time.ts'], { module: 'src/web/maps' }],
  ['M07', 'S3', '活动日历：小时格、年历、刻度字', 'done-fail', ['M06'], ['src/web/maps/calendar.ts'], { module: 'src/web/maps' }],
  ['M08', 'S3', '架构图仓库模型与层内引用（src/web/maps/arch-repo.ts）', 'done', ['M01'], ['src/web/maps/arch-repo.ts'], { module: 'src/web/maps' }],
  ['M09', 'S3', '架构图分层布局：语义分组框、车道、圆角折线、引用数避让', 'done-3', ['M08'], ['src/web/maps/arch-layout.ts', 'tests/web/maps/arch-layout.test.ts'], { module: 'src/web/maps' }],
  ['M10', 'S3', '地图验收', 'gate-done', ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09'], []],

  ['P01', 'S4', '主对话：对话、Run 块、卡位和输入框', 'done', ['C04', 'C05', 'C06', 'C07', 'C08'], ['src/web/pages/Main/MainPage.tsx', 'src/web/pages/Main/MainThread.tsx', 'src/web/pages/Main/MainDock.tsx', 'src/web/pages/Main/MainCardSlot.tsx'], { module: 'src/web/pages/Main' }],
  ['P02', 'S4', '主对话：右栏两张地图', 'done', ['P01', 'M04', 'C11'], ['src/web/pages/Main/MainMap.tsx', 'src/web/pages/Main/semantic.ts'], { module: 'src/web/pages/Main' }],
  ['P03', 'S4', '任务图：DAG、大纲、现在一栏', 'done', ['M05', 'M02', 'C11', 'C03'], ['src/web/pages/TaskMap/TaskMapPage.tsx', 'src/web/pages/TaskMap/DagView.tsx', 'src/web/pages/TaskMap/OutlineView.tsx', 'src/web/pages/TaskMap/NowList.tsx'], { module: 'src/web/pages/TaskMap' }],
  ['P04', 'S4', '任务图：轨道和活动日历', 'done-fail', ['P03', 'M06', 'M07'], ['src/web/pages/TaskMap/Track.tsx', 'src/web/pages/TaskMap/track-view.ts', 'src/web/pages/TaskMap/queries.ts'], { module: 'src/web/pages/TaskMap' }],
  ['P05', 'S4', '计划页', 'done', ['C07', 'M04'], ['src/web/pages/Plan/PlanPage.tsx', 'src/web/pages/Plan/PlanMap.tsx'], { late: 300 }],
  ['P06', 'S4', '需要你决定', 'done', ['C07', 'C11'], ['src/web/pages/Decide/DecidePage.tsx', 'src/web/pages/Decide/QueueView.tsx', 'src/web/pages/Decide/DecidePanel.tsx']],
  ['P07', 'S4', '设置页', 'done', ['C01', 'F07'], ['src/web/pages/Settings/SettingsPage.tsx', 'src/web/pages/Settings/DisplaySection.tsx'], { late: 200 }],
  ['P08', 'S4', '交付页', 'check', ['C10', 'C11', 'P06'], ['src/web/pages/Done/DonePage.tsx', 'src/web/pages/Done/DeliveryCard.tsx', 'src/web/pages/Done/DoneMap.tsx']],
  ['P09', 'S4', '成员页：过去的记录和轨迹窗格', 'fail-requeue', ['C09', 'C04'], ['src/web/pages/Member/MemberPage.tsx', 'src/web/pages/Member/PastRecord.tsx', 'src/web/pages/Member/TracePane.tsx'], { late: 1600 }],
  ['P10', 'S4', '执行链', 'done', ['C09', 'C08'], ['src/web/pages/Chain/ChainPage.tsx', 'src/web/pages/Chain/ChainTrace.tsx'], { late: 900 }],
  ['P11', 'S4', '目标页：顺序和冲突', 'done', ['C04', 'M04'], ['src/web/pages/Goals/GoalsPage.tsx', 'src/web/pages/Goals/ConflictSection.tsx', 'src/web/pages/Goals/GoalOrder.tsx'], { late: 1000 }],
  ['P12', 'S4', '架构图：分层图和详情', 'done', ['M08', 'M09', 'C11'], ['src/web/pages/ArchOverview/ArchOverviewPage.tsx', 'src/web/pages/ArchOverview/ArchCanvas.tsx', 'src/web/pages/ArchOverview/ArchSide.tsx'], { module: 'src/web/pages/ArchOverview' }],
  ['P13', 'S4', '架构图：语义联系和流程（选中的流程标“第 n 步”，画不了的步写在下面）', 'decide-cap', ['P12'], ['src/web/pages/ArchOverview/semantic.ts', 'src/web/view-model/arch-overview.ts', 'src/contracts/semantic-layer.ts'], { module: 'src/web/pages/ArchOverview', late: 1900 }],
  ['P14', 'S4', '页面验收', 'gate', ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'C12', 'M10'], []],

  ['L01', 'S5', '尺寸跟着字号走（字号 13/12/11/10）', 'done', ['P01', 'P03', 'P12'], ['src/web/components/AppShell/scale.ts', 'src/web/styles/kit.css', 'src/web/pages/Settings/DisplaySection.tsx']],
  ['L02', 'S5', '左栏图标边条和对话宽度', 'done', ['L01', 'C04'], ['src/web/components/Rail/RailStrip.tsx', 'src/web/components/Rail/rail-strip.css', 'src/web/components/Strip/StripBadge.tsx']],
  ['scene-work-1', 'S5', '窗格区：并排、上下、三栏，分隔可拖', 'done', ['L01', 'C10'], ['src/web/components/Panes/PaneGrid.tsx', 'src/web/components/Panes/PaneHandle.tsx', 'src/web/components/Panes/LayoutMenu.tsx']],
  ['scene-work-2', 'S5', '任务图和架构图的大窗格（src/web/pages/workbench.tsx）', 'run-2', ['scene-work-1', 'P03', 'P12'], ['src/web/pages/workbench.tsx', 'src/web/components/AppShell/panes.ts', 'src/web/components/Panes/Pane.tsx']],
  ['L05', 'S5', '宽屏多放信息：2560 宽时大纲和详情并排', 'run', ['scene-work-1', 'L02'], ['src/web/pages/TaskMap/taskmap.css', 'src/web/pages/ArchOverview/archoverview.css']],
  ['L06', 'S5', '对话正文宽度：窄、中、宽、铺满，可拖的宽度控件', 'claimable', ['L02', 'P01'], ['src/web/pages/Main/MainThread.tsx', 'src/web/components/Conversation/conversation.css']],
  ['L07', 'S5', '窄处只放图标，悬停出文字；同一概念全站一个图标', 'claimable', ['L02', 'C02'], ['src/web/components/Icon/icons.tsx', 'src/web/components/PanelToggle/PanelToggle.tsx']],
  ['L08', 'S5', '空状态里教怎么用，用过一次就淡掉的小提示', 'pending', ['P01', 'P03', 'L05'], ['src/web/components/status/PageStates.tsx']],
  ['L09', 'S5', '快捷键表', 'future', [], []],
  ['L10', 'S5', '布局验收', 'gate', ['L01', 'L02', 'scene-work-1', 'scene-work-2', 'L05', 'L06', 'L07', 'L08'], []],

  ['R01', 'S6', '四角度审查：可用性', 'done', ['scene-work-1', 'P01'], [], { rev: 2 }],
  ['R02', 'S6', '四角度审查：一致性', 'done', ['scene-work-1', 'P03', 'P12'], [], { rev: 2 }],
  ['R03', 'S6', '四角度审查：性能（大树拖动、3835 个文件的架构图）', 'pending', ['scene-work-2', 'M09', 'M04'], [], { rev: 2 }],
  ['R04', 'S6', '四角度审查：可读性', 'decide-unknown', ['R02', 'L02'], [], { rev: 2, today: 40 }],
  ['R05', 'S6', '返工：悬停卡挡住选中的行', 'run', ['R01', 'C03'], ['src/web/components/HoverCard/useHoverCard.ts', 'src/web/components/MapThumb/map-card.ts'], { rev: 2 }],
  ['R06', 'S6', '返工：轨道刻度字重叠（calendar.ts trackTicks 按字宽留字）', 'done', ['R02', 'M07'], ['src/web/maps/calendar.ts', 'src/web/pages/TaskMap/Track.tsx'], { rev: 2, today: 0 }],
  ['R07', 'S6', '返工：架构图连线穿过节点', 'incomplete', ['R02', 'M09'], ['src/web/maps/arch-layout.ts'], { rev: 2, late: 450 }],
  ['R08', 'S6', '返工：窄窗口里大窗格放大以后回不来', 'paused', ['R01', 'scene-work-1'], ['src/web/pages/workbench.tsx', 'src/web/components/AppShell/AppShell.tsx'], { rev: 2, today: 110 }],
  ['R09', 'S6', '逐像素比对旧页和新页', 'done', ['P01', 'P03', 'P12', 'D05'], [], { rev: 2, today: 60 }],
  ['R10', 'S6', '真 Host 冒烟（tests/e2e/*.e2e.test.ts）', 'check', ['F05', 'P01', 'P03', 'P12'], ['tests/e2e/main.e2e.test.ts', 'tests/e2e/taskmap.e2e.test.ts', 'tests/e2e/archoverview.e2e.test.ts'], { rev: 2 }],
  ['R11', 'S6', '审查验收', 'gate', ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'L10'], [], { rev: 2 }],

  ['D01', 'S7', 'src/web 各目录的 README', 'run', ['P12', 'P04'], ['src/web/README.md', 'src/web/maps/README.md', 'src/web/pages/README.md']],
  ['D02', 'S7', '前端规格回写（pages/*.md）', 'pending', ['R11'], ['docs/UI-WORKBENCH.md']],
  ['D03', 'S7', '能力索引和 STATUS', 'pending', ['D02'], ['docs/refactor/IMPLEMENTED-CAPABILITIES.md', 'docs/refactor/STATUS.md']],
  ['D04', 'S7', '旧画板地址 302 到新页', 'done', ['F05', 'P01', 'P03'], ['src/app/server.ts', 'src/contracts/host-http.ts', 'tests/e2e/smoke.test.ts']],
  ['D05', 'S7', '删 src/ui 和绑旧运行时的测试', 'done', ['D04'], [], { today: 20 }],
  ['D06', 'S7', '切换验收', 'gate', ['D01', 'D02', 'D03', 'D04', 'D05'], []],
  ['G00', null, '目标验收：十页换成新页，布局包和审查都过', 'gate', ['F08', 'C12', 'M10', 'P14', 'L10', 'R11', 'D06'], [], { goal: true }],

  ['X01', 'S7', '前端随平台迁到 DSH 插件包', 'future', [], []],
  ['X02', 'S5', '手机宽度的布局', 'future', [], []],
  ['X03', 'S5', '主题编辑器', 'future', [], []],
  ['X04', 'S6', '离线缓存最近读过的目标', 'deferred', [], []],
  ['K01', 'S4', '旧画板和新页并存的对照页', 'cancelled', [], []],
  ['K02', 'S4', '大纲单页视图', 'superseded', [], [], { replacedBy: 'P03' }],
];

const INSTRUCTION = {
  F02: '只有 api/ 碰 fetch；令牌从页面 meta 读，403 时重读一次。', F03: '断流 2 秒后重连；页签藏到后台就关流。',
  F04: '按项目和 kinds 查失效表，只让相关的查询重读；拿不准的算全部。', C04: '左栏选目标、开工作线；收件箱两行打开卡位里第一张同类的卡。',
  C07: '和“需要你决定”页同一份队列；断网保留同一请求“再点一次”。', C11: '选中任务时读 graph/detail 三段；读失败保留树上的详情。',
  M05: '最长路径分层、跨层哑点、重心排序，前后两次排开取平均。', M09: '语义分组框、最长路径分层、每行四个、依赖主干、走线车道和端口。',
  P03: '整页是 DAG + 大纲 + 轨道；点一个任务详情显示在右栏。', P04: '一条轨道是一条工作线；拖动竖条回放那个时刻每个任务的状态。',
  P13: '选中的流程在树上标“第 n 步”，非流程行变暗；画不了的步写在语义块下面。', 'scene-work-2': '大窗格在对话旁边；放不下时放大到整页，窗口变宽后自己回来。',
  L05: '宽处多放信息而不是放大：2560 宽时大纲和详情并排。', L06: '正文宽度单独一个设置，不跟着栏宽走；代码块和表格可以比正文宽。',
  L07: '宽处图标和文字并排；窄处只放图标，悬停出文字。', R05: '悬停卡不挡住选中的行：放在行尾右边，放不下再放上方。',
  R07: '隐含边和真依赖边都绕开节点框，车道不够时加一条。', D01: 'README 和代码不一致算缺陷；每个文件夹写清负责什么、可复用什么。',
};

/* ------------------------------------------------------------------ lines */

const LINES = [
  // [sessionIds, duty, name, module]
  [['scene-secretary'], 'secretary', '秘书 1', null],
  [['line-found'], 'executor', '执行者 · 地基', 'src/web/api'],
  [['line-shell'], 'executor', '执行者 · 外框与左栏', 'src/web/components'],
  [['line-cards', 'line-cards~2'], 'executor', '执行者 · 卡片与输入', 'src/web/components'],
  [['line-maps', 'line-maps~2'], 'executor', '执行者 · 地图布局', 'src/web/maps'],
  [['line-main'], 'executor', '执行者 · 主对话', 'src/web/pages/Main'],
  [['line-tasks'], 'executor', '执行者 · 任务图', 'src/web/pages/TaskMap'],
  [['line-arch', 'line-arch~2'], 'executor', '执行者 · 架构图', 'src/web/pages/ArchOverview'],
  [['line-pages'], 'executor', '执行者 · 其余页面', 'src/web/pages'],
  [['line-layout'], 'executor', '执行者 · 布局', 'src/web/components/AppShell'],
  [['line-review'], 'reviewer', '审阅者 · 四角度', null],
  [['line-docs'], 'executor', '执行者 · 文档', null],
  [['line-adviser'], 'adviser', '参谋 1', null],
  [['line-host'], 'executor', '执行者 · Host 发新应用', 'src/app', true],
  [['line-spike'], 'executor', '执行者 · 旧画板对照', 'src/web/pages', true],
];
const LINE_OF_TASK = {
  F01: 'line-found', F02: 'line-found', F03: 'line-found', F04: 'line-found', F05: 'line-host', F06: 'line-shell', F07: 'line-found',
  C01: 'line-shell', C02: 'line-cards', C03: 'line-cards', C04: 'line-shell', C05: 'line-cards', C06: 'line-cards', C07: 'line-cards',
  C08: 'line-main', C09: 'line-pages', C10: 'line-shell', C11: 'line-cards',
  M01: 'line-maps', M02: 'line-maps', M03: 'line-maps', M04: 'line-maps', M05: 'line-tasks', M06: 'line-tasks', M07: 'line-tasks',
  M08: 'line-arch', M09: 'line-arch',
  P01: 'line-main', P02: 'line-main', P03: 'line-tasks', P04: 'line-tasks', P05: 'line-pages', P06: 'line-cards', P07: 'line-pages',
  P08: 'line-pages', P09: 'line-pages', P10: 'line-pages', P11: 'line-maps', P12: 'line-arch', P13: 'line-arch',
  L01: 'line-layout', L02: 'line-shell', 'scene-work-1': 'line-layout', 'scene-work-2': 'line-layout', L05: 'line-tasks',
  R01: 'line-review', R02: 'line-review', R04: 'line-review', R05: 'line-cards', R06: 'line-tasks', R07: 'line-arch', R08: 'line-main',
  R09: 'line-review', R10: 'line-review',
  D01: 'line-docs', D04: 'line-host', D05: 'line-spike',
};
const SIZE = { F01: 70, F05: 40, F07: 25, C02: 35, C11: 80, M09: 95, P01: 110, P03: 100, P04: 90, P12: 100, P13: 85, L01: 75, R09: 60 };

/* ------------------------------------------------------------------ helpers */

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const DAY = 900; // work minutes per day (09:00–24:00)
const TZ = 8 * 60; // the schedule's own day boundaries are Asia/Shanghai
const localMin = (ms) => (((Math.floor(ms / 60000) + TZ) % 1440) + 1440) % 1440;

/** Wall time of `m` work minutes before `anchor`; nights (00:00–09:00 local) are skipped, except the last one when
 *  `anchor` is before 13:00: the agents worked on through that night, so "today" is not empty in the small hours and
 *  the live bars do not run across a quiet night in the morning. */
const AWAKE = 780;
function back(anchor, m) {
  let t = anchor; let rem = m;
  const tonight = localMin(t);
  if (tonight < AWAKE) {
    if (rem <= tonight) return t - rem * 60000;
    rem -= tonight; t -= tonight * 60000; // back to local midnight
  }
  for (let guard = 0; guard < 400; guard += 1) {
    let lm = localMin(t); if (lm === 0) lm = 1440;
    const avail = Math.max(0, lm - 540);
    if (rem <= avail) return t - rem * 60000;
    rem -= avail;
    t = t - (lm) * 60000; // back to local midnight (= 24:00 of the day before)
  }
  return t - rem * 60000;
}

export function buildWorld({ now, files }) {
  const R = rng(20261202);
  const between = (a, b) => Math.round(a + (b - a) * R());
  const fileSet = new Set(files);
  const missingFiles = [];
  const nowMs = Date.parse(now);
  /* the anchor is now, also in the night (back() then counts tonight as work time) */
  const anchor = nowMs;

  const stageStart = Object.fromEntries(STAGES.map((s) => [s[0], s[3] * DAY]));
  const spec = new Map(TASKS.map(([id, stage, title, story, deps, plannedFiles, extra = {}]) => {
    const kept = plannedFiles.filter((f) => { if (fileSet.has(f)) return true; missingFiles.push(f); return false; });
    return [id, { id, stage, title, story, deps, files: kept, extra }];
  }));

  /* ---------------- schedule (work minutes) ---------------- */
  const lineFree = {};
  const doneAt = {}; // satisfied at (work minutes)
  const bars = [];
  let barSeq = 0;
  const LIVE = new Set(['run', 'run-2', 'check']);
  const HISTORY_ONLY = new Set(['done', 'done-fail', 'done-runfail', 'done-int', 'done-3', 'gate-done', 'fail-requeue', 'decide-cap', 'decide-unknown', 'incomplete', 'paused']);
  const order = topo([...spec.values()].map((t) => t.id), (id) => spec.get(id).deps);
  const restarts = [];
  const runDur = (id) => between(0.8, 1.3) * (SIZE[id] ?? 60) * 1.45;
  const checkDur = () => between(6, 14);
  const lineOf = (id) => LINE_OF_TASK[id] ?? (spec.get(id).story.startsWith('gate') ? 'line-review' : 'line-pages');

  function attemptsOf(story) {
    switch (story) {
      case 'done': return [['completed', 'PASS']];
      case 'done-fail': return [['completed', 'FAIL'], ['completed', 'PASS']];
      case 'done-runfail': return [['failed', null], ['completed', 'PASS']];
      case 'done-int': return [['interrupted', null], ['completed', 'PASS']];
      case 'done-3': return [['completed', 'FAIL'], ['completed', 'FAIL'], ['completed', 'PASS']];
      case 'gate-done': return [[null, 'PASS']];
      case 'fail-requeue': return [['completed', 'FAIL'], ['completed', 'FAIL']];
      case 'decide-cap': return [['completed', 'FAIL'], ['completed', 'FAIL'], ['completed', 'FAIL'], ['completed', 'FAIL']];
      case 'decide-unknown': return [['outcome_unknown', null]];
      case 'incomplete': return [['completed', 'INCONCLUSIVE']];
      case 'paused': return [['paused', null]];
      case 'run': return [['live', null]];
      case 'run-2': return [['completed', 'FAIL'], ['live', null]];
      case 'check': return [['completed', 'live']];
      default: return [];
    }
  }
  const REASONS = {
    failed: ['类型检查报 3 处错误，回放测试 2 项没过', '读取路径写错，页面测试 4 项没过'],
    FAIL: ['页面测试 2 项没过：悬停卡位置', '样式检查 4 项', '截图比对差 3 处', '单元测试 1 项没过：折叠行计数'],
    INCONCLUSIVE: ['检查进程被打断，2 项没有结果'],
    outcome_unknown: ['Host 重启前发出的一次写，结果待核对'],
    paused: ['你暂停了这个任务，已完成的步骤保留'],
    interrupted: ['Host 重启，这一轮执行没有结束'],
  };

  function place(id, startAfter, live) {
    const t = spec.get(id); const line = lineOf(id);
    const atts = attemptsOf(t.story);
    let at = Math.max(startAfter, lineFree[line] ?? 0) + between(3, 35);
    let prev = null; let autoCount = 0; let att = 0;
    for (const [run, check] of atts) {
      att += 1;
      let requeue = null;
      if (att > 1) {
        const p = atts[att - 2];
        const cls = p[0] === 'failed' ? 'run_failed' : p[0] === 'interrupted' ? 'interrupted' : p[1] === 'INCONCLUSIVE' ? 'check_incomplete' : 'check_failed';
        const system = cls !== 'run_failed';
        if (system && cls !== 'interrupted') autoCount += 1;
        requeue = { actorClass: system ? 'system' : 'agent', automaticCount: system && cls !== 'interrupted' ? autoCount : null,
          reason: system ? 'auto-rework:' + cls + '#' + autoCount : REASONS.failed[att % 2], failureClass: cls, goalResume: false,
          requestedAt: null, interruption: cls === 'interrupted' ? 'executing' : null, _at: at };
        at += between(2, 8);
      }
      if (run !== null) {
        const d = runDur(id);
        const bar = { id: 'r' + (++barSeq), kind: 'run', task: id, line, s: at, e: run === 'live' ? null : at + d, result: run === 'live' ? 'running' : run,
          attempt: att, requeue, prev, steps: Math.round(d / between(1.2, 2.2)), edits: Math.max(1, t.files.length * between(1, 3)),
          reason: run === 'completed' ? (t.files.length ? '读取 ' + between(4, 18) + ' 个文件、编辑 ' + t.files.length + ' 个文件' : '读取 ' + between(6, 30) + ' 个文件') : run === 'live' ? null : (REASONS[run] ?? [''])[att % (REASONS[run] ?? ['']).length] };
        bars.push(bar); prev = bar;
        if (run === 'interrupted') restarts.push(bar.e);
        if (run === 'live') { lineFree[line] = Infinity; return; }
        at = bar.e + between(2, 9);
      }
      if (check !== null) {
        const d = checkDur();
        const bar = { id: 'k' + (++barSeq), kind: 'check', task: id, line, s: at, e: check === 'live' ? null : at + d,
          result: check === 'live' ? 'open' : check, round: att, checksBegun: between(6, 16), prev };
        bars.push(bar); prev = bar;
        if (check === 'live') { lineFree[line] = Infinity; return; }
        at = bar.e;
        if (check === 'PASS') doneAt[id] = at;
      }
    }
    lineFree[line] = at;
  }

  /* pass 1: finished history in dependency order */
  /* the tasks marked `today` go last, a few hours before the end of everything else, so the last day is busy too */
  for (const pass of [false, true]) {
    const end = pass ? Math.max(...bars.map((b) => b.e ?? 0)) : 0;
    for (const id of order) {
      const t = spec.get(id);
      if (!HISTORY_ONLY.has(t.story) || (t.extra.today !== undefined) !== pass) continue;
      const ready = Math.max(stageStart[t.stage] ?? stageStart.S7, ...t.deps.map((d) => doneAt[d] ?? -1));
      if (t.deps.some((d) => doneAt[d] === undefined)) throw new Error('task ' + id + ' ran before its dependencies were satisfied: ' + t.deps.filter((d) => doneAt[d] === undefined));
      place(id, pass ? Math.max(ready, end - 330 + t.extra.today) : ready + (t.extra.late ?? 0), false);
    }
  }
  const finished = Math.max(...bars.map((b) => b.e ?? 0));
  /* pass 2: the live ones, placed so that they started shortly before now */
  const live = order.filter((id) => LIVE.has(spec.get(id).story));
  let nowW = finished + 14;
  const liveAge = { 'scene-work-2': 38, L05: 64, R05: 21, D01: 47, P08: 26, R10: 9 };
  for (const id of live) {
    const t = spec.get(id);
    const ready = Math.max(...t.deps.map((d) => doneAt[d] ?? Infinity), lineFree[lineOf(id)] ?? 0);
    if (!Number.isFinite(ready)) throw new Error('live task ' + id + ' has unsatisfied dependencies');
    const atts = attemptsOf(t.story);
    const span = atts.length > 1 ? 160 : t.story === 'check' ? 90 : 0;
    nowW = Math.max(nowW, ready + span + (liveAge[id] ?? 30) + 10);
  }
  for (const id of live) {
    const t = spec.get(id);
    const ready = Math.max(...t.deps.map((d) => doneAt[d]), 0);
    const atts = attemptsOf(t.story);
    const want = nowW - (liveAge[id] ?? 30) - (atts.length > 1 ? 150 : t.story === 'check' ? 75 : 0);
    place(id, Math.max(ready, want - 20), true);
  }
  for (const b of bars) nowW = Math.max(nowW, (b.e ?? b.s + 6) + 4);
  /* queries: the secretary's consultations and the adviser's answers, through the whole span; one live */
  const QUERIES = [];
  for (let w = 120, n = 0; w < nowW - 30; w += between(240, 520), n += 1) {
    const sec = n % 3 !== 2;
    const d = between(4, 16);
    QUERIES.push({ id: 'q' + n, kind: 'query', line: sec ? 'scene-secretary' : 'line-adviser', s: w, e: w + d, result: 'answered', steps: between(3, 14), via: 'consultation' });
  }
  QUERIES.push({ id: 'q-live', kind: 'query', line: 'line-adviser', s: nowW - 6, e: null, result: 'running', steps: 4, via: 'consultation' });

  /* ---------------- wall clock ---------------- */
  const wall = (w) => back(anchor, nowW - w);
  const iso = (w) => new Date(Math.round(wall(w) / 60000) * 60000).toISOString();
  const rev1 = wall(-25); const rev2 = wall(stageStart.S6 - 40); const rev3 = wall(stageStart.S7 + 60);
  const revAt = { 1: new Date(rev1).toISOString(), 2: new Date(rev2).toISOString(), 3: new Date(rev3).toISOString() };
  const sessionOf = (line, w) => {
    const l = LINES.find((x) => x[0].includes(line)) ?? LINES.find((x) => x[0][0] === line);
    if (!l) return line;
    if (l[0].length === 1) return l[0][0];
    return w < stageStart.S4 + DAY * 0.6 ? l[0][0] : l[0][1];
  };
  const minute = (ms) => new Date(Math.round(ms / 60000) * 60000).toISOString();
  for (const b of [...bars, ...QUERIES]) {
    let s = wall(b.s); const e = b.e === null ? null : wall(b.e);
    /* a bar the work-minute schedule ran across midnight would read as running all night: keep its end, start it
       that morning instead (09:00 at the earliest) */
    if (e !== null && e - s > (b.e - b.s + 30) * 60000) s = Math.max(e - (b.e - b.s) * 60000, e - (localMin(e) - 540) * 60000);
    b.startAt = minute(s); b.endAt = e === null ? null : minute(e); b.session = sessionOf(b.line, b.s);
    if (b.requeue) { b.requeue.requestedAt = iso(b.requeue._at); delete b.requeue._at; }
  }
  const restartAt = restarts.map((w) => ({ at: iso(w), approximate: true }));
  restartAt.push({ at: iso(stageStart.S5 + 210), approximate: true });

  /* ---------------- task rows ---------------- */
  const barsOf = (id) => bars.filter((b) => b.task === id);
  const lastBar = (id) => barsOf(id).sort((a, b) => a.s - b.s).at(-1);
  const stateOf = {};
  function rowOf(t) {
    const atts = attemptsOf(t.story);
    const runs = barsOf(t.id).filter((b) => b.kind === 'run');
    const isGate = t.story.startsWith('gate');
    const intent = t.story === 'future' ? 'plan_only' : 'request_execution';
    const disposition = ['deferred', 'cancelled', 'superseded'].includes(t.story) ? t.story : 'active';
    const scope = t.extra.goal ? { kind: 'goal' } : t.extra.module ? { kind: 'module', stageId: t.stage, moduleRef: t.extra.module } : { kind: 'stage', stageId: t.stage };
    let phase = 'pending'; let cause = null; let failure; let eligible = false;
    switch (t.story) {
      case 'done': case 'done-fail': case 'done-runfail': case 'done-int': case 'done-3': case 'gate-done': phase = 'satisfied'; break;
      case 'run': case 'run-2': phase = 'running'; break;
      case 'check': phase = 'verifying'; cause = { code: 'verification_running' }; break;
      case 'fail-requeue': phase = 'failed'; cause = { code: 'check_failed' };
        failure = failureFacts(t, 'check_failed', { cap: 3, requeueAutoCount: 1, verdict: { kind: 'requeue', failureClass: 'check_failed' } }); break;
      case 'decide-cap': phase = 'failed'; cause = { code: 'check_failed' };
        failure = failureFacts(t, 'check_failed', { cap: 3, requeueAutoCount: 3, verdict: { kind: 'stopped', reason: 'auto_rework_cap_reached', detail: {} } }); break;
      case 'decide-unknown': phase = 'blocked'; cause = { code: 'run_outcome_unknown' }; break;
      case 'incomplete': phase = 'blocked'; cause = { code: 'round_inconclusive' }; break;
      case 'paused': phase = 'blocked'; cause = { code: 'continuation_paused' }; break;
      case 'claimable': phase = 'ready'; eligible = true; break;
      default: phase = 'pending';
    }
    const definition = {
      taskId: t.id, ...(t.stage ? { stageId: t.stage } : {}), title: t.title, requirementLevel: t.story === 'future' || t.story === 'deferred' ? 'optional' : 'required',
      taskKind: isGate ? 'gate' : 'work', disposition, phase, scope,
      ...(isGate ? {} : { executionIntent: intent }),
      ...(t.files.length ? { plannedFiles: t.files } : {}),
      ...(t.extra.replacedBy ? { replacedByTaskId: t.extra.replacedBy } : {}),
    };
    const reworks = [];
    let auto = 0;
    for (const b of runs) {
      if (!b.requeue) continue;
      const automatic = b.requeue.actorClass === 'system';
      if (automatic && b.requeue.failureClass !== 'interrupted') auto += 1;
      reworks.push({ ref: { aggregateType: 'TaskRequeue', projectId: P, goalId: GOAL, taskId: t.id, afterRunId: b.prev?.id ?? t.id },
        afterRunRef: runRef(b.prev?.kind === 'run' ? b.prev.id : runs[0].id), failureClass: b.requeue.failureClass,
        requestedBy: automatic ? { kind: 'system', id: 'workflow' } : { kind: 'agent', id: b.session },
        automatic, autoCount: automatic ? auto : null, reason: b.requeue.reason, requestedAt: b.requeue.requestedAt });
    }
    if (t.story === 'decide-cap') {
      /* the third automatic rework is the last one the cap allows; the fourth check failed and stopped it */
    }
    const liveRun = runs.find((b) => b.e === null);
    const row = {
      ref: taskTriple(t.id), definition, effectivePhase: phase, disposition,
      currentAttempt: liveRun ? { attemptId: liveRun.id + '-attempt', ordinal: liveRun.attempt } : null,
      execution: liveRun ? runRef(liveRun.id) : null,
      eligibilityScope: 'task_state', eligibility: { eligible, reasons: [] },
      relations: [], inputRequirements: [], legacyDependencies: [],
      ...(cause ? { phaseCause: cause } : {}),
      ...(failure ? { failure } : {}),
      ...(runs.length ? { attemptOrdinal: Math.max(...runs.map((b) => b.attempt)) } : {}),
      ...(reworks.length ? { rework: { entries: reworks, requeueAutoCount: auto, cap: 3 } } : {}),
    };
    if (disposition !== 'active') {
      row.dispositionChange = {
        traced: false, setIn: { ...planRef, revision: t.story === 'deferred' ? 3 : 2 },
        reason: { text: t.story === 'deferred' ? '等 DSH 迁移以后再做' : t.story === 'cancelled' ? '旧画板切换时一起删，不再需要对照页' : '并进任务图的大纲视图' },
        ...(t.extra.replacedBy ? { replacedByTaskId: t.extra.replacedBy } : {}),
      };
    }
    return row;
  }
  function failureFacts(t, cls, automation) {
    const last = barsOf(t.id).filter((b) => b.kind === 'check').at(-1);
    return {
      subjectKind: 'work', runRef: null, runRevision: null, attemptRef: null, sessionRef: null,
      failureClass: cls, notReworkableCause: null, run: null, interruption: null, stop: null,
      round: last ? { ordinal: last.round, roundRef: roundRef(last.id, t.id), gapCodes: [], failingChecks: [] } : null,
      source: { atFailure: null, lastChecked: null, sinceFailure: 'unknown' }, requeueActors: [], reverifyActors: [],
      automation: { coveringRequeue: null, lastRefusal: null, lastReverifyRefusal: null, ...automation },
    };
  }
  const rows = TASKS.map(([id]) => rowOf(spec.get(id)));

  /* ---------------- plan ---------------- */
  const planTasks = rows.map((r) => r.definition);
  const dependsOn = [];
  for (const t of spec.values()) for (const d of t.deps) {
    const kind = spec.get(d).story.startsWith('gate') ? 'gate-result' : 'artifact';
    dependsOn.push({ taskId: t.id, dependsOnId: d, requires: { kind, label: kind === 'gate-result' ? '需要「' + spec.get(d).title + '」通过' : '需要 ' + d + ' 的输出' } });
  }
  const obligations = STAGES.map(([sid, title]) => ({
    obligationId: 'O-' + sid, title: title.split('：')[0] + ' 的验收', requirementLevel: 'required',
    taskIds: [...spec.values()].filter((t) => t.stage === sid && !['future', 'deferred', 'cancelled', 'superseded'].includes(t.story)).map((t) => t.id),
    verificationRequirements: [
      { requirementId: 'V-' + sid + '-static', requirementLevel: 'required', kind: 'static', description: '类型检查和架构边界检查通过' },
      { requirementId: 'V-' + sid + '-dynamic', requirementLevel: 'required', kind: 'dynamic', description: 'npm run test:web 和这一阶段的页面冒烟通过' },
    ],
  }));
  obligations.push({ obligationId: 'O-goal', title: '目标验收', requirementLevel: 'required', taskIds: ['G00'],
    verificationRequirements: [{ requirementId: 'V-goal', requirementLevel: 'required', kind: 'dynamic', description: '全量测试和十页的真 Host 冒烟都过' }] });
  const assignments = [...spec.values()].filter((t) => !t.story.startsWith('gate') && t.story !== 'future')
    .map((t) => ({ taskId: t.id, role: 'executor', instruction: INSTRUCTION[t.id] ?? '' }));
  const taskHierarchy = { parentOf: [['R01', 'R05'], ['R01', 'R08'], ['R02', 'R06'], ['R02', 'R07'], ['P03', 'P04'], ['P12', 'P13']]
    .map(([parentTaskId, childTaskId]) => ({ parentTaskId, childTaskId })) };
  const plan = {
    schemaVersion: 2, ref: planRef, revision: 3, goalRef, planId: PLAN, planRevision: 3, acceptedAt: revAt[3],
    stages: STAGES.map(([stageId, title, description]) => ({ stageId, title, description })),
    tasks: planTasks, assignments,
    effectiveCompletionPolicy: { ref: { aggregateType: 'CompletionPolicyRevision', projectId: P, policyId: 'scene-policy', revision: 1 }, digest: 'scene-policy' },
    effectiveArchitectureBaseline: { ref: { aggregateType: 'ArchitectureBaselineRevision', projectId: P, baselineId: 'scene-baseline', revision: 1 }, digest: 'scene-baseline' },
    obligations, taskHierarchy, executionDag: { dependsOn },
    taskRelations: [{ fromTaskId: 'L06', toTaskId: 'L07', kind: 'coordination', note: '两个都改左栏和对话头部，别同时改 rail-strip.css' }],
    inputRequirements: [],
  };
  const graph = { plan, tasks: rows, completion: { status: 'not_recorded' }, sourceCursor: CURSOR };

  /* ---------------- lines ---------------- */
  const stOf = (id) => {
    const s = spec.get(id).story;
    return ({ run: 'running', 'run-2': 'running', check: 'verifying', 'fail-requeue': 'failed', 'decide-cap': 'decide', 'decide-unknown': 'decide', incomplete: 'blocked', paused: 'waiting' })[s] ?? 'other';
  };
  const lineRows = []; const archivedRows = [];
  const lineById = {};
  for (const [sessions, duty, name, module, archived] of LINES) {
    const id = sessions[0];
    const mine = [...bars, ...QUERIES].filter((b) => b.line === id).sort((a, b) => a.s - b.s);
    const last = mine.at(-1);
    const lastTask = [...mine].reverse().find((b) => b.task)?.task ?? null;
    const st = lastTask ? stOf(lastTask) : 'other';
    const liveBar = mine.find((b) => b.e === null);
    const own = archived ? 'done' : liveBar ? (liveBar.kind === 'check' ? 'checking' : 'working') : st === 'waiting' ? 'paused' : 'standby';
    const attention = ['decide', 'failed', 'blocked'].includes(st) && !archived ? { code: st, reason: { code: 'idle', params: {}, refs: [] } } : null;
    const tasksNamed = [...new Set(mine.filter((b) => b.task).map((b) => b.task))];
    const status = { own, ownReason: { code: 'idle', params: {}, refs: [] }, attention,
      attentionCounts: { decide: st === 'decide' ? 1 : 0, failed: st === 'failed' ? 1 : 0, blocked: st === 'blocked' ? 1 : 0, unknown: 0 },
      attentionComplete: true, doneEvidence: 'not_applicable', partialParts: [], markers: [],
      bucket: archived ? 'archived' : own === 'standby' ? 'standby' : 'working', archivedTag: archived ? 'done' : null, readOnly: false };
    const nameRow = duty === 'secretary'
      ? { source: 'secretary_ordinal', primary: name, extraCount: 0, ordinal: 1, tasks: [], goalRef: null, complete: true }
      : { source: 'running_task', primary: name, extraCount: Math.max(0, tasksNamed.length - 1), ordinal: null,
        tasks: tasksNamed.slice(-1).map(taskTriple), goalRef: null, complete: true };
    const lastAt = last ? (last.endAt ?? iso(nowW)) : revAt[1];
    const row = {
      key: sessionRef(id), duty, name: nameRow, status, runningCap: null, responsibleNow: liveBar && liveBar.task ? [taskTriple(liveBar.task)] : [],
      doneTasks: null, retired: null,
      groups: { duty, module: module ? { projectId: P, moduleId: module } : null, task: lastTask ? taskTriple(lastTask) : null, alsoMaintains: [] },
      sessionCount: { status: 'exact', value: sessions.length }, chainSessions: sessions.map(sessionRef),
      pinned: id === 'line-layout', pinnedBy: id === 'line-layout' ? [{ kind: 'human', id: 'you' }] : [],
      lastActivityAt: lastAt, sortKey: lastAt, controls: [], problem: null,
    };
    lineById[id] = { row, sessions, duty, name, archived: !!archived, firstAt: mine[0] ? mine[0].startAt : revAt[1] };
    (archived ? archivedRows : lineRows).push(row);
  }
  const brief = (id) => { const r = lineById[id]?.row; return r ? { key: r.key, duty: r.duty, name: r.name, status: r.status } : null; };
  const counts = {
    working: { status: 'exact', value: lineRows.filter((r) => ['working', 'checking'].includes(r.status.own)).length },
    standby: { status: 'exact', value: lineRows.filter((r) => !['working', 'checking'].includes(r.status.own)).length },
    archived: { status: 'exact', value: archivedRows.length, asOf: CURSOR },
  };
  const linesList = { rows: lineRows, counts, legacyUnchecked: { status: 'exact', value: 0 }, attentionComplete: true, attentionProblem: null,
    readWindow: { from: CURSOR, to: CURSOR } };
  const linesArchived = { rows: archivedRows, nextCursor: null, sourceCursor: CURSOR, withoutArchivedAt: { status: 'exact', value: 0 } };
  function lineDetail(key) {
    const id = Object.keys(lineById).find((k) => lineById[k].sessions.includes(key?.sessionId));
    if (!id) return null;
    const l = lineById[id];
    return { kind: 'line', row: l.row,
      chain: l.sessions.map((s, i) => ({ session: sessionRef(s), provenance: i === 0 ? null : { kind: 'continuation', from: sessionRef(l.sessions[i - 1]) },
        lifecycle: i < l.sessions.length - 1 || l.archived ? 'archived' : 'active', health: 'available', healthConclusion: null,
        createdAt: i === 0 ? l.firstAt : iso(stageStart.S4 + DAY * 0.6), archivedAt: i < l.sessions.length - 1 ? iso(stageStart.S4 + DAY * 0.6) : l.archived ? l.row.lastActivityAt : null,
        responsibleOpen: [] })),
      omitted: { status: 'exact', value: 0 }, attentionAll: [], responsibility: 'none', gateChecks: [], sourceCursor: CURSOR };
  }

  /* ---------------- hover ---------------- */
  const ownerLine = (id) => { const b = lastBar(id); return b ? b.line : null; };
  const moduleNames = { 'src/web/api': '接口层', 'src/web/components': '共用组件', 'src/web/maps': '地图布局', 'src/web/pages/Main': '主对话 Main',
    'src/web/pages/TaskMap': '任务图 TaskMap', 'src/web/pages/ArchOverview': '架构图 ArchOverview', 'src/web/pages': '页面',
    'src/web/components/AppShell': 'AppShell', 'src/app': 'Host' };
  const hover = {
    goalRef,
    groups: [{ node: { kind: 'goal', ref: goalRef }, tasks: { status: 'exact', value: rows.length }, neverRanTerminal: { status: 'exact', value: 0 },
      participatedLines: { status: 'exact', value: LINES.length }, workingLines: { status: 'exact', value: counts.working.value },
      pausedLines: { status: 'exact', value: lineRows.filter((r) => r.status.own === 'paused').length }, owners: [brief('scene-secretary')] }],
    tasks: rows.map((r) => {
      const id = r.ref.taskId; const line = ownerLine(id);
      return { task: r.ref, planRef, title: r.definition.title, phase: r.effectivePhase, phaseCause: r.phaseCause ?? null, disposition: r.disposition,
        display: { neverRanTerminal: null, anomaly: null, attention: null },
        module: r.definition.scope.kind === 'module' ? { projectId: P, moduleId: r.definition.scope.moduleRef } : null,
        owners: line && brief(line) ? [brief(line)] : [], participatedLines: { status: 'exact', value: new Set(barsOf(id).map((b) => b.line)).size } };
    }),
    modules: Object.entries(moduleNames).map(([moduleId, name]) => ({ module: { projectId: P, moduleId }, name })),
    files: { availability: 'unavailable', cause: 'not_recorded', reason: 'demo' }, noteCounts: [], problems: [], sourceCursor: CURSOR,
  };

  /* ---------------- track ---------------- */
  const activity = (b) => ({ runRef: runRef(b.id), status: b.e === null ? 'in_progress' : 'counted', reason: null, error: false,
    totals: { steps: b.steps, edits: b.edits, editsUnknown: 0 },
    changedFiles: { definite: Math.min(b.edits, spec.get(b.task).files.length), possible: 0, possiblyIncomplete: b.e === null }, usage: null,
    readings: { usage: { tokens: null, complete: false, growth: { tokens: null, complete: false }, reason: null }, lines: { added: null, deleted: null, complete: false, reason: null } },
    recordedBy: 'run_end', recordedAt: null, countedThroughTurnEnd: null, unresolvedCalls: null });
  const prevRef = (p) => (p === null ? null : p.kind === 'run' ? runRef(p.id) : roundRef(p.id, p.task));
  function trackBar(b) {
    if (b.kind === 'check') {
      return { kind: 'check', roundRef: roundRef(b.id, b.task), taskId: b.task, sessionRef: sessionRef(b.session), ownerSessionRefs: [sessionRef(b.session)],
        startAt: b.startAt, endAt: b.endAt, result: b.result, ordinal: b.round, checksBegun: b.checksBegun, previous: prevRef(b.prev) };
    }
    if (b.kind === 'query') {
      return { kind: 'query', queryRunRef: queryRef(b.id), sessionRef: sessionRef(b.session), askedSessionRef: sessionRef(b.session), via: b.via,
        startAt: b.startAt, endAt: b.endAt, result: b.result,
        activity: { queryRunRef: queryRef(b.id), status: 'counted', reason: null, error: false, totals: { steps: b.steps, edits: 0, editsUnknown: 0 },
          changedFiles: null, usage: null, recordedBy: 'query_end', recordedAt: null, countedThroughTurnEnd: null, unresolvedCalls: null,
          sessionRef: sessionRef(b.session), askedSessionRef: sessionRef(b.session), goalId: GOAL } };
    }
    return { kind: 'run', runRef: runRef(b.id), taskId: b.task, sessionRef: sessionRef(b.session), startAt: b.startAt, endAt: b.endAt,
      result: b.result, reason: b.reason, pauses: [],
      attempt: { attemptId: b.id + '-attempt', via: b.attempt > 1 ? 'requeue' : 'first', ordinal: b.attempt, requeue: b.requeue },
      previous: prevRef(b.prev), activity: activity(b) };
  }
  const overlaps = (b, from, to) => Date.parse(b.startAt) < to && (b.endAt === null ? Date.parse(now) : Date.parse(b.endAt)) >= from;
  function trackPage(input) {
    const from = Date.parse(input?.from ?? '') || 0; const to = Date.parse(input?.to ?? '') || Infinity;
    const refs = Array.isArray(input?.sessionRefs) ? new Set(input.sessionRefs.map((r) => r?.sessionId)) : null;
    const pick = refs === null ? bars : QUERIES.filter((b) => refs.has(b.session));
    const list = pick.filter((b) => overlaps(b, from, to)).sort((a, b) => a.s - b.s).map(trackBar);
    const limit = Number(input?.limit) || 500; const at = Number(input?.cursor ?? 0) || 0;
    return { goalRef, from: input?.from ?? iso(0), to: input?.to ?? iso(nowW), bars: list.slice(at, at + limit),
      next: at + limit < list.length ? String(at + limit) : null,
      hostRestarts: refs === null ? restartAt.filter((r) => Date.parse(r.at) >= from && Date.parse(r.at) < to) : [],
      queriesIncluded: refs !== null, unplaced: { runs: 0, rounds: 0, gateRounds: 0 } };
  }

  /* ---------------- calendar ---------------- */
  function zoneParts(ms, timeZone) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { date: p.year + '-' + p.month + '-' + p.day, hour: Number(p.hour) };
  }
  function calendar(input) {
    const timeZone = typeof input?.timeZone === 'string' ? input.timeZone : 'Asia/Shanghai';
    const hour = input?.granularity !== 'day';
    const from = Date.parse(input?.from ?? iso(0)); const to = Date.parse(input?.to ?? iso(nowW));
    const nowMs2 = Date.parse(now);
    /* cell boundaries: every local hour (or local day) start inside [from, to) */
    const starts = [];
    for (let t = Math.floor(from / 3600000) * 3600000; t < to; t += 3600000) {
      const z = zoneParts(t, timeZone); const zp = zoneParts(t - 3600000, timeZone);
      if (hour || z.date !== zp.date) starts.push(t);
    }
    if (starts.length === 0 || starts[0] > from) starts.unshift(from);
    const all = [...bars, ...QUERIES];
    const cells = starts.map((s, i) => {
      const e = starts[i + 1] ?? to;
      const z = zoneParts(s, timeZone);
      let steps = 0; let edits = 0; let checks = 0; let querySteps = 0; let inProgressRuns = 0; let inProgressQueries = 0;
      const tasks = new Map(); const sessions = new Map();
      for (const b of all) {
        const bs = Date.parse(b.startAt); const be = b.endAt === null ? nowMs2 : Date.parse(b.endAt);
        if (b.kind === 'check') {
          if (bs >= s && bs < e) { checks += 1; tasks.set(b.task, (tasks.get(b.task) ?? 0)); sessions.set(b.session, true); }
          continue;
        }
        const lo = Math.max(bs, s); const hi = Math.min(be, e);
        if (hi <= lo && !(bs >= s && bs < e)) continue;
        const share = be > bs ? Math.max(0, hi - lo) / (be - bs) : 1;
        if (b.kind === 'query') { querySteps += Math.round(b.steps * share); if (b.endAt === null) inProgressQueries += 1; }
        else { steps += Math.round(b.steps * share); edits += Math.round(b.edits * share); if (b.endAt === null) inProgressRuns += 1; tasks.set(b.task, true); }
        sessions.set(b.session, true);
      }
      const taskList = [...tasks.keys()].slice(0, 8).map((taskId) => ({ taskId, goalId: GOAL, steps: 0, edits: 0, checks: 0 }));
      const sessionList = [...sessions.keys()].slice(0, 8).map(sessionRef);
      return { localDate: z.date, localHour: hour ? z.hour : null, startAt: new Date(s).toISOString(), endAt: new Date(e).toISOString(), future: s > nowMs2,
        steps, querySteps, edits, editsUnknown: 0, checks, uncountedRuns: 0, inProgressRuns, uncountedQueries: 0, inProgressQueries, complete: true,
        tasks: taskList, moreTasks: Math.max(0, tasks.size - 8), sessions: sessionList, moreSessions: Math.max(0, sessions.size - 8) };
    });
    const sum = (k) => cells.reduce((a, c) => a + c[k], 0);
    const cov = { runsCounted: bars.filter((b) => b.kind === 'run' && b.e !== null).length, runsRecordedLate: 0, runsNotEntered: 0,
      runsInProgress: bars.filter((b) => b.kind === 'run' && b.e === null).length, runsUncounted: [], runsUnplaced: 0, checksUnplaced: 0,
      runsSessionUnknown: null, checksGateUnplaced: null };
    return { goalRef, from: new Date(from).toISOString(), to: new Date(to).toISOString(), granularity: hour ? 'hour' : 'day', timeZone, now, cells,
      totals: { steps: sum('steps'), querySteps: sum('querySteps'), edits: sum('edits'), editsUnknown: 0, checks: sum('checks'), complete: true },
      coverage: { ...cov, queries: { ...cov, runsCounted: QUERIES.filter((q) => q.e !== null).length, runsInProgress: 1 } },
      recordingSince: null, checksAttribution: 'round_start', complete: true };
  }

  /* ---------------- timeline ---------------- */
  function timeline() {
    const tasks = [];
    for (const t of spec.values()) {
      const segs = [];
      const push = (from, state, point = null) => { if (segs.length) segs.at(-1).to = from; segs.push({ from, to: null, state, point }); };
      const added = t.extra.rev === 2 ? revAt[2] : revAt[1];
      segs.push({ from: null, to: null, state: 'not_in_plan', point: null });
      push(added, t.story === 'cancelled' || t.story === 'superseded' ? 'pending' : 'pending');
      if (t.story === 'cancelled') push(revAt[2], 'cancelled');
      if (t.story === 'superseded') push(revAt[2], 'superseded');
      if (t.story === 'deferred') push(revAt[3], 'deferred');
      for (const b of barsOf(t.id).sort((a, c) => a.s - c.s)) {
        if (b.kind === 'run') {
          push(b.startAt, 'running');
          if (b.endAt !== null) {
            const next = { completed: 'awaiting_check', failed: 'run_failed', interrupted: 'interrupted', paused: 'paused', outcome_unknown: 'outcome_unknown' }[b.result] ?? 'pending';
            push(b.endAt, next, { kind: 'run_end', source: runRef(b.id) });
          }
        } else {
          push(b.startAt, 'verifying');
          if (b.endAt !== null) push(b.endAt, { PASS: 'satisfied', FAIL: 'check_failed', INCONCLUSIVE: 'check_incomplete' }[b.result] ?? 'pending');
        }
      }
      tasks.push({ taskId: t.id, segments: segs, untimedPoints: [] });
    }
    return { goalRef, approximate: true, tasks, next: null };
  }

  /* ---------------- executions ---------------- */
  const executions = bars.filter((b) => b.kind === 'run').sort((a, b) => a.s - b.s).map((b) => ({
    run: { ref: runRef(b.id), task: taskTriple(b.task), startedAt: b.startAt, endedAt: b.endAt, status: b.e === null ? 'running' : 'ended' } }));
  const running = bars.filter((b) => b.kind === 'run' && b.e === null).map((b, i) => ({
    run: { kind: 'run', runRef: runRef(b.id), taskId: b.task }, workspaceId: W, sessionRef: sessionRef(b.session), callId: 'call-' + b.id,
    tool: 'run_command', commandPreview: ['npm run test:web -- tests/web/maps', 'npx vitest run tests/web/pages/Main', 'npm run typecheck:web', 'npx playwright test tests/e2e/taskmap.e2e.test.ts'][i % 4],
    expectedMs: 300000, startedAt: new Date(Date.parse(now) - (3 + i * 4) * 60000).toISOString(), elapsedMs: (3 + i * 4) * 60000, lineMs: 3600000, overLine: false }));

  /* ---------------- detail ---------------- */
  function detail(input) {
    const taskId = input?.node?.ref?.taskId; const section = String(input?.section ?? 'summary');
    const t = spec.get(taskId);
    if (!t) return null;
    const node = { kind: 'task', ref: taskTriple(taskId), planRef };
    if (section === 'participants') {
      const seen = [...new Set(barsOf(taskId).map((b) => b.line))];
      return { section, items: seen.map((id) => ({ ...brief(id), via: id === ownerLine(taskId) ? 'responsible' : 'participates' })).filter((x) => x.key), nextCursor: null, sourceCursor: CURSOR };
    }
    if (section === 'risks') {
      const mine = new Set(t.files);
      const items = [...spec.values()].filter((o) => o.id !== taskId && !o.deps.includes(taskId) && !t.deps.includes(o.id) && o.files.some((f) => mine.has(f)))
        .slice(0, 6).map((o) => ({ task: taskTriple(o.id), title: o.title, shared: { kind: 'file', paths: o.files.filter((f) => mine.has(f)) } }));
      return { section, items, nextCursor: null, sourceCursor: CURSOR };
    }
    if (section === 'anomalies') return { section, items: [], nextCursor: null, sourceCursor: CURSOR };
    const row = rows.find((r) => r.ref.taskId === taskId);
    const line = ownerLine(taskId);
    const ran = barsOf(taskId).some((b) => b.kind === 'run');
    return {
      section: 'summary', node, pin: { ref: planRef, revision: 3 },
      task: { task: taskTriple(taskId), planRef, title: t.title, workspaceId: W, phase: row.effectivePhase, phaseCause: row.phaseCause ?? null,
        disposition: row.disposition, display: { neverRanTerminal: null, anomaly: null, attention: null },
        module: row.definition.scope.kind === 'module' ? { projectId: P, moduleId: row.definition.scope.moduleRef } : null,
        owners: line && brief(line) ? [brief(line)] : [], participatedLines: { status: 'exact', value: new Set(barsOf(taskId).map((b) => b.line)).size },
        plannedModules: row.definition.scope.kind === 'module' ? [{ projectId: P, moduleId: row.definition.scope.moduleRef }] : [],
        plannedFiles: t.files,
        actualFiles: ran ? { availability: 'available', value: t.files.map((path, i) => ({ path, workspaceId: W, certainty: i === t.files.length - 1 && t.story.startsWith('run') ? 'possible' : 'definite' })) }
          : { availability: 'unavailable', cause: 'not_recorded', reason: 'not run' },
        responsibleNow: line && ['run', 'run-2', 'check'].includes(t.story) ? [brief(line)] : [], responsibility: line ? 'has_responsibility' : 'none',
        holds: [], holdRelease: { availability: 'available', reason: null, route: 'tasks/hold/release', target: { task: taskTriple(taskId) }, pins: [] },
        dispatch: { request: null, cardBlocksClaim: false, claimBlockers: [], claimableNow: null, targetLoopBlockers: 'not_read', claimedPlanRef: null },
        stop: { request: null, claim: 'not_blocked_by_hold', steps: [] } },
      group: null, goal: null, module: null, line: null,
      notes: { status: 'not_available', reason: 'no_note_anchor' },
      fileRisks: { availability: 'unavailable', cause: 'not_recorded', reason: 'demo' }, sourceCursor: CURSOR,
    };
  }

  /* ---------------- the goal's own reads ---------------- */
  const waits = { goalRef, waits: [{ taskId: 'R07', reason: 'automation_confirmation_required:auto_reverify' }], goalBlocked: null };
  const changeFiles = [];
  for (const t of spec.values()) {
    if (!barsOf(t.id).some((b) => b.kind === 'run')) continue;
    for (const f of t.files) if (!changeFiles.some((c) => c.path === f)) changeFiles.push({ path: f, certainty: t.story.startsWith('run') ? 'possible' : 'definite' });
  }
  const workFiles = [];
  for (const t of spec.values()) if (['run', 'run-2', 'check'].includes(t.story)) for (const f of t.files) workFiles.push({ path: f, task: t.id });

  /* goals/delivery: two satisfied Tasks wait for the person's node review, one was reviewed */
  const deliveryNode = (id, pending, review) => {
    const t = spec.get(id); const last = barsOf(id).filter((b) => b.kind === 'check').at(-1);
    return { task: { taskId: id, title: t.title, taskKind: 'work', requirementLevel: 'required', disposition: 'active', phase: 'satisfied' },
      reduction: { revision: 2, phase: 'reduced', reducedAt: last?.endAt ?? revAt[3] },
      runs: barsOf(id).filter((b) => b.kind === 'run').map((b) => runRef(b.id)),
      files: t.files.map((path, i) => ({ path, blob: 'blob-' + id + '-' + i, sharedWithGoalRefs: [] })),
      review, pending,
      draft: pending ? { status: 'ready', text: t.title + '：' + (INSTRUCTION[id] ?? '按计划改完，检查已过。'), request: null, requestedAt: last?.endAt ?? revAt[3], failureReason: null } : null };
  };
  const delivery = (goalValue) => ({ ...goalValue, nodes: [deliveryNode('D04', true, null), deliveryNode('R06', true, null)], secretary: null });

  const summary = {
    tasks: rows.length, stages: STAGES.length, edges: dependsOn.length, bars: bars.length, queries: QUERIES.length, lines: LINES.length,
    span: { from: iso(0), to: iso(nowW), workDays: +(nowW / DAY).toFixed(2) }, missingFiles,
    states: rows.reduce((a, r) => { const k = r.disposition !== 'active' ? r.disposition : r.effectivePhase; a[k] = (a[k] ?? 0) + 1; return a; }, {}),
    fanOut: Object.entries(dependsOn.reduce((a, d) => { a[d.dependsOnId] = (a[d.dependsOnId] ?? 0) + 1; return a; }, {})).filter(([, n]) => n >= 5).map(([id, n]) => id + ':' + n),
  };
  return { graph, plan, hover, linesList, linesArchived, lineDetail, trackPage, calendar, timeline, executions, running, detail, waits, delivery,
    changeFiles, workFiles, revAt, summary, nowIso: now, taskTitle: (id) => spec.get(id)?.title ?? id };
}

function topo(ids, depsOf) {
  const out = []; const seen = new Set(); const visiting = new Set();
  const visit = (id) => {
    if (seen.has(id)) return;
    if (visiting.has(id)) throw new Error('cycle at ' + id);
    visiting.add(id);
    for (const d of depsOf(id)) visit(d);
    visiting.delete(id); seen.add(id); out.push(id);
  };
  ids.forEach(visit);
  return out;
}
