/**
 * The complex demo scene: Main, the task map and the architecture map read a busy project.
 *
 *   task side   world.mjs: the adopted plan "重建工作台前端" (7 stages, ~80 tasks, ~200 dependencies), 15 work lines,
 *               every Run / check / consultation bar over about five days, the activity calendar, the timeline;
 *   arch side   arch.json (gen-arch.mjs): the REAL module graph of this repository (81 directory modules, the import
 *               counts between them, the real file list, module-target.json's declared dependencies), plus 15
 *               semantic links and three flows whose ends are real exported symbols.
 *
 * Goal 'scene-goal' is the demo Goal (renamed 重建工作台前端); every other Goal and route falls back to the board-check
 * scenes (Main ?? TaskMap ?? ArchOverview). The demo is read-only: every write answers a rejection.
 *
 * Env: DEMO_NOW (ISO) fixes the instant every time is placed against; without it the data follows the clock (re-placed
 * at each new 5-minute step, see placeNow). DEMO_TREE is the
 * WSL tree whose tests/web/scenes and files are read (default: the current directory, which serve.sh sets to the app checkout).
 * Used by serve.mjs (long-running) and by shoot.mjs (`scene: '<abs path>/complex.scene.mjs'`).
 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildWorld, GOAL, OBJECTIVE, P, W } from './world.mjs';

const TREE = process.env.DEMO_TREE || process.cwd();
const SC = TREE + '/tests/web/scenes/';
const { scene: main } = await import(SC + 'Main.scene.mjs');
const { scene: tm } = await import(SC + 'TaskMap.scene.mjs');
const { scene: ov } = await import(SC + 'ArchOverview.scene.mjs');

const ARCH = JSON.parse(readFileSync(new URL('./arch.json', import.meta.url), 'utf8'));
const floor5 = (ms) => new Date(Math.floor(ms / 300000) * 300000).toISOString();
/* Without DEMO_NOW the data follows the clock: every answer first re-places the world against the current 5-minute
   step, so a server left running for hours still shows a busy "now" (reload the page to see the newer placement). */
const FIXED_NOW = process.env.DEMO_NOW ? new Date(process.env.DEMO_NOW).toISOString() : null;
let NOW = null;
let WORLD = null;
function placeNow() {
  const at = FIXED_NOW ?? floor5(Date.now());
  if (at !== NOW) { NOW = at; WORLD = buildWorld({ now: NOW, files: ARCH.files }); }
}
placeNow();
const FILES = new Set(ARCH.files);
const MODULES = ARCH.catalog.modules;
const MOD = new Map(MODULES.map((m) => [m.ref.moduleId, m]));
const PARENT = new Map(ARCH.catalog.containment.parentOf.map((e) => [e.child.moduleId, e.parent.moduleId]));

const ready = (value) => ({ status: 'ready', value });
/* 'forbidden' is a code the Host really answers; the page words it 这次写入没有被允许。 */
const READ_ONLY = { status: 'rejected', code: 'forbidden', reason: '演示数据是只读的，这次写没有发出去' };
const NOT_FOUND = { status: 'rejected', code: 'not_found', reason: 'not in the complex demo' };
const WRITE = /(^|\/)(submit|ask|answer|select-idea|cancel|seen|pin|unpin|set|accept-partial|copy-confirm|overlap-release|release|requeue|commit|recover|stop|continue|deepen|rework|propose|apply|abandon|withdraw|send|hold|release-hold|resolve-unknown|backfill|start|save|restore|archive|create|delete|rename|disposition)$/;
const isWrite = (route, body) => (body && typeof body === 'object' && 'request' in body) || (WRITE.test(route) && route !== 'architecture/semantic-links/check');

const isGoal = (input) => (input?.goalRef?.goalId ?? input?.goalId) === GOAL;

/* ------------------------------------------------------------------ the architecture reads */

