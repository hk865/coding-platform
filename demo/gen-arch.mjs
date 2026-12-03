// Builds arch.json for complex.scene.mjs from the REAL source tree (run in the WSL tree root, read-only there):
//   node <this folder>/gen-arch.mjs
// modules  = directories (top-level areas, WorkGraph's submodules, Contracts' and Web's subfolders, every component
//            and page folder), names and responsibilities from the folders' own README headings where there is one;
// edges    = relative import statements between the files of two modules (deepest owner), type-only when every
//            import between the pair is `import type`; inside a leaf module, imports between its interface groups;
// declared = docs/refactor/module-target.json's module and submodule dependencies;
// files    = `git ls-files` (the workspace's real paths, the page's bands come from these);
// semantic = a handful of links and three flows whose ends are real exported symbols (checked here).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = new URL('./arch.json', import.meta.url);
const P = 'e3w-scene';
const { canonicalJson } = await import(pathToFileURL(join(process.cwd(), 'dist/contracts/canonical-json.js')).href);

const files = execSync('git ls-files', { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean).sort();
const fileSet = new Set(files);
const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

/* ------------------------------------------------------------------ modules */

const TOP = [
  ['src/app', 'Host', 'Host 进程：启动平台实例、HTTP 路由、变化推送、关注观察，并发工作台的静态页面。'],
  ['src/composition', 'Composition', '把各模块装配成一个平台实例（组合根），对外端口都经 trackedCall。'],
  ['src/business/workflow', 'Workflow', '目标、计划、执行、检查与返工的业务流程与策略；不直接写表。'],
  ['src/core/agent-runtime', 'AgentRuntime', 'Kernel 的执行、控制与观察；咨询的一次执行；工作记录历史的桥接。'],
  ['src/core/work-graph', 'WorkGraph', '平台的事实：目标、计划、任务、工作线、检查、笔记和读模型；状态迁移只经 state/。'],
  ['src/core/workspace', 'WorkspaceTools', '工作区的文件、命令、git 与沙箱工具。'],
  ['src/core/record-store', 'RecordStore', '记录存储：内存和 SQLite 两种后端、提交游标与变化流的来源。'],
  ['src/contracts', 'Contracts', '各模块共用的数据结构、拒绝与结果形状、路由表和提示词包；不含行为。'],
  ['src/web', 'Web', '新工作台前端：Vite + React 的单页应用，只依赖 Contracts。'],
  ['vendor/coding-agent', 'Kernel', '冻结的运行依赖（coding-agent 的 dist）；补丁只经 scripts/build-kernel-patch.mjs。'],
];
const WG_NAMES = {
  architecture: '架构目录', communication: '通信', configuration: '配置', evidence: '证据', knowledge: '知识库',
  materials: '材料', model: '模型与端口', notes: '笔记', persistence: '持久化', queries: '咨询', sessions: '会话与工作线',
  state: '状态机', tasks: '任务', views: '读模型', 'communication/decision-source': '决定来源',
};
const WEB_NAMES = { api: '接口层', components: '共用组件', maps: '地图布局', pages: '页面', styles: '样式', 'view-model': '视图模型' };
const PAGE_NAMES = { Main: '主对话', TaskMap: '任务图', ArchOverview: '架构图', Plan: '计划', Decide: '需要你决定', Settings: '设置',
  Done: '交付', Member: '成员', Chain: '执行链', Goals: '目标' };
const CONTRACT_NAMES = { core: '核心契约', prompts: '提示词包', validation: '校验' };

/** The README's first heading after the folder path: `# src/web/maps/：地图的布局纯函数` -> 地图的布局纯函数. */
function readmeLine(dir) {
  const file = join(dir, 'README.md');
  if (!existsSync(file)) return '';
  const head = readFileSync(file, 'utf8').split('\n').find((line) => line.startsWith('# ')) ?? '';
  const text = head.replace(/^#\s+/, '').replace(/^`?[\w./-]+`?\s*[：:]\s*/, '').trim();
  return text.length > 80 ? text.slice(0, 78) + '…' : text;
}
const subdirs = (dir) => [...new Set(files.filter((f) => f.startsWith(dir + '/')).map((f) => f.slice(dir.length + 1).split('/'))
  .filter((parts) => parts.length > 1).map((parts) => parts[0]))].sort();

const modules = [];
const parentOf = [];
const add = (id, name, responsibility, parent) => {
  modules.push({ ref: { projectId: P, moduleId: id }, name, responsibility: responsibility || readmeLine(id) || name, paths: [id], interfaces: [] });
  if (parent) parentOf.push({ parent: { projectId: P, moduleId: parent }, child: { projectId: P, moduleId: id } });
};
for (const [id, name, text] of TOP) add(id, name, readmeLine(id) || text, null);
for (const sub of subdirs('src/core/work-graph')) add('src/core/work-graph/' + sub, WG_NAMES[sub] ?? sub, '', 'src/core/work-graph');
for (const sub of subdirs('src/core/work-graph/communication')) {
  add('src/core/work-graph/communication/' + sub, WG_NAMES['communication/' + sub] ?? sub, '', 'src/core/work-graph/communication');
}
for (const sub of subdirs('src/contracts')) add('src/contracts/' + sub, CONTRACT_NAMES[sub] ?? sub, '', 'src/contracts');
for (const sub of subdirs('src/web')) add('src/web/' + sub, WEB_NAMES[sub] ?? sub, '', 'src/web');
for (const sub of subdirs('src/web/components')) add('src/web/components/' + sub, sub, '', 'src/web/components');
for (const sub of subdirs('src/web/pages')) add('src/web/pages/' + sub, PAGE_NAMES[sub] ? PAGE_NAMES[sub] + ' ' + sub : sub, '', 'src/web/pages');
const byId = new Map(modules.map((m) => [m.ref.moduleId, m]));
const hasKids = new Set(parentOf.map((e) => e.parent.moduleId));

/* interfaces: the hand-written ones of the earlier ArchOverview scene, only for leaf modules and only real paths */
const old = JSON.parse(readFileSync('tests/web/scenes/ArchOverview.scene.json', 'utf8')).routes['architecture/read'].value.catalog.catalog.modules;
for (const m of old) {
  const mine = byId.get(m.ref.moduleId);
  if (!mine || hasKids.has(mine.ref.moduleId)) continue;
  for (const it of m.interfaces ?? []) {
    const paths = it.paths.filter((p) => fileSet.has(p) || isDir(p));
    if (paths.length > 0) mine.interfaces.push({ id: it.id, description: it.description, paths });
  }
}

function ownerOf(path) {
  let best = null;
  for (const m of modules) {
    const id = m.ref.moduleId;
    if ((path === id || path.startsWith(id + '/')) && (best === null || id.length > best.length)) best = id;
  }
  return best;
}
function interfaceOf(moduleId, path) {
  let best = null; let len = -1;
  for (const it of byId.get(moduleId)?.interfaces ?? []) {
    for (const p of it.paths) if ((path === p || path.startsWith(p + '/')) && p.length > len) { best = it.id; len = p.length; }
  }
  return best;
}

/* ------------------------------------------------------------------ imports */

const source = files.filter((f) => /^src\/.*\.(ts|tsx)$/.test(f));
const RE = /(?:^|[\n;])\s*(?:import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|[\n;])\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
function resolveSpec(from, spec) {
  if (!spec.startsWith('.')) return null;
  const base = normalize(join(dirname(from), spec)).replace(/\\/g, '/');
  const tries = [base, base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'), base.replace(/\.mjs$/, '.mts'), base + '.ts', base + '/index.ts'];
  return tries.find((t) => fileSet.has(t)) ?? null;
}
const pairs = new Map(); // "a|b" -> { n, value }
const ifacePairs = new Map();
let importCount = 0; let unresolved = 0;
const fileImports = new Map();
for (const f of source) {
  const text = readFileSync(f, 'utf8');
  const mf = ownerOf(f);
  for (const m of text.matchAll(RE)) {
    const spec = m[3] ?? m[4] ?? m[5];
    if (!spec || !spec.startsWith('.')) continue;
    const target = resolveSpec(f, spec);
    if (target === null) { unresolved += 1; continue; }
    importCount += 1;
    const clause = (m[2] ?? '').trim();
    const typeOnly = !!m[1] || (/^\{[\s\S]*\}$/.test(clause) && clause.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith('type ')));
    (fileImports.get(f) ?? fileImports.set(f, []).get(f)).push(target);
    const mt = ownerOf(target);
    if (mf === null || mt === null) continue;
    if (mf !== mt) {
      const key = mf + '|' + mt;
      const e = pairs.get(key) ?? { n: 0, value: 0 };
      e.n += 1; if (!typeOnly) e.value += 1;
      pairs.set(key, e);
    } else {
      const a = interfaceOf(mf, f); const b = interfaceOf(mf, target);
      if (a && b && a !== b) {
        const key = mf + '|' + a + '|' + b;
        ifacePairs.set(key, (ifacePairs.get(key) ?? 0) + 1);
      }
    }
  }
}

const nodes = modules.map((m) => ({ nodeId: 'module:' + m.ref.moduleId, kind: 'module', name: m.name, path: m.ref.moduleId,
  structuralKey: 'module:' + m.ref.moduleId, contentDigest: 'd' }));
for (const m of modules) for (const it of m.interfaces) {
  const gid = canonicalJson([m.ref.moduleId, it.id]);
  nodes.push({ nodeId: 'interface:' + gid, kind: 'interface', name: it.id, path: m.ref.moduleId, structuralKey: 'interface:' + gid, contentDigest: 'd' });
}
const edges = [];
for (const [key, e] of [...pairs].sort()) {
  const [a, b] = key.split('|');
  edges.push({ edgeId: String(edges.length), fromNode: 'module:' + a, toNode: 'module:' + b,
    kind: e.value === 0 ? 'type_references' : 'module_dependency', structuralKey: 'module:' + a + '->module:' + b, count: e.n });
}
for (const [key, n] of [...ifacePairs].sort()) {
  const [m, a, b] = key.split('|');
  const ga = canonicalJson([m, a]); const gb = canonicalJson([m, b]);
  edges.push({ edgeId: String(edges.length), fromNode: 'interface:' + ga, toNode: 'interface:' + gb, kind: 'interface_uses',
    structuralKey: 'interface:' + ga + '->interface:' + gb, count: n });
}

/* ------------------------------------------------------------------ declared dependencies */

const target = JSON.parse(readFileSync('docs/refactor/module-target.json', 'utf8'));
const idOfTarget = new Map(target.modules.map((m) => [m.id, m.path.replace(/\/$/, '')]));
const dependencies = [];
for (const m of target.modules) {
  const from = idOfTarget.get(m.id);
  for (const dep of m.dependencies ?? []) {
    const to = idOfTarget.get(dep);
    if (byId.has(from) && to && byId.has(to)) dependencies.push({ from: { projectId: P, moduleId: from }, to: { projectId: P, moduleId: to }, reason: '边界检查声明的模块依赖（module-target.json）。' });
  }
  for (const sub of m.submodules ?? []) {
    const sp = (s) => from + '/' + s.replace(/\/$/, '');
    const subPath = new Map((m.submodules ?? []).map((s) => [s.id, sp(s.path)]));
    for (const dep of sub.dependencies ?? []) {
      const a = subPath.get(sub.id); const b = subPath.get(dep);
      if (byId.has(a) && byId.has(b)) dependencies.push({ from: { projectId: P, moduleId: a }, to: { projectId: P, moduleId: b }, reason: 'WorkGraph 子模块声明的依赖（module-target.json）。' });
    }
  }
}

/* ------------------------------------------------------------------ semantic links and flows (real symbols) */

function symbolAt(path, name) {
  if (!fileSet.has(path)) return null;
  const lines = readFileSync(path, 'utf8').split('\n');
  const re = new RegExp('(export\\s+(default\\s+)?(async\\s+)?(function\\*?|class|const|let|type|interface)\\s+' + name + '\\b)|(^\\s+(async\\s+)?' + name + '\\s*[(:=])');
  const at = lines.findIndex((line) => re.test(line));
  return at < 0 ? null : at + 1;
}
const missing = [];
const end = (path, name) => {
  const line = name ? symbolAt(path, name) : null;
  if (!fileSet.has(path)) missing.push(path);
  else if (name && line === null) missing.push(path + '#' + name);
  const moduleId = ownerOf(path);
  const symbol = name && line !== null ? { language: 'typescript', qualifiedName: name, signatureDigest: 'd', range: { startLine: line, endLine: line + 2 }, fileDigest: 'd' } : null;
  return {
    anchor: symbol === null ? { kind: 'file', path } : { kind: 'file', path, symbol },
    request: symbol === null ? { kind: 'file', path } : { kind: 'file', path, symbolRequest: { language: 'typescript', name } },
    moduleId, unresolved: moduleId === null ? 'not_owned' : null, anchorStatus: 'live', anchorRetiredReasons: [],
    _line: line,
  };
};
const LINKS = [
  ['sem-submit', '输入框发请求', 'calls', ['src/web/components/Composer/submit.ts', 'useSubmitRequest'], ['src/web/api/client.ts', 'createHostClient'], null, '输入框发送时经接口层的 post 发 requests/submit，回答再读一次 requests/read。'],
  ['sem-route', 'Host 收请求', 'calls', ['src/web/api/client.ts', 'createHostClient'], ['src/app/core-routes.ts', null], null, '浏览器的 /api/real/core/<路由> 由 Host 的核心路由表接住，按路由名分发。'],
  ['sem-consult', '咨询交给秘书', 'calls', ['src/app/core-routes.ts', null], ['src/business/workflow/consultation.ts', null], ['src/composition/create-platform.ts', null], '路由经组合根的平台端口进 Workflow 的咨询流程，秘书是这次咨询的接收者。'],
  ['sem-queryjob', '咨询落成一次查询', 'data', ['src/business/workflow/consultation.ts', null], ['src/core/work-graph/queries/query-job-service.ts', null], null, '一次咨询在 WorkGraph 里记成 QueryJob，轮次和回答都挂在它下面。'],
  ['sem-queryrun', '查询的一次执行', 'spawns', ['src/core/work-graph/queries/query-job-service.ts', null], ['src/core/agent-runtime/query-execution.ts', null], null, 'QueryJob 的一轮由 AgentRuntime 准备输入并在 Kernel 里跑一次只读执行。'],
  ['sem-kernel', 'Runtime 起 Kernel', 'spawns', ['src/core/agent-runtime/query-execution.ts', null], ['vendor/coding-agent/dist/public-api.js', null], null, '只读执行在冻结的 coding-agent 里起一个会话。'],
  ['sem-select', '采用方案 X', 'calls', ['src/web/pages/Main/actions.ts', 'useSelectIdea'], ['src/app/core-routes.ts', null], null, '方案卡的“采用方案 X”发 requests/select-idea，只认 queued。'],
  ['sem-adopt', '采用写成计划修订', 'calls', ['src/business/workflow/workflow.ts', null], ['src/core/work-graph/tasks/plan-service.ts', null], null, '采用后 Workflow 让 WorkGraph 写一份新的计划修订，旧修订保留。'],
  ['sem-state', '计划修订推进任务状态', 'calls', ['src/core/work-graph/tasks/plan-service.ts', null], ['src/core/work-graph/state/task-machine.ts', null], null, '新修订里每个任务的阶段都经状态机的构造器算出，不在服务里直接写。'],
  ['sem-commit', '状态落盘', 'data', ['src/core/work-graph/persistence/record-codecs.ts', null], ['src/core/record-store/sqlite-record-store.ts', null], null, '记录经编解码表写进记录存储，提交游标随之前进。'],
  ['sem-track', '任务图读轨道', 'data', ['src/web/pages/TaskMap/queries.ts', null], ['src/core/work-graph/views/track-read-model.ts', null], ['src/app/core-routes.ts', null], '任务图的轨道按 15 分钟对齐的窗口读 activity/track，每页 500 条。'],
  ['sem-calendar', '活动日历', 'data', ['src/web/maps/calendar.ts', 'calendarActs'], ['src/core/work-graph/views/activity-read-model.ts', null], null, '活动日历照读模型给的天和小时画，完整的一天补真零。'],
  ['sem-arch', '架构图读当前目录', 'data', ['src/web/pages/ArchOverview/queries.ts', 'useArchReads'], ['src/core/work-graph/architecture/architecture-service.ts', null], null, '架构图整页读 architecture/read 的当前目录和观察到的模块引用。'],
  ['sem-feed', '变化推送', 'message', ['src/app/change-feed.ts', null], ['src/web/api/change-stream.ts', null], null, 'Host 把提交游标后的变化按项目和种类推给页面，页面只重读相关的查询。'],
  ['sem-hub', '失效表', 'callback', ['src/web/api/change-stream.ts', null], ['src/web/api/invalidation.ts', null], null, '变化流的每一条按 kinds 查失效表，只让相关的查询重读。'],
];
const evidence = (path, line, role) => ({ role, at: { path, range: { startLine: line ?? 1, endLine: line ?? 1 } } });
const sources = ['executor', 'adviser', 'executor', 'reviewer'];
const links = LINKS.map(([noteId, topic, relation, a, b, v, conclusion], n) => {
  const from = end(a[0], a[1]); const to = end(b[0], b[1]); const via = v ? end(v[0], v[1]) : null;
  const ev = [evidence(a[0], from._line, 'use'), evidence(b[0], to._line, 'wire')];
  for (const x of [from, to, via]) if (x) delete x._line;
  return { noteId, version: 1, state: 'accepted', relation, from, to, via, key: null, evidence: ev,
    verification: { status: n === 9 ? 'unchecked' : 'verified', ...(n === 9 ? { reason: 'refs_pending' } : {}) },
    currentEligible: n !== 9, topic, conclusion,
    source: { kind: 'agent', sessionRef: { projectId: P, sessionId: 'line-' + sources[n % 4] }, runRef: null, queryRunRef: null, duty: sources[n % 4] },
    goalId: null, confirmedByUser: n % 3 === 0, freshness: n === 9 ? 'stale' : 'fresh' };
});
const L = Object.fromEntries(links.map((l) => [l.noteId, l]));
const step = (id) => ({ link: id, item: L[id], problem: null });
const flows = [
  { noteId: 'flow-composer', version: 1, state: 'accepted', topic: '从输入框发一条请求到秘书', conclusion: '输入框 → 接口层 → Host 路由 → Workflow 咨询 → QueryJob → 一次只读执行，六步都对得上。',
    source: L['sem-submit'].source, goalId: null, steps: ['sem-submit', 'sem-route', 'sem-consult', 'sem-queryjob', 'sem-queryrun', 'sem-kernel'].map(step), gapsAfter: [], currentEligible: true, freshness: 'fresh' },
  { noteId: 'flow-adopt', version: 1, state: 'accepted', topic: '采用一份计划', conclusion: '方案卡点采用以后，计划修订经状态机落盘；Host 到 Workflow 那一步还没写下来。',
    source: L['sem-select'].source, goalId: null, steps: ['sem-select', 'sem-adopt', 'sem-state', 'sem-commit'].map(step), gapsAfter: [1], currentEligible: false, freshness: 'fresh' },
  { noteId: 'flow-track', version: 1, state: 'accepted', topic: '任务图的轨道和日历怎么来', conclusion: '页面读轨道和日历两份读模型，变化推送让它们重读。',
    source: L['sem-track'].source, goalId: null, steps: ['sem-track', 'sem-calendar', 'sem-feed', 'sem-hub'].map(step), gapsAfter: [], currentEligible: true, freshness: 'fresh' },
];

/* ------------------------------------------------------------------ out */

const ownedCounts = {};
for (const f of files) { const o = ownerOf(f); if (o) ownedCounts[o] = (ownedCounts[o] ?? 0) + 1; }
const out = {
  generatedFrom: execSync('git log --oneline -1', { encoding: 'utf8' }).trim(),
  catalog: { modules, dependencies, requireDag: true, containment: { parentOf } },
  observed: { nodes, edges },
  files,
  semantic: { links, flows },
  stats: { files: files.length, sourceFiles: source.length, modules: modules.length, moduleEdges: pairs.size, interfaceEdges: ifacePairs.size,
    importStatements: importCount, unresolvedImports: unresolved, declared: dependencies.length, ownedCounts },
};
writeFileSync(OUT, JSON.stringify(out));
console.log(JSON.stringify(out.stats, null, 1).slice(0, 4000));
console.log('missing semantic ends:', missing);
const top = [...pairs].sort((a, b) => b[1].n - a[1].n).slice(0, 15).map(([k, e]) => k + ' ' + e.n + (e.value ? '' : ' (type)'));
console.log(top.join('\n'));