function groupOf(moduleId) {
  const m = MOD.get(moduleId);
  if (!m) return null;
  const ancestor = [];
  for (let up = PARENT.get(moduleId); up; up = PARENT.get(up)) ancestor.unshift({ ref: MOD.get(up).ref, name: MOD.get(up).name });
  return { ref: m.ref, name: m.name, path: m.paths.length === 1 ? m.paths[0] : null, paths: m.paths, ancestor };
}
function ownerOf(path) {
  let best = null;
  for (const m of MODULES) { const id = m.ref.moduleId; if ((path === id || path.startsWith(id + '/')) && (best === null || id.length > best.length)) best = id; }
  return best;
}
function interfaceOf(moduleId, path) {
  let best = null; let len = -1;
  for (const it of MOD.get(moduleId)?.interfaces ?? []) for (const p of it.paths) if ((path === p || path.startsWith(p + '/')) && p.length > len) { best = it.id; len = p.length; }
  return best;
}
const CATALOG = ready({
  baseline: { ref: { aggregateType: 'ArchitectureBaselineRevision', projectId: P, baselineId: 'scene-baseline', revision: 1 }, revision: 1, schemaVersion: 1,
    baselineId: 'scene-baseline', contentRevision: 1, contentDigest: 'd', content: { constraints: [] } },
  catalog: { ref: { aggregateType: 'ArchitectureCatalogRevision', projectId: P, catalogId: 'scene-catalog' }, revision: 4,
    baselineRef: { aggregateType: 'ArchitectureBaselineRevision', projectId: P, baselineId: 'scene-baseline', revision: 1 }, schemaVersion: 1,
    catalog: ARCH.catalog, since: 'c0000000040' },
});
const CAPTURE = { projectId: P, workspaceId: W, captureId: ARCH.generatedFrom.split(' ')[0] };
const observation = () => ready({
  current: { captureRef: { aggregateType: 'ObservedArchitecture', ...CAPTURE },
    persistedRef: { capture: { ...CAPTURE, workspaceRevision: 1, sourceDigest: 'd', configDigest: 'd', indexVersion: 'typescript-source-index@1' },
      material: { kind: 'artifact', contentType: 'application/json', digest: 'd', sizeBytes: 1, source: { kind: 'workspace', refId: W, revision: '1' } } },
    observedAt: new Date(Date.parse(NOW) - 47 * 60000).toISOString() },
  previous: null, previousPersistedRef: null, autoCapture: null,
});
function observedPage(input) {
  const limit = Number(input?.page?.limit) || 200;
  const at = Number(input?.page?.cursor ?? 0) || 0;
  const all = ARCH.observed.edges;
  const edges = all.slice(at, at + limit);
  return ready({ selection: input?.selection ?? { kind: 'observed' }, nodes: at === 0 ? ARCH.observed.nodes : [], edges, unresolved: [],
    nextCursor: at + limit < all.length ? String(at + limit) : null, sourceCursor: 'c0000000042', noVerdict: true });
}
const changeScope = () => {
  const files = WORLD.changeFiles.map(({ path, certainty }) => {
    const moduleId = ownerOf(path);
    return { path, moduleRef: moduleId ? { projectId: P, moduleId } : null, interfaceId: moduleId ? interfaceOf(moduleId, path) : null, certainty };
  });
  const byModule = new Map();
  for (const f of files) {
    if (!f.moduleRef) continue;
    const row = byModule.get(f.moduleRef.moduleId) ?? { moduleRef: f.moduleRef, changed: 0, possible: 0 };
    if (f.certainty === 'definite') row.changed += 1; else row.possible += 1;
    byModule.set(f.moduleRef.moduleId, row);
  }
  const modules = [...byModule.values()].sort((a, b) => a.moduleRef.moduleId.localeCompare(b.moduleRef.moduleId));
  return ready({ goalRef: { aggregateType: 'Goal', projectId: P, goalId: GOAL }, files, modules,
    counts: { files: files.length, changed: files.filter((f) => f.certainty === 'definite').length, possible: files.filter((f) => f.certainty === 'possible').length },
    complete: true, sourceCursor: 'c0000000042' });
};
const workScope = () => {
  const files = []; const modules = new Map();
  for (const { path, task } of WORLD.workFiles) {
    const moduleId = ownerOf(path);
    const label = path.split('/').pop();
    const existing = files.find((f) => f.path === path);
    if (existing) { existing.tasks.push({ goalId: GOAL, taskId: task }); continue; }
    files.push({ kind: 'file', nodeRef: { kind: 'file', path }, label, path, module: moduleId ? groupOf(moduleId) : null, tasks: [{ goalId: GOAL, taskId: task }] });
    if (moduleId) {
      const m = modules.get(moduleId) ?? { kind: 'module', nodeRef: { kind: 'module', ref: MOD.get(moduleId).ref }, label: MOD.get(moduleId).name,
        module: groupOf(moduleId), files: [], tasks: [], claimedWithoutFiles: false };
      m.files.push(path);
      if (!m.tasks.some((t) => t.taskId === task)) m.tasks.push({ goalId: GOAL, taskId: task });
      modules.set(moduleId, m);
    }
  }
  const runs = WORLD.running.map((r) => ({ ref: r.run.runRef, task: { projectId: P, goalId: GOAL, taskId: r.run.taskId },
    planRef: { aggregateType: 'PlanRevision', projectId: P, planId: 'scene-plan' }, status: 'running', writeScope: null }));
  return ready({ workspace: { projectId: P, workspaceId: W }, runs, files, modules: [...modules.values()],
    counts: { runs: runs.length, files: files.length, modules: modules.size }, sources: { catalog: 'available' } });
};
function find(input) {
  const needle = String(input?.needle ?? '').trim().toLowerCase();
  const limit = Number(input?.page?.limit) || 6;
  const items = [];
  if (needle !== '') {
    for (const m of MODULES) {
      const on = [];
      if (m.name.toLowerCase().includes(needle)) on.push('name');
      if (m.ref.moduleId.toLowerCase().includes(needle)) on.push('path');
      if (on.length) items.push({ kind: 'module', nodeRef: { kind: 'module', ref: m.ref }, label: m.name, path: m.paths[0] ?? null, paths: m.paths, module: groupOf(m.ref.moduleId), matchedOn: on });
    }
    for (const f of ARCH.files) {
      const base = f.split('/').pop().toLowerCase();
      if (!base.includes(needle) && !f.toLowerCase().includes(needle)) continue;
      const moduleId = ownerOf(f);
      items.push({ kind: 'file', nodeRef: { kind: 'file', path: f }, label: f.split('/').pop(), path: f, paths: [f], module: moduleId ? groupOf(moduleId) : null,
        language: /\.tsx?$/.test(f) ? 'typescript' : 'text', nonBlankLines: 0, matchedOn: base.includes(needle) ? ['basename'] : ['path'] });
    }
  }
  return ready({ needle, items: items.slice(0, limit), counts: { files: items.filter((i) => i.kind === 'file').length, modules: items.filter((i) => i.kind === 'module').length, total: items.length },
    nextCursor: items.length > limit ? String(limit) : null,
    sources: { fileGraph: { availability: 'available', captureRef: { aggregateType: 'ObservedArchitecture', ...CAPTURE } }, catalog: { availability: 'available', revision: 4 } },
    readThrough: 'c0000000042' });
}
const NOTES = {
  'module:src/web/maps': { label: '地图布局：纯函数，不碰 DOM', sections: { status: '十个文件，各画板原来各抄一份的已经合成一份', decided: '长度按 13px 设计稿算，画的时候乘字号比例', open: 'arch-layout 的车道不够时怎么加，还在审', next: '把 view-model 里的状态顺序旧副本换成 state.ts' } },
  'module:src/web/pages/ArchOverview': { label: '架构图整页', sections: { status: '分层图和详情已经换成新页；语义联系的流程那一块自动返工到了上限', risks: 'src/web 的模块在总览里归到“支撑”那一行（areaOfPath 只认 src/ui）' } },
  'module:src/core/work-graph': { label: 'WorkGraph：平台的事实', sections: { decided: '状态迁移只经 state/ 的构造器', open: 'notes 子模块的写点还要经 knowledge' } },
  'module:src/web/api': { label: '接口层', sections: { decided: '只有 api/ 碰 fetch 和变化流', next: '失效表按 kinds 收窄，拿不准的算全部' } },
};
const notes = (input) => {
  const a = input?.anchor ?? {};
  const key = a.kind === 'module' ? 'module:' + a.moduleId : 'file:' + a.path;
  const note = NOTES[key];
  return ready({ items: note ? [note] : [], next: null, complete: true, readBasis: {}, warnings: [], coverage: { checkedItems: note ? 1 : 0, uncheckedItems: 0, filesRead: 0 } });
};
const OPERATIONS = ready([
  { operation: { aggregateType: 'CoreOperation', projectId: P, operationId: 'cold_start:' + P }, action: 'role_line', phase: 'completed', actionPhase: 'done',
    result: { status: 'done', reason: null }, plannedRounds: 3, followUp: null },
  { operation: { aggregateType: 'CoreOperation', projectId: P, operationId: 'exploration_followup:deepen:src/web/components' }, action: 'role_line', phase: 'running',
    actionPhase: 'regions', result: null, plannedRounds: 1, followUp: { kind: 'deepen', moduleRefs: [{ projectId: P, moduleId: 'src/web/components' }], reason: null, sourceBatchRef: null } },
]);
const KNOWLEDGE = ready({ branch: 'feat/reliability-and-structure', dirty: 4, files: 3, localOnly: false });
const semPage = (items, input) => (input?.cursor ? ready({ items: [], next: null, catalogRevision: 4 }) : ready({ items, next: null, catalogRevision: 4 }));

/* ------------------------------------------------------------------ files */

const MAIN_SPECIAL = new Set(['README.md', 'src/app/core-routes.ts', 'src/ui/views.ts', 'assets/legacy-note.txt', 'src/ui/notes.ts']);
function fileRead(input) {
  const path = String(input?.path ?? '');
  if (!FILES.has(path) || MAIN_SPECIAL.has(path)) return undefined;
  const full = join(TREE, path);
  let size = 0;
  try { size = statSync(full).size; } catch { return NOT_FOUND; }
  if (size > 400_000 || /\.(png|jpg|zip|gz|woff2?|ico)$/.test(path)) return { status: 'rejected', code: 'unsupported', reason: 'binary or too large for the demo' };
  const bytes = readFileSync(full);
  return ready({ path, content: bytes.toString('utf8'), digest: createHash('sha256').update(bytes).digest('hex'), sizeBytes: size, digestBasis: 'raw_bytes',
    version: input?.version ?? { kind: 'working_tree' }, readAt: NOW });
}
function uncommitted(input) {
  const paths = Array.isArray(input?.paths) ? input.paths : null;
  if (paths === null) return undefined;
  const live = new Set(WORLD.workFiles.map((f) => f.path));
  return ready({ repository: 'git', head: '1e61fca8000000000000000000000000000000000'.slice(0, 40),
    files: paths.map((path, i) => (live.has(path) ? { path, state: 'uncommitted', lines: { added: 12 + (i * 7) % 40, deleted: (i * 3) % 9 } } : { path, state: 'clean' })) });
}

/* ------------------------------------------------------------------ the scene */

let pageGoal = null;
function mine(route, input) {
  switch (route) {
    case 'tasks/query': {
      if (!isGoal(input)) return undefined;
      const rev = input?.planRef?.revision;
      if (typeof rev === 'number' && rev !== 3) return ready({ ...WORLD.graph, plan: { ...WORLD.graph.plan, revision: rev, planRevision: rev, acceptedAt: WORLD.revAt[rev] ?? WORLD.revAt[1] } });
      return ready(WORLD.graph);
    }
    case 'graph/hover': return isGoal(input) ? ready(WORLD.hover) : undefined;
    case 'graph/detail': { if (!isGoal(input)) return undefined; const d = WORLD.detail(input); return d ? ready(d) : NOT_FOUND; }
    case 'activity/track': return isGoal(input) ? ready(WORLD.trackPage(input)) : undefined;
    case 'activity/calendar': return isGoal(input) || input?.scope?.goalRef?.goalId === GOAL ? ready(WORLD.calendar(input)) : undefined;
    case 'tasks/timeline': return isGoal(input) ? ready(WORLD.timeline()) : undefined;
    case 'workflow/waits': return isGoal(input) ? ready(WORLD.waits) : undefined;
    case 'executions/list': {
      if (!isGoal(input)) return undefined;
      const at = Number(input?.page?.afterCursor ?? 0) || 0; const limit = Number(input?.page?.limit) || 100;
      return ready({ items: WORLD.executions.slice(at, at + limit), nextCursor: at + limit < WORLD.executions.length ? String(at + limit) : null, readThrough: null });
    }
    /* Main's board scene shows one run's steps as a damaged record (读不到这一次的步骤：原始记录损坏); in this demo
       that run reads like the other ended run, so the page has no read-failure text */
    case 'executions/steps':
      return input?.ref?.runId === 'scene-run-3' ? main.reply(route, { ...input, ref: { ...input.ref, runId: 'scene-run-2' } }) : undefined;
    case 'executions/running-commands': {
      const theirs = main.reply(route, input)?.value?.items ?? [];
      return ready({ items: [...WORLD.running, ...theirs] });
    }
    case 'executions/read': {
      const live = WORLD.running.find((r) => r.run.runRef.runId === input?.runId);
      if (!live && input?.goalId !== GOAL) return undefined;
      return ready({ run: { schemaVersion: 1, ref: { aggregateType: 'Run', projectId: P, goalId: GOAL, runId: input?.runId }, status: live ? 'running' : 'ended' } });
    }
    case 'lines/list': return pageGoal === 's7c-goal' ? undefined : ready(WORLD.linesList);
    case 'lines/archived': return pageGoal === 's7c-goal' ? undefined : ready(WORLD.linesArchived);
    case 'lines/read': { const d = WORLD.lineDetail(input?.key); return d ? ready(d) : undefined; }
    case 'architecture/read': return pageGoal === 'scene-goal-3' ? undefined : CATALOG;
    case 'architecture/observation-state': return observation();
    case 'architecture/query': return observedPage(input);
    case 'architecture/work-scope': return pageGoal === 'scene-goal-3' ? undefined : workScope();
    case 'architecture/change-scope': return isGoal(input) ? changeScope() : undefined;
    case 'architecture/find': return find(input);
    case 'architecture/semantic-links': return semPage(ARCH.semantic.links, input);
    case 'architecture/semantic-flows': return semPage(ARCH.semantic.flows, input);
    case 'architecture/semantic-links/check': return ready({ items: (Array.isArray(input?.items) ? input.items : []).map((item) => ({ noteId: item.noteId, version: item.version,
      verification: ARCH.semantic.links.find((l) => l.noteId === item.noteId)?.verification ?? { status: 'verified' } })) });
    case 'notes/list': return notes(input);
    case 'role-lines/operations': return OPERATIONS;
    case 'knowledge/status': return KNOWLEDGE;
    case 'files/list': return pageGoal === 'scene-goal-3' ? undefined : ready({ paths: ARCH.files, partial: false });
    case 'files/read': return fileRead(input);
    case 'files/uncommitted': return uncommitted(input);
    default: return undefined;
  }
}

const OLD_ADOPTION = '已采用 · 计划 v1 · 改 2 个任务（scene-work-1、scene-work-2）';
const NEW_ADOPTION = '已采用 · 计划 v3 · 改 1 个任务（X04 离线缓存最近读过的目标，延后）';

/** The demo Goal's name on every goal row the fallback scenes answer. */
function renamed(answer) {
  if (answer === undefined || answer === null || typeof answer !== 'object') return answer;
  const copy = structuredClone(answer);
  const walk = (x) => {
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x === null || typeof x !== 'object') return;
    /* the board scene's plan-adoption notice names plan v1; this Goal's adopted plan is v3 (it deferred X04) */
    if (typeof x.summary === 'string' && x.summary.startsWith(OLD_ADOPTION)) x.summary = NEW_ADOPTION + x.summary.slice(OLD_ADOPTION.length);
    if (typeof x.objective === 'string' && (x.ref?.goalId === GOAL || x.goalId === GOAL)) {
      x.objective = OBJECTIVE;
      if (x.activePlanRevision && typeof x.activePlanRevision.revision === 'number') x.activePlanRevision.revision = 3;
    }
    for (const v of Object.values(x)) walk(v);
  };
  walk(copy);
  if (Array.isArray(copy.workspaces)) for (const w of copy.workspaces) if (w.scope?.projectId === P) w.name = 'coding-platform-next';
  return copy;
}

export const scene = {
  get now() { return NOW; },
  get world() { return WORLD; },
  arch: ARCH,
  reply(route, input, body) {
    placeNow();
    if (route !== 'bootstrap' && isWrite(route, body)) return READ_ONLY;
    if (route === 'goals/read') pageGoal = input?.goalId ?? null;
    const answer = route === 'bootstrap' ? undefined : mine(route, input);
    if (answer !== undefined) return answer;
    const fallback = route === 'bootstrap' ? main.reply('bootstrap') : main.reply(route, input, body) ?? tm.reply(route, input, body) ?? ov.reply(route, input, body);
    const out = renamed(fallback);
    if (route === 'goals/delivery' && isGoal(input) && out?.status === 'ready') out.value = WORLD.delivery(out.value);
    return out;
  },
};
