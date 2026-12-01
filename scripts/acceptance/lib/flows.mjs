// The person's public steps every scenario shares: open a project directory, pick the provider once per
// scenario, the cold start (request -> Goal card -> confirm -> adopt), a new Goal in an initialized project
// (card -> confirm -> select an idea -> request candidate -> apply), the explicit Goal/plan path, answering
// cards, starting the driver and waiting. Only CLI + HTTP: no TS fixture, no SQLite, no `runtimeProvider`.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { queryRunKey, scopeKey } from './budget.mjs';
import { committed, newId, ready } from './http.mjs';
import { Abort } from './report.mjs';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const sha256 = text => createHash('sha256').update(text).digest('hex');

/**
 * The platform's canonical JSON (`contracts/canonical-json.ts:23`: keys sorted by UTF-16 order, no spaces), for the
 * plain JSON refs the driver handles. Only used to name a Query whose id the platform derives from a message ref.
 */
export const canonicalJson = value => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
};

/**
 * P6J4 E09: the two Queries the platform opens from one message under a fixed id (`contracts/query-job.ts:174-204`):
 * the line's planning round (`intervention-planning-<sha256(ref)>`, in the workspace of the Goal the message names)
 * and the copy question's round (`consultation-<sha256(ref)>`). A wake that no line has claimed yet is found only so.
 */
export const letterQueryJobRefs = (messageRef, workspaceIds = [messageRef.workspaceId]) => {
  const hash = sha256(canonicalJson(messageRef));
  const job = (workspaceId, queryJobId) => ({ aggregateType: 'QueryJob', projectId: messageRef.projectId, workspaceId, queryJobId });
  return [...new Set(workspaceIds)].map(workspaceId => job(workspaceId, `intervention-planning-${hash}`))
    .concat([job(messageRef.workspaceId, `consultation-${hash}`)]);
};
const same =(left, right) => JSON.stringify(left) === JSON.stringify(right);
export const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED', 'ACCEPTED_PARTIAL'];
const MINUTE = 60_000;
/**
 * The Task stops only a person continues: the UI's 要决定 set (`src/web/view-model/goals.ts:202` TASK_DECIDE_STOPS),
 * copied here because the driver never imports UI code.
 */
const TASK_DECIDE_STOPS = new Set(['gate_needs_fix', 'auto_rework_cap_reached', 'no_new_basis', 'verification_uncovered',
  'unknown_outcome']);
/** G7 W3(b): above the longest wait a scenario sets (`wait.mjs` LONG_DEADLINE_MS, 30 min) plus one Host heartbeat. */
const STALL_MS = 32 * MINUTE;
// lead 11-17（G6 第八次 E09）：任务停在“要决定”时，平台同一刻会给参谋发偏差轮，参谋可能解释、出卡。驱动要等这一步：
// 目标和卡两分钟没变化、项目里也没有在途的查询和 Run，才算停下等人。原先一见就结束，参谋那一轮被暂停打断。
const DECIDE_GRACE_MS = 2 * MINUTE;

/** A wait that ran out or ended early: its check is already judged `fail`; the unit stops unless the caller takes it (`orNull`). */
export class WaitTimeout extends Abort {
  constructor(text) {
    super('not-run', text);
  }
}

/** An optional wait: only its own timeout becomes null; a budget stop, the window or anything else goes on up. */
export const orNull = promise => promise.catch(error => {
  if (error instanceof WaitTimeout) return null;
  throw error;
});

/**
 * P6J intervention: the whole-Goal wait's stop, keeping the real reason (`WaitTimeout.message` names a timeout or the
 * platform's own stall) instead of calling every null a 150-minute timeout.
 */
export const longGoalStop = (value, reason) => value === null
  ? { phase: null, stoppedFor: reason ?? '等待结束，没有返回值' }
  : { phase: value.display.phase, stoppedFor: value.stoppedFor };

/**
 * P6J C-216 / E05 / E09: a module path covers a file when it is the root `"."`, the file itself, or a directory above
 * it (`slice-8-SPEC.md:183`). One rule for every module-path match; never a bare string prefix.
 */
export const coversPath = (modulePath, file) => modulePath === '.'
  || file === modulePath || file.startsWith(`${modulePath.replace(/\/+$/, '')}/`);

/**
 * P6J intervention: the Goal the line's page shows — the line name's own Goal, else the page's selected Goal, exactly
 * as the UI sends it (`member.ts:449-450`, `boot.ts:2040-2052`). Null when neither exists; the send omits `goalRef`.
 */
export const pageGoalRef = (project, row, selected) => {
  const goalId = row?.name?.goalRef?.goalId ?? selected?.goalId ?? null;
  return goalId === null ? null : { aggregateType: 'Goal', projectId: project.scope.projectId, goalId };
};

/**
 * An existing capability that ran and did the wrong thing, or did not happen in time (lead rulings Q1, 11-14 #6/#12):
 * the check it was for (`check`, else the unit's next unjudged one) is `fail` with the platform's own words; the
 * returned stop leaves the checks after it `uncovered (not-run)`. A missing entry or an environment cause with
 * evidence stays an `Abort` with its own code.
 */
export function broken(ctx, text, check) {
  if (check === null) return new Abort('not-run', text); // A prerequisite stopped before any check ran.
  const rec = ctx.report.current;
  const target = check ?? rec?.planned.find(entry => !rec.results.has(entry.id))?.id;
  if (rec !== null && target !== undefined) rec.fail(target, `the platform did not do it: ${text}`);
  return new Abort('not-run', text);
}

export const said = body => `${body?.status ?? 'no answer'} ${body?.code ?? ''} ${body?.reason ?? ''}`.trim();

/** One scenario's (or cell's) record: planned checks, their three-word results, the object chain and notes. */
export class Record {
  constructor({ id, rows, checks, autonomy }) {
    this.id = id;
    this.rows = rows;
    this.autonomy = autonomy ?? null;
    this.planned = checks;
    this.results = new Map();
    this.httpSequence = [];
    this.notes = [];
    this.facts = {};
    this.failure = null;
    this.chain = { goal: [], plan: [], task: [], run: [], attempt: [], session: [], message: [], card: [], evidence: [] };
    /** Every Goal this unit created, with the project it lives in (a unit may have two, B06). */
    this.goals = [];
    /** Every project this unit worked in (their histories feed the wall table). */
    this.projects = [];
  }

  /** A check judged `fail` stays failed; a later judgement only adds to the notes. */
  set(id, status, note, code) {
    if (!this.planned.some(check => check.id === id)) throw new Error(`${this.id}: unplanned check ${id}`);
    if (this.results.get(id)?.status === 'fail') { this.notes.push(`${id}: later read ${status}: ${note}`); return; }
    this.results.set(id, { status, note, ...(code === undefined ? {} : { code }) });
  }

  ownGoal(project, ref, revision = null) {
    this.link('goal', ref, revision);
    if (!this.goals.some(entry => same(entry.ref, ref))) this.goals.push({ project, ref });
  }
  pass(id, note) { this.set(id, 'pass', note); }
  fail(id, note) { this.set(id, 'fail', note); }
  uncover(id, code, note) { this.set(id, 'uncovered', note, code); }
  /** true → pass, false → fail; the note says what was read. */
  check(id, ok, note) { this.set(id, ok ? 'pass' : 'fail', note); }
  note(text) { this.notes.push(text); }

  link(kind, ref, revision = null) {
    if (ref === null || ref === undefined) return;
    if (!this.chain[kind].some(entry => same(entry.ref, ref))) this.chain[kind].push({ ref, revision });
  }

  /** Every planned check not reached gets the stop's reason code (`not-run` when the scenario simply ended). */
  finish(stop) {
    for (const check of this.planned) {
      if (!this.results.has(check.id)) {
        this.results.set(check.id, { status: 'uncovered', code: stop?.code ?? 'not-run',
          note: stop === undefined ? 'not reached: an earlier check of this unit failed or returned first'
            : `stopped before this check: ${stop.message}` });
      }
    }
  }

  checks() {
    return this.planned.map(check => ({ id: check.id, rows: check.rows, text: check.text, ...this.results.get(check.id) }));
  }

  /** required failed → fail; none failed but one not run → uncovered; all ran and passed → pass (spec :727). */
  verdict() {
    const statuses = this.checks().map(check => check.status);
    if (statuses.includes('fail')) return 'fail';
    if (statuses.includes('uncovered')) return 'uncovered';
    return 'pass';
  }

  uncovered() {
    return this.checks().filter(check => check.status === 'uncovered')
      .map(check => ({ item: `${check.id}: ${check.text}`, code: check.code, entry: check.note ?? null }));
  }
}

// ---------------------------------------------------------------------------- projects and the provider

function git(ctx, cwd, args) {
  const out = execFileSync('git', args, { cwd, encoding: 'utf8' });
  ctx.report.command(`git ${args.join(' ')} (in ${cwd}) -> 0`);
  return out.trim();
}

export function writeFiles(root, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

/** The project's initial files version (spec §5.6 "初始文件"): head, dirty and a snapshot hash. */
export function gitFacts(ctx, root) {
  const head = git(ctx, root, ['rev-parse', 'HEAD']);
  const status = git(ctx, root, ['status', '--porcelain']);
  return { gitHead: head, dirty: status.length > 0, snapshotHash: sha256(`${git(ctx, root, ['ls-files', '-s'])}\n${status}`) };
}

/** A new project directory with the scenario's seed files (a Git repository unless `git:false`, for B06-W5),
 *  opened through settings `workspaces/open`. */
export async function openProject(ctx, host, name, files, { git: useGit = true } = {}) {
  const root = join(host.dir, 'projects', name);
  mkdirSync(root, { recursive: true });
  writeFiles(root, files);
  let initial = { gitHead: null, dirty: null, snapshotHash: sha256(JSON.stringify(files)) };
  if (useGit) {
    git(ctx, root, ['init', '-q', '-b', 'main']);
    git(ctx, root, ['config', 'user.email', 'g6@example.invalid']);
    git(ctx, root, ['config', 'user.name', 'g6']);
    git(ctx, root, ['add', '-A']);
    git(ctx, root, ['commit', '-q', '-m', `${name}: initial files`]);
    initial = gitFacts(ctx, root);
  }
  const opened = await host.client.settings('workspaces/open', { path: root, name: `g6-${name}`, writeAllowed: true, commandsAllowed: true });
  if (opened?.status !== 'ready') throw broken(ctx, `settings/workspaces/open: ${said(opened)}`);
  // Everything counted from this project belongs to the unit that opened it (lead ruling 11-14 #2).
  ctx.budget.own(opened.value.scope, ctx.report.current?.id ?? '-');
  const project = { name, root, scope: opened.value.scope, initial, host };
  ctx.report.current?.projects.push(project);
  return project;
}

/**
 * The provider for one scenario, chosen once at its start and never switched (next1113c 14:0x §9.6): a fixed
 * model id (A1/B1) or the existing probe (`impl/smoke/srr/smoke-route.sh`, which reads keys in its own process
 * and prints only the model id). Then the settings pair `models/save` (re-saving the seeded entry with its own
 * fields, so its key variable is kept, `host-settings.ts:1089`) and `models/select`.
 */
export async function chooseModel(ctx, host, project, fixedModelId = null) {
  let modelId = fixedModelId;
  if (modelId === null) {
    const probe = spawnSync('bash', [ctx.cfg.host.providerProbe], { encoding: 'utf8', timeout: 5 * MINUTE });
    modelId = (probe.stdout ?? '').trim().split('\n').pop() ?? '';
    // Only the exit code and the chosen id: the probe's stderr can quote a provider error body (smoke-route.sh:20).
    ctx.report.command(`bash ${ctx.cfg.host.providerProbe} -> ${probe.status} (${modelId || 'no model'})`);
    if (probe.status !== 0 || modelId.length === 0) throw new Abort('env-unavailable', 'the provider probe found no answering model');
  }
  const snapshot = ready(await host.client.settings('snapshot', {}));
  const entry = snapshot?.models.find(model => model.id === modelId);
  if (entry === undefined) throw new Abort('entry-missing', `the Host settings have no model ${modelId}`);
  if (!entry.credentialConfigured) throw new Abort('env-unavailable', `${modelId} has no key in the Host environment`);
  const resave = { id: entry.id, label: entry.label, provider: entry.provider, model: entry.model };
  // The snapshot shows a missing baseUrl as '' (`host-settings.ts:925`), which `models/save` refuses; send only set fields.
  for (const field of ['baseUrl', 'thinking', 'reasoningEffort', 'promptPack', 'reasoningReplay']) {
    if (typeof entry[field] === 'string' && entry[field].length > 0) resave[field] = entry[field];
  }
  const saved = await host.client.settings('models/save', resave);
  if (saved?.status !== 'ready') throw broken(ctx, `settings/models/save: ${said(saved)}`);
  const selected = await host.client.settings('models/select', { scope: project.scope, modelId });
  if (selected?.status !== 'ready') throw broken(ctx, `settings/models/select: ${said(selected)}`);
  const profiles = await profilesOf(host, project.scope);
  const work = profiles.find(profile => profile.sessionRole?.templateId === 'local-workbench') ?? profiles[0];
  return {
    modelId, provider: entry.provider, model: entry.model,
    baseUrlHost: resave.baseUrl === undefined ? null : new URL(resave.baseUrl).host,
    credentialConfigured: entry.credentialConfigured, promptPack: entry.promptPack ?? null,
    contextWindowTokens: work?.runtimeBudget?.contextWindowTokens ?? null,
    perResponseTokens: work?.runtimeBudget?.perResponseTokens ?? null,
    cumulativeTokenBudget: work === undefined ? null : (work.runtimeBudget.outputTokens ?? 'null = 不设上限'),
    settingsHash: sha256(JSON.stringify(selected.value)).slice(0, 16),
  };
}

/**
 * P6K E12 (review row 3): the one full bootstrap read the first-start seed is pinned from. `ok` means the read
 * answered; then `ids` are this workspace's profile ids, and a genuinely empty list stays `[]`. A failed read is
 * `{ok:false, answer, ids:null}`, never folded into an empty list: the caller keeps the original answer and sends
 * no replay. `profilesOf` delegates here so the success/failure rule has one copy.
 */
export async function profilePin(host, scope) {
  const answer = await host.client.get('/api/real/core/bootstrap');
  const profiles = answer?.execution?.queryProfiles;
  if (!Array.isArray(profiles)) return { ok: false, answer, ids: null, profiles: [] };
  const scoped = profiles.filter(profile => same(profile.scope, scope));
  return { ok: true, answer, ids: scoped.map(profile => profile.id), profiles: scoped };
}

export async function profilesOf(host, scope) {
  return (await profilePin(host, scope)).profiles;
}

// ---------------------------------------------------------------------------- waiting, cards and the driver

/**
 * Poll `read` until `done(value)`; every pass ticks the budget, so a crossed cap stops the wait. A wait that runs out
 * was waiting for the platform to do something, so it judges the waited-for check `fail` (lead ruling Q1, 121-111:
 * nothing waits forever): `check` names it, else the unit's next unjudged check in plan order. The note names what
 * was waited for and how long; the unit then stops and the checks after it are `uncovered (not-run)`. Environment
 * causes (provider unreachable or refusing, the window ending) stay `uncovered` through their own `Abort`.
 * `ended(value)` (G7 W3; it may answer a promise) names a reason the platform can no longer finish by itself; the wait
 * then ends at once and is judged the same way, with that reason as the note.
 */
export async function waitFor(ctx, what, read, done, { timeoutMs, everyMs = 10_000, check, ended = () => null }) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    await ctx.budget.tick();
    const value = await read();
    if (done(value)) return value;
    const early = await ended(value);
    if (early !== null || Date.now() > deadline) {
      const text = early ?? `timed out after ${Math.round(timeoutMs / MINUTE)} min waiting for ${what}`;
      broken(ctx, text, check);
      throw new WaitTimeout(text);
    }
    await sleep(everyMs);
  }
}

/**
 * The person approves: the option whose effect is `apply`, else the first option. An `action_release` card (P2: an
 * agent's dispatch or stop request) has both options with effect `apply` (`action-request-card.ts:61-62`), so its
 * approval is named explicitly (`ACTION_RELEASE_OPTIONS.approve`, `goal-decisions.ts:170`), never by option order.
 */
export const approve = card => {
  const option = card.source?.kind === 'action_release' ? card.options.find(entry => entry.id === 'approve')
    : card.options.find(entry => entry.effect === 'apply') ?? card.options[0];
  return option === undefined ? null : { kind: 'option', optionId: option.id };
};

/** The stop code of a Task's `goal_cause` card (one that names its Task and failed Run), else null. */
const taskCauseOf = card => card.source.kind === 'goal_cause' && (card.taskRef ?? null) !== null
  && (card.runRef ?? null) !== null ? JSON.parse(card.source.key).code : null;

/**
 * “每步确认”下自动返工要人确认的卡（`goal_cause`，code `automation_confirmation_required`）没有选项，`approve` 答不了。
 * 界面上它的主按钮是“重新入队”（`src/web/pages/Decide/actions.ts`，旧 `boot.ts` 的 `requeueCard`）。驱动在场景里扮演人，人在界面上能做的它照做
 * （lead 11-17，E08）。同一件事的 `auto_rework_pending` 卡只是告知，不另调。
 */
export const confirmsRework = card => taskCauseOf(card) === 'automation_confirmation_required';

/**
 * 照界面的“重新入队”调一次 `tasks/requeue`：任务和失败的 Run 取自卡，pins 取卡上的 Goal 和 Run。
 * 入队成功返回回执；被拒（拒绝、`refused`、`needs_decision`）记一行 note 并返回 false，不抛错。
 */
export async function requeueCard(project, card, rec = null) {
  const pins = card.source.pins.filter(pin => pin.ref.aggregateType === 'Goal' || pin.ref.aggregateType === 'Run');
  const reply = await project.host.client.write('tasks/requeue', project.scope, { taskRef: card.taskRef,
    afterRunRef: card.runRef, reason: `G6: the person confirms the automatic rework of ${card.taskRef.taskId}` }, pins);
  rec?.link('card', card.source, null);
  const value = committed(reply);
  const refused = value?.kind === 'refused' ? ` refused ${JSON.stringify(value.refusal ?? null)}` : '';
  rec?.note(`requeue card ${card.taskRef.taskId} (after Run ${card.runRef.runId}): ${said(reply)}${refused}`);
  return value?.kind === 'requeued' ? value : false;
}

/**
 * P6L3 D: the Workflow beat before adoption, from `workflow/driver-read`'s public `last`. `reverifyCard` compares the
 * later `last` against this, so a beat that already happened between adoption and the stop card is not invisible.
 */
export async function workflowBeat(project, goalRef) {
  const body = await project.host.client.read('workflow/driver-read', project.scope, { goalRef }, { expect: ['not_found'] });
  const value = ready(body);
  return value === null ? { readable: false, why: `workflow/driver-read ${said(body)}`.trim() }
    : { readable: true, beat: JSON.stringify(value.last ?? null) };
}

/** P6LO D: how long one stop card is watched after the adoption; one deadline per card, set by `waitGoal`. */
const REVERIFY_WATCH_MS = 2 * MINUTE;

/**
 * P6LO D (RC R-5): the public proof that the Goal's automatic selection after the adoption ran to its end with no
 * reverify left to do. `last` moved off the pre-adoption beat, it is a finished `waiting` selection (a `waiting` result
 * always has `next: null`, so no `reverify_round` is queued behind it), and the Goal driver no longer publishes
 * `running` (a step or a lane in flight does). An `advance` that queued the reverify, a rejected `last` or an unchanged
 * one is no proof.
 */
const selectionSettled = (driver, baseline) => driver.state !== 'running' && driver.last?.status === 'ready'
  && driver.last.value?.state === 'waiting' && JSON.stringify(driver.last) !== baseline;

/**
 * E05-D2（lead 11-26）：这次等待里人采用过候选（`adopted`：候选 id）以后，在 `no_new_basis` 停止卡上点“附上说明作为
 * 新依据”：界面的 `verification/reverify` 带 note（`src/web/pages/Decide/actions.ts`，旧 `boot.ts` 的 `reverifyWrite`），前一轮是这个 Run 的链头轮，pin
 * 是读到的版本，note 只写采用了的候选 id 和链头轮里实际失败的检查 id。
 * 只发一次（`repin: false`：版本动了就记那次拒绝，不换 pin 按旧的失败清单再发）。不点“重新入队”：候选只改了检查、任务定义
 * 没变，返工的键没变，会再被 no_new_basis 拒（E05 诊断证据 5）。按这一次的真实回执记成功或被拒，被拒答 false，不抛错。
 * P6LO D（RC R-5）：RC 落地后，采用改了失败检查的候选就算人的确认，平台下一次选择自己重检；这里只是后备，绝不抢在它前面。
 * 每拍（`waitGoal` 的一次轮询）读一次 Workflow 和链头：链头变了留证不点（false）；`selectionSettled` 证明采用后的自动选择
 * 已结束、没有重检待执行，才核对旧链头；其余答 'watching'。`deadline` 是这张卡唯一的期限：读回时已到期，记未覆盖、不点，
 * 答 null，观察结束。
 */
export async function reverifyCard(project, card, adopted, rec, before, deadline) {
  // P6L3 D: the stop card's own Run picks its chain head from the map recorded before adoption. A candidate that lists
  // several affected Tasks cannot lend another Task's head to this card.
  const runId = card.runRef?.runId ?? null;
  const headBefore = before?.readable === true && runId !== null
    ? (before.heads ?? []).find(entry => entry.runId === runId) ?? null : null;
  if (headBefore === null) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：采用前读不到这张停止卡 Run ${runId ?? '无'} 的失败链头（${before?.why ?? '没有采用前读数'}），不点`);
    return null;
  }
  // R1: the head belongs to one Goal; a card that pins another Goal is never judged by it.
  const cardGoalId = (card.source?.pins ?? []).find(pin => pin.ref?.aggregateType === 'Goal')?.ref?.goalId ?? null;
  if (before.goalId !== null && before.goalId !== undefined && cardGoalId !== null && before.goalId !== cardGoalId) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：采用前链头属于目标 ${before.goalId}，卡在 ${cardGoalId}，不点`);
    return null;
  }
  // P6L3 D: the fixed sleep is gone. `workflow/driver-read` is the public read that shows this beat was walked; its
  // pre-adoption baseline was recorded with the chain-head map, so a beat between adoption and this card is not lost.
  const goalPin = (card.source?.pins ?? []).find(pin => pin.ref?.aggregateType === 'Goal') ?? null;
  if (goalPin === null) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：卡上没有 Goal pin，读不到 Workflow 这一拍，不点`);
    return null;
  }
  const baseline = before.beat?.readable === true ? before.beat.beat : null;
  if (baseline === null) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：采用前读不到 Workflow 这一拍（${before.beat?.why ?? '没有采用前读数'}），不点`);
    return null;
  }
  const driverBody = await project.host.client.read('workflow/driver-read', project.scope, { goalRef: goalPin.ref },
    { expect: ['not_found'] });
  const driver = ready(driverBody);
  const body = await project.host.client.read('verification/round', project.scope, { subjectRunRef: card.runRef },
    { expect: ['not_found'] });
  const head = ready(body);
  // P6LO D: the card's one deadline is checked after the reads, so a read that comes back late never counts as proof.
  if (Date.now() >= deadline) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：采用后 ${REVERIFY_WATCH_MS / MINUTE} 分钟的观察到期，没有证明平台的自动选择已结束、没有重检待执行（Workflow ${
      driver === null ? said(driverBody) : `${driver.state}/${driver.last?.value?.state ?? driver.last?.status ?? '-'}`}，链头 ${head?.roundRef?.roundId ?? said(body)}），记未覆盖，不点`);
    return null;
  }
  // A different round is a successor, even when it has already finalized: the platform opened it, so nothing to click.
  if (head !== null && head.roundRef?.roundId !== headBefore.roundId) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：链头 ${headBefore.roundId} → ${head.roundRef?.roundId ?? '-'}（${head.status ?? '-'}），平台已开后继，不点`);
    return false;
  }
  if (driver === null || head === null || !selectionSettled(driver, baseline)) return 'watching';
  if (head.status === 'open') {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：链头 ${head.roundRef.roundId} 仍开着，不点`);
    return false;
  }
  if (head.status !== 'finalized' || head.failingCheckIds.length === 0) {
    rec?.note(`reverify card ${card.taskRef?.taskId ?? '-'}：链头 ${head.roundRef.roundId} 是 ${head.status}，失败检查 ${head.failingCheckIds.length} 个，不点`);
    return false;
  }
  const reply = await project.host.client.write('verification/reverify', project.scope, { predecessorRoundRef: head.roundRef,
    note: `G6：人采用了候选 ${adopted.join('、')}；重新检查链头轮里失败的检查 ${head.failingCheckIds.join('、')}` },
  [{ ref: head.roundRef, revision: head.revision }], { repin: false });
  rec?.link('card', card.source, null);
  const value = committed(reply);
  const refused = value?.kind === 'refused' ? ` refused ${JSON.stringify(value.refusal ?? null)}` : '';
  rec?.note(`reverify card ${card.taskRef.taskId} (head round ${head.roundRef.roundId}, candidates ${adopted.join(', ')}): ${said(reply)}${refused}`);
  // A revision conflict is never a blind re-send: re-read the round, and a moved head means the platform already opened
  // the successor. The receipt is kept either way, with no pin change.
  if (reply?.code === 'revision_conflict') {
    const again = ready(await project.host.client.read('verification/round', project.scope, { subjectRunRef: card.runRef },
      { expect: ['not_found'] }));
    if (again !== null && again.roundRef?.roundId !== head.roundRef.roundId) {
      rec?.note(`reverify card ${card.taskRef.taskId}：revision_conflict 后复读，链头 ${head.roundRef.roundId} → ${again.roundRef.roundId}，平台已开新一轮，不点`);
    } else {
      rec?.note(`reverify card ${card.taskRef.taskId}：revision_conflict 后复读链头没变（${again?.roundRef?.roundId ?? '读不到'}），回执照记，不换 pin 重发`);
    }
    return false;
  }
  return value !== null && value.kind !== 'refused';
}

/**
 * P6L2 D (RC R-5): the failed Task's chain head before adoption, read from the same Goal's task rows. The Task is the
 * candidate's `reason.affectedTaskIds` when present, else the only failed work Task; a missing or ambiguous target is
 * a named gap, never a guess. Only the round id and revision are kept.
 */
export async function failureHeadBeforeAdoption(project, goalRef, proposalRef) {
  const graphBody = await project.host.client.read('tasks/query', project.scope, { goalRef });
  const graph = ready(graphBody);
  if (graph === null) return { readable: false, why: `tasks/query ${said(graphBody)}`.trim() };
  const proposalBody = await project.host.client.read('plans/proposal', project.scope, proposalRef);
  const affected = ready(proposalBody)?.reason?.affectedTaskIds ?? null;
  // P6LO D: every failed work Task is counted first (an execution failure has no chain head), then the heads are taken.
  const failed = (graph.tasks ?? []).filter(task => task.definition?.taskKind === 'work' && task.failure != null);
  // P6L3 D: the failed work Tasks' chain heads are recorded by Run at adoption; the stop card's own `runRef` picks its
  // own row later. An empty `affectedTaskIds` (the Host's value when the model names none) takes the only failed Task.
  const empty = affected === null || affected === undefined || (Array.isArray(affected) && affected.length === 0);
  const targets = empty ? (failed.length === 1 ? failed : [])
    : failed.filter(task => Array.isArray(affected) && affected.includes(task.ref.taskId));
  const heads = targets.filter(task => task.failure.round != null).map(task => ({ taskId: task.ref.taskId,
    runId: task.failure.runRef?.runId ?? null,
    roundId: task.failure.round.roundRef?.roundId ?? null, revision: task.failure.round.revision ?? null,
    status: task.failure.round.status ?? null })).filter(head => head.runId !== null);
  if (heads.length === 0) {
    return { readable: false, affected, failed: failed.map(task => task.ref.taskId),
      why: `采用前失败链头无法定位（affectedTaskIds ${JSON.stringify(affected)}，失败 work Task ${failed.map(task => task.ref.taskId).join(', ') || '无'}）` };
  }
  return { readable: true, goalId: goalRef.goalId, heads };
}

/**
 * `decisions/answer` with exactly the card's pins (plus the message pin for a message card). P6LO B4: a caller's
 * absolute `deadline` is checked right before the write, after the letter read a message card needs.
 */
export async function answerCard(ctx, project, card, selection, text = '', rec = null, deadline = Infinity) {
  let pins = card.source.pins;
  if (card.source.kind === 'message') {
    // A message card names its message in `source.key` (`goal-decisions.ts:106-112`); its pin is read, not guessed.
    const messageRef = JSON.parse(card.source.key).messageRef;
    const message = ready(await project.host.client.read('messages/read', project.scope, messageRef));
    if (message === null) return false;
    pins = [{ ref: messageRef, revision: message.revision }, ...pins];
  }
  if (Date.now() >= deadline) return false;
  const answer = await project.host.client.write('decisions/answer', project.scope,
    { source: card.source, selection, text, annotations: [] }, pins);
  rec?.link('card', card.source, null);
  // The committed receipt itself (truthy), so a caller can follow what the decision adopted; false otherwise.
  return answer?.status === 'ready' && answer.value?.answer?.status === 'committed' ? answer.value : false;
}

/** 待答的卡；给了 `rec` 就把这次暂时读不到的卡来源记进场景记录（`noteUnreadable`）。 */
export async function waitingCards(project, goalRef = null, rec = null) {
  return (await readWaiting(project, goalRef, rec)).cards;
}

/** 121-146：读一次待答的卡，带上这次暂时读不到的卡来源；整张没读到时 `unreadable` 是 null。 */
async function readWaiting(project, goalRef, rec) {
  const queue = ready(await project.host.client.read('decisions/queue', project.scope, {
    workspace: project.scope, ...(goalRef === null ? {} : { goalRef }), sections: ['waiting_answer'], page: { limit: 50 } }));
  noteUnreadable(rec, queue);
  return { cards: queue?.waitingAnswer ?? [], unreadable: queue === null ? null : unreadableSources(queue) };
}

/** 121-146：队列里暂时读不到的卡来源；驱动据此不把“这一种读不到”当成全貌。 */
export function unreadableSources(queue) {
  return (Array.isArray(queue?.capabilities) ? queue.capabilities : [])
    .filter(entry => entry?.availability === 'read_failed');
}

/** 每份场景记录已记过的“暂时读不到”来源组合，同一组只记一次，免得每轮都刷同一条。 */
const unreadableNoted = new WeakMap();

/** 121-146：把队列里暂时读不到的卡来源和原因记进场景记录（报告的 notes）。 */
function noteUnreadable(rec, queue) {
  const unreadable = unreadableSources(queue);
  const group = unreadable.map(entry => entry.source).join('、');
  if (rec === null || group === '') return;
  const seen = unreadableNoted.get(rec) ?? new Set();
  unreadableNoted.set(rec, seen);
  if (seen.has(group)) return;
  seen.add(group);
  rec.note(`决定队列暂时读不到：${group}（${unreadable.map(entry => entry.reason ?? '').join('、')}）`);
}

function applyCandidate(project, goalPin, proposalPin) {
  return project.host.client.write('plans/apply', project.scope, {
    proposalRef: proposalPin.ref, expectedProposalRevision: proposalPin.revision, decisionRefs: [],
  }, [goalPin]);
}

/**
 * P6L E05 (diagnosis E05, next-run item 1): an adoption the platform refuses stops the preparation as before, but the
 * facts first keep who wrote the candidate, the entry it was submitted through, its own check definitions and the raw
 * receipt. The candidate is model-written (the driver has no candidate-writing entry), so the driver never rewrites it
 * or gives a differing definition a new check id; the facts answer "which candidate rewrote the same check".
 */
async function refusedAdoptionOf(project, card, proposal, reply) {
  const body = await project.host.client.read('plans/proposal', project.scope, proposal.ref);
  const read = ready(body);
  return { cardKey: card.cardKey, proposalRef: proposal.ref,
    author: read?.submittedBy ?? null,
    entry: { requestRef: read?.requestRef ?? null, sourceMessageRef: read?.sourceMessageRef ?? null,
      sourcePart: read?.sourcePart ?? null },
    checks: read?.checks ?? [],
    candidate: read === null ? null : { basedOn: read.basedOn, draft: read.draft, reason: read.reason },
    proposalRead: { status: body?.status ?? 'no answer', code: body?.code ?? null, reason: body?.reason ?? null },
    receipt: { status: reply?.status ?? 'no answer', code: reply?.code ?? null, reason: reply?.reason ?? null,
      text: JSON.stringify(reply ?? null) } };
}

/** The candidate the person adopts: its proposal id (E05-D2 names it), else false. */
async function adoptCandidateCard(ctx, project, card, rec, check) {
  const goal = card.source.pins.find(pin => pin.ref.aggregateType === 'Goal');
  const proposal = card.source.pins.find(pin => pin.ref.aggregateType === 'PlanProposal');
  // P6L2 D: the failed chain head is read before the adoption moves the plan pointer.
  if (rec !== null && rec !== undefined) {
    rec.facts.reverifyHead = { ...await failureHeadBeforeAdoption(project, goal.ref, proposal.ref),
      beat: await workflowBeat(project, goal.ref) };
  }
  const reply = await applyCandidate(project, goal, proposal);
  if (reply.code === 'revision_conflict' || reply.code === 'busy') return false;
  if (committed(reply) === null) {
    if (rec !== null && rec !== undefined) {
      const refused = await refusedAdoptionOf(project, card, proposal, reply);
      rec.facts.refusedAdoptions = [...(rec.facts.refusedAdoptions ?? []), refused];
      rec.note(`人采用候选 ${proposal.ref.proposalId}（版本 ${proposal.revision}）被拒：${refused.receipt.status} ${
        refused.receipt.code ?? ''} ${refused.receipt.reason ?? ''}；候选由模型写，驱动不改候选、不自造检查 ID（驱动自写分支不适用）；候选检查 ${
        refused.checks.map(entry => entry.checkId).join(', ') || '读不到'}；回执原文 ${refused.receipt.text}`);
    }
    throw broken(ctx, `plans/apply ${proposal.ref.proposalId}: ${said(reply)}`, check);
  }
  rec?.note(`人采用了候选 ${proposal.ref.proposalId}（版本 ${proposal.revision}）。`);
  return proposal.ref.proposalId;
}

/**
 * Wait for the Goal to reach one of `until` (default: the terminal phases), answering waiting cards the way
 * `answer(card)` says (default: approve). `onPoll(display)` lets a scenario read what it watches meanwhile. The wait
 * ends early (G7 W3, `endedEarly`) when the platform shows it cannot go on by itself.
 * `answer` 答不了的返工确认卡（`confirmsRework`），照界面点一次“重新入队”（`requeueCard`）。
 * `returnOnDecide`（lead 11-18，G6 第十一次）：平台停下等人是事实，不是“下一条判据没做到”。为 true 时 (a) 支
 * 正常返回，display 多一个 `stoppedFor`；不传的调用方行为不变。
 */
export async function waitGoal(ctx, project, goalRef, { until = TERMINAL, timeoutMs, answer = approve, onPoll, rec = null, check,
  committedAnswers = [], returnOnDecide = false, adoptCandidates = false }) {
  const answered = new Set();
  // 已调过“重新入队”的返工确认卡：每张只调一次，被拒也不再调。
  const requeued = new Set();
  // E05-D2：这次等待里人采用过的候选 id，和已经点过“附上说明并重新检查”的停止卡，每张只点一次。
  const adopted = [];
  const reverified = new Set();
  // P6LO D: each stop card's one deadline, set the first time it is seen after an adoption.
  const reverifyEnds = new Map();
  const quiet = { seen: null, since: Date.now() };
  let ended = null;
  let stoppedFor = null;
  // P6 裁定 Q2：人已答、等提问的 agent 调 record_decision_application 的 message 卡（角色 skill 没教这个工具），
  // 记下见过的最多张数，作为 skill 缺口的证据。
  const awaitingAgent = new Set();
  const display = await waitFor(ctx, `${goalRef.goalId} to reach ${until.join('/')}`, async () => {
    const display = ready(await project.host.client.read('goals/display', project.scope, { goalRef }));
    const queue = ready(await project.host.client.read('decisions/queue', project.scope, { workspace: project.scope, goalRef,
      sections: ['waiting_answer', 'answered_pending_application'], page: { limit: 50 } }));
    noteUnreadable(rec, queue);
    // The cards the person still has in hand: answered and not yet applied, or waiting and taken by `answer`.
    // P6 #9 / 裁定 Q2: a `message` card the person answered stays `answered_pending_application` until the asking agent
    // records its application (`decision-read-model.ts:2649-2656`, `decision-service.ts:645-651`); the person's part is
    // done, so it is not in hand.
    const pending = queue?.answeredPendingApplication ?? [];
    for (const card of pending.filter(entry => entry.source.kind === 'message')) awaitingAgent.add(card.cardKey);
    let open = pending.filter(card => card.source.kind !== 'message').length;
    for (const card of queue?.waitingAnswer ?? []) {
      if (adoptCandidates && card.source.kind === 'candidate' && card.actions.includes('adopt')) {
        open += 1;
        // Adoption moves the Goal's plan pointer. Read the queue again before acting on another candidate.
        const candidate = await adoptCandidateCard(ctx, project, card, rec, check);
        if (candidate) { adopted.push(candidate); break; }
        continue;
      }
      if (answered.has(card.cardKey)) { open += 1; continue; }
      const selection = answer(card);
      if (selection === null) {
        if (taskCauseOf(card) === 'no_new_basis' && adopted.length > 0 && !reverified.has(card.cardKey)) {
          // P6LO D: one read per beat until the card's one deadline; while watched the card is still in hand.
          if (!reverifyEnds.has(card.cardKey)) reverifyEnds.set(card.cardKey, Date.now() + REVERIFY_WATCH_MS);
          const reverify = await reverifyCard(project, card, adopted, rec, rec?.facts.reverifyHead ?? null,
            reverifyEnds.get(card.cardKey));
          if (reverify === 'watching' || reverify === true) open += 1;
          if (reverify !== 'watching') reverified.add(card.cardKey);
          if (reverify === true) answered.add(card.cardKey);
          continue;
        }
        // 没有选项的返工确认卡：人点“重新入队”；入队成功才算人已处理这张卡。
        if (!confirmsRework(card) || requeued.has(card.cardKey)) continue;
        requeued.add(card.cardKey);
        if (await requeueCard(project, card, rec)) {
          open += 1;
          answered.add(card.cardKey);
        }
        continue;
      }
      open += 1;
      // Only a committed answer counts as the person's decision (`committedAnswers` collects them with the time).
      const receipt = await answerCard(ctx, project, card, selection, '', rec);
      if (receipt) {
        answered.add(card.cardKey);
        committedAnswers.push({ card, at: new Date().toISOString(), answer: receipt });
      }
    }
    if (rec?.autonomy === 'every_step') await reviewNodes(project, goalRef, rec);
    if (onPoll !== undefined) await onPoll(display);
    const early = await endedEarly(ctx, project, goalRef, { display, queue, open, quiet, rec });
    // lead 11-18（G6 第十一次）：停因跟着返回值走，场景不用再读一次。
    if (early?.decide && returnOnDecide) stoppedFor = early.text;
    ended = early !== null && stoppedFor === null ? early.text : null;
    return display;
  }, display => stoppedFor !== null || (display !== null && until.includes(display.display.phase)),
  { timeoutMs, check, ended: () => ended }).finally(() => {
    if (awaitingAgent.size > 0) {
      rec?.note(`${goalRef.goalId}: 人已答、等 agent 记落实（record_decision_application）的 message 卡 ${awaitingAgent.size} 张（不算人手上的卡，P6 Q2；skill 缺口的证据）`);
    }
  });
  return returnOnDecide ? { ...display, stoppedFor } : display;
}

/**
 * The Workflow's two "a check is still executing" reasons: the Goal selection keeps the chain head (`workflow.ts:1687`),
 * and the Task lane that just ran the check stops with the short form (`workflow.ts:4499`).
 */
const EXECUTING_CHECK_REASONS = new Set([
  'the verification round chain head has an executing check; not advancing',
  'the round has an executing check; not advancing',
]);

/**
 * The Task whose check is executing. The snapshot names its own Task when it is a Task lane; the Goal snapshot's
 * `siblings` name every Task lane and its own reason (`collaboration-driver.ts:453-460`), and the last step receipt
 * is the round the lane just ran. The Goal's selection result may have no receipt, so fall back to the public round
 * read and an executing check; a read failure leaves the Task unlocated rather than picking another lane.
 */
async function executingCheckTaskId(project, goalRef, snapshot) {
  if (snapshot.taskId !== null) return snapshot.taskId;
  const roundRef = snapshot.last?.value?.receipt?.result?.value?.ref;
  if (roundRef?.aggregateType === 'VerificationRound') return roundRef.taskId;
  const lanes = snapshot.siblings.filter(lane => EXECUTING_CHECK_REASONS.has(lane.reason));
  if (lanes.length === 1) return lanes[0].taskId;

  const graph = ready(await project.host.client.read('tasks/query', project.scope, { goalRef }));
  const taskIds = [];
  for (const task of graph?.tasks ?? []) {
    const input = task.definition.taskKind === 'gate' ? { taskRef: task.ref }
      : task.execution === null ? null : { subjectRunRef: task.execution };
    if (input === null) continue;
    const body = await project.host.client.read('verification/round', project.scope, input, { expect: ['not_found'] });
    if (body?.status === 'not_found') continue;
    const head = ready(body);
    if (head === null) return null;
    if (head.checks.some(check => check.phase === 'executing')) taskIds.push(task.ref.taskId);
  }
  return taskIds.length === 1 ? taskIds[0] : null;
}

/**
 * When a stall is the executing-check window, keep the task lane's `current`, `last.value.receipt` and `reason` in the
 * notes. Evidence only, and only for E05: the stall still fails the wait's check.
 */
async function noteExecutingCheck(project, goalRef, snapshot, rec) {
  if (rec?.id !== 'E05' || !EXECUTING_CHECK_REASONS.has(snapshot?.reason)) return;
  const taskId = await executingCheckTaskId(project, goalRef, snapshot);
  if (taskId === null) {
    rec.note(`E05 检查停窗：未定位到唯一的任务（${snapshot.reason}）`);
    return;
  }
  const body = await project.host.client.read('workflow/driver-read', project.scope, { goalRef, taskId });
  const lane = ready(body);
  if (lane === null) {
    rec.note(`E05 检查停窗（taskId ${taskId}）：workflow/driver-read ${said(body)}`);
    return;
  }
  rec.note(`E05 检查停窗（taskId ${taskId}）：current=${textOf(lane.current)}；last.value.receipt=${
    textOf(lane.last?.value?.receipt)}；reason=${lane.reason}`);
}

/**
 * G7 W3: the reason a Goal wait ends before its deadline, or null. Judged like a wait that ran out (G6F R1: the
 * complete record proves the step was not reached; the checks after it are `uncovered (not-run)`). A poll whose
 * display or queue did not answer is no evidence either way.
 * (a) The Goal's own headline says a person decides on a Task stop of the UI's 要决定 set (the GOAL-23/GOAL-30 row:
 *     phase NEEDS_DECISION, a required Task, no live Run, no automatic rework pending, `goal-machine.ts:1176-1194`),
 *     and the queue holds no card the person still has in hand. For a `returnOnDecide` caller this is a normal return
 *     (the platform stopping for a person is a fact, not the next check's failure); the caller records the reason.
 * (b) Nothing public changed (display, cards) for STALL_MS and the meter's last complete reading has no Query and no
 *     Work Run in flight in the project. The display's `sourceCursor` is the ledger-wide watermark (any commit in the
 *     project moves it), so it is not compared. The reason names the last phase, cause and driver wait reason seen.
 * (c) P6I D1: a Query of the project the platform did not run (`stalledEntry`), whatever the display says.
 */
async function endedEarly(ctx, project, goalRef, { display, queue, open, quiet, rec }) {
  const stalled = await stalledEntry(ctx, project);
  if (stalled !== null) return { decide: false, text: stalled };
  // 121-146：有卡的来源暂时读不到时，队列不是全貌，和“队列没答”一样不算证据。
  if (display === null || queue === null || unreadableSources(queue).length > 0) return null;
  const { phase, cause } = display.display;
  const { sourceCursor: _watermark, ...goalFacts } = display;
  const seen = JSON.stringify({ display: goalFacts, cards: [...queue.waitingAnswer, ...queue.answeredPendingApplication]
    .map(card => [card.cardKey, card.state]) });
  if (seen !== quiet.seen) {
    quiet.seen = seen;
    quiet.since = Date.now();
    return null;
  }
  const quietFor = Date.now() - quiet.since;
  const busy = ctx.budget.inFlight({ scopes: [scopeKey(project.scope)] });
  const idle = busy.queries === 0 && busy.runs === 0;
  if (phase === 'NEEDS_DECISION' && TASK_DECIDE_STOPS.has(cause?.code) && open === 0) {
    if (quietFor < DECIDE_GRACE_MS || !idle) return null;
    // E05-D3（lead 11-26）：候选卡在人手上、驱动没采用时，停下是在等人采用，不是平台停住了。数的是整个待答队列，不只这一页；
    // 有一页没读到或卡来源没读全，这一次不判，下一次重数。
    const candidates = await adoptableCandidates(project, goalRef);
    if (candidates === null) return null;
    return { decide: true, text: candidates === 0 ? `the platform stopped: ${cause.code} on ${cause.taskId}`
      : `平台停下等人：${cause.code} on ${cause.taskId}；人手上还有 ${candidates} 张可采用的候选卡（驱动没采用）` };
  }
  // P6 #8 / 裁定 Q1: a Task whose claim is held (an agent's `hold_claim`, or the scribe's stop) leaves the Goal waiting
  // without the NEEDS_DECISION headline (`workflow.ts:2457-2461`, `task-gate.ts:735-737`); `scribe_stop` never expires
  // by itself. Two quiet minutes with nothing in flight and no card in hand: the platform stopped, with its own reason.
  // The driver never releases the hold for the person. `claim_hold_stop_pending` is left out: its `action_release`
  // card is in the queue and `approve` answers it.
  if (quietFor >= DECIDE_GRACE_MS && idle && open === 0) {
    const waiting = ready(await project.host.client.read('workflow/driver-read', project.scope, { goalRef }));
    if (/^(claim_hold_held|scribe_stop_held)/.test(waiting?.reason ?? '')) return { decide: true, text: `the platform stopped: ${waiting.reason}` };
  }
  if (quietFor < STALL_MS) return null;
  if (!idle) return null;
  const driver = ready(await project.host.client.read('workflow/driver-read', project.scope, { goalRef }));
  await noteExecutingCheck(project, goalRef, driver, rec);
  return { decide: false, text: `stalled: no change for ${Math.floor((Date.now() - quiet.since) / MINUTE)} min, nothing in flight (last seen: goal phase ${
    phase}, cause ${cause?.code ?? 'none'}; driver ${driver?.state ?? 'unread'}, wait reason ${driver?.reason ?? 'none'})` };
}

/**
 * E05-D3: the candidate cards waiting in the person's hand that offer `adopt`, over every page; null when a page fails
 * or names a card source it could not read (121-146), so the count is only ever the whole queue's.
 */
async function adoptableCandidates(project, goalRef) {
  let count = 0;
  let cursor = null;
  do {
    const page = ready(await project.host.client.read('decisions/queue', project.scope, { workspace: project.scope, goalRef,
      sections: ['waiting_answer'], page: { limit: 50, ...(cursor === null ? {} : { cursor }) } }));
    if (page === null || unreadableSources(page).length > 0) return null;
    count += page.waitingAnswer.filter(card => card.source.kind === 'candidate' && card.actions.includes('adopt')).length;
    cursor = page.nextCursor ?? null;
  } while (cursor !== null);
  return count;
}

/**
 * Node-level review under `every_step` (decision 121-45; `workflow.ts:2733-2741`): a completed node waits for the
 * person's `nodes/commit` before the Goal takes the next one. The person reviews what `goals/delivery` shows
 * (`delivery-read.ts:72-85`: the node's files and blobs) and commits them, or acknowledges a node without files.
 */
export async function reviewNodes(project, goalRef, rec = null) {
  const delivery = ready(await project.host.client.read('goals/delivery', project.scope, { goalRef }));
  for (const row of (delivery?.nodes ?? []).filter(entry => entry.pending)) {
    const goal = ready(await project.host.client.read('goals/read', project.scope, goalRef));
    if (goal === null) return;
    const withFiles = row.files.length > 0;
    const committedNode = await project.host.client.write('nodes/commit', project.scope, {
      goalRef, taskRef: { projectId: goalRef.projectId, goalId: goalRef.goalId, taskId: row.task.taskId },
      decision: withFiles ? 'commit' : 'acknowledge', message: withFiles ? `G6: ${row.task.title}` : null,
      reviewed: row.files.map(file => ({ path: file.path, blob: file.blob })),
    }, [{ ref: goalRef, revision: goal.goal.revision },
      { ref: { aggregateType: 'TaskReduction', projectId: goalRef.projectId, goalId: goalRef.goalId, taskId: row.task.taskId },
        revision: row.reduction?.revision ?? 0 }]);
    rec?.note(`node review ${row.task.taskId} (${row.files.map(file => file.path).join(', ') || 'no files'}): ${said(committedNode)}`);
  }
}

/**
 * `workflow/driver-start` with this workspace's Query profiles (`collaboration-driver.ts:100-103`). `advance` replays a
 * start the platform already made (E12): the seed is the canonical `{advance, queryProfileIds}`, so the original
 * `WorkflowAdvanceInput` plus the same profiles is the same seed, and the platform answers the original snapshot.
 * `profileIds` are the ids pinned before the plan was adopted (E12): a replay must not read them again at send time,
 * because a profile added in between would change the seed. Without it the read stays as before.
 */
export async function driverStart(ctx, project, goalRef, { flowId, taskId, sessionHint = null, advance = null, profileIds = null }) {
  const ids = profileIds ?? (await profilesOf(project.host, project.scope)).map(profile => profile.id);
  return project.host.client.read('workflow/driver-start', project.scope, {
    advance: advance ?? { schemaVersion: 1, goalRef, flowId, sessionHint, kind: 'select_work', ...(taskId === undefined ? {} : { taskId }) },
    queryProfileIds: ids,
  });
}

// ---------------------------------------------------------------------------- the cold start

export async function submitRequest(project, text, extra = {}) {
  return project.host.client.command('requests/submit', project.scope,
    { commandId: newId('submit'), goalId: null, text, continues: null, recipient: null, ...extra });
}

export async function readRequest(project, requestRoot) {
  return ready(await project.host.client.read('requests/read', project.scope, { requestRoot }));
}

const settled = round => round.status === 'ended' || round.status === 'unknown';

/**
 * G8A A7a: wait for a request's plan candidate (`plans/request-candidate`); E08, iteration and every new Goal in an
 * initialized project (E12, intervention) share it. A request whose last round settled with a close code (closed
 * without an answer) cannot give a candidate any more, so the wait ends at once and judges `check` failed with that
 * round's close reason, instead of running out its time.
 */
export async function waitCandidate(ctx, project, goalRef, requestRoot, what, { timeoutMs = 30 * MINUTE, check,
  done = value => value?.head !== null && value?.head !== undefined && value.status === 'candidate', questionsRec = null } = {}) {
  let closed = null;
  let asks = 0;
  const deadline = Date.now() + timeoutMs;
  return waitFor(ctx, what, async () => {
    let view = await readRequest(project, requestRoot);
    // INT2 C4 (lead 11-28): given `questionsRec`, a plan round that asked the person first is answered inside this same
    // wait, the way every plan round's questions are (`answerPlanQuestions`, the same cap, only the time left), and the
    // wait for the candidate goes on.
    if (questionsRec !== null && asks < PLAN_QUESTION_MAX && askedQuestions(view?.rounds.at(-1))) {
      const answered = await answerPlanQuestions(ctx, project, requestRoot, view, questionsRec,
        { max: PLAN_QUESTION_MAX - asks, check, waitCheck: check, timeoutMs: Math.max(0, deadline - Date.now()) });
      asks += answered.asks;
      view = answered.view;
    }
    const last = view?.rounds.at(-1);
    closed = last !== undefined && settled(last) && last.closeCode !== null && last.closeCode !== undefined
      ? `the request's last round ${last.ref.queryJobId} closed without a candidate: ${last.closeCode}`
        + `${last.closeMessage ? ` (${last.closeMessage})` : ''}`
      : null;
    return ready(await project.host.client.read('plans/request-candidate', project.scope, { goalRef, requestRef: requestRoot }));
  }, done, { timeoutMs, check, ended: async () => closed ?? await stalledEntry(ctx, project) });
}

/** Wait until every round of the request has settled; returns the request view. `check` names the cell a timeout
 * judges (omitted: the unit's next unjudged check; null: none). */
export async function waitRequest(ctx, project, requestRoot, timeoutMs = 30 * MINUTE, check) {
  return waitFor(ctx, 'the request rounds to settle', () => readRequest(project, requestRoot),
    view => view !== null && view.rounds.length > 0 && view.rounds.every(settled),
    { timeoutMs, check, ended: () => stalledEntry(ctx, project) });
}

/** P6I D1: a Query claimed or prepared this long, by the meter's own readings, was not run by the platform. */
const ENTRY_STALL_MS = 5 * MINUTE;
/** The `admissionWait` notes already written, one per QueryRun and wait (its full ref and `since`). */
const slotWaitsNoted = new Set();

/**
 * P6I D1: the one stall judgement every wait shares (`waitGoal`'s `endedEarly`, the candidate and request waits, E08's
 * change wait). A Query of this project (its Session's workspace or its Run's) whose `(revision, phase)` stayed
 * claimed or prepared for 5 minutes between the meter's first and last actual readings, and that a read of its own
 * QueryRun in the Run's workspace shows still there, was not run by the platform (P6 third run: a reply round whose
 * preparation kept failing held its line through 30 + 40 + 40 minutes). The wait ends at once, naming the QueryRun,
 * its phase and since when. A prepared Query waiting for a running slot (`admissionWait`) is the platform's own wait:
 * past 5 minutes it is noted once, never judged. A Host restart times its Queries afresh (`budget.mjs` `watch`).
 */
export async function stalledEntry(ctx, project) {
  const key = scopeKey(project.scope);
  const held = ctx.budget.inFlight({}).items.filter(item => item.kind === 'query'
    && (scopeKey(item.scope) === key || scopeKey(item.runScope) === key)
    && (item.phase === 'claimed' || item.phase === 'prepared') && item.seenAt - item.since >= ENTRY_STALL_MS);
  for (const item of held) {
    const since = new Date(item.since).toISOString();
    if (item.waitsForSlot) {
      const noted = `${queryRunKey(item.ref)}@${item.since}`;
      if (!slotWaitsNoted.has(noted)) {
        slotWaitsNoted.add(noted);
        ctx.report.current?.note(`QueryRun ${item.ref.queryJobId}/${item.ref.runId} 等运行名额（prepared，自 ${since} 起），不算停滞`);
      }
      continue;
    }
    if (await stillUnchanged(item)) {
      return `the platform did not run QueryRun ${item.ref.queryJobId}/${item.ref.runId}: ${item.phase} and unchanged since ${since}`;
    }
  }
  return null;
}

/** The QueryRun read again by its full ref in the Run's own workspace: still at the revision and phase the meter saw. */
async function stillUnchanged(item) {
  const ref = item.ref;
  const read = ready(await item.host.client.quiet('queries/read', item.runScope,
    { aggregateType: 'QueryJob', projectId: ref.projectId, workspaceId: ref.workspaceId, queryJobId: ref.queryJobId }));
  return read !== null && queryRunKey(read.run?.ref) === queryRunKey(ref) && read.run.revision === item.revision
    && read.run.run?.executionState?.phase === item.phase;
}

/**
 * The cold start (the smoke's proven path, `impl/smoke/srr/r04-r07`): `requests/submit` → the secretary's
 * Goal card draft → `goals/confirm-draft` → `initialization/adopt` (architecture, policy, checks and the first
 * Plan in one adoption; the Host starts the Goal driver itself, `host.ts:4094-4101`). A round that answers with
 * ideas gets `requests/select-idea` of the first idea; a round without a draft gets one plain follow-up.
 */
export async function coldStart(ctx, project, text, rec, { beforeAdopt } = {}) {
  const submitted = await submitRequest(project, text);
  if (submitted?.status !== 'queued') throw broken(ctx, `requests/submit: ${said(submitted)}`);
  const requestRoot = submitted.requestRoot;
  rec.link('session', submitted.secretary);
  let view = await waitRequest(ctx, project, requestRoot);
  // C-216（P6 单跑 11-25）：初始协调轮可以先交问题（`submit_initial_questions`，回答 kind 为 needs_decision，
  // 同时带目标卡草稿，`answer-tools.ts:119`、`:382-388`）；adopt 拒收这种回答（`initialization-adoption-service.ts:285-289`）。
  // 人的入口是在同一请求上续问作答（`answerPlanQuestions` 的固定答复），不是确认这一轮的草稿。
  const planReady = entry => entry !== undefined && entry.goalCardDrafts.length > 0 && !askedQuestions(entry);
  for (let turn = 0; turn < 3; turn += 1) {
    const latest = view.rounds.at(-1);
    if (planReady(latest)) break;
    if (latest.closeCode !== null && latest.closeCode !== undefined) {
      rec.failure = { failureClass: 'query_closed', source: 'model_service', kernelCode: latest.closeCode,
        occurredAt: latest.since ?? null, autoRetry: false, recoveryPath: 'follow-up request' };
    }
    let next;
    if (askedQuestions(latest)) {
      (rec.facts.userCommand ??= [text]).push(PLAN_QUESTIONS_ANSWER);
      rec.note(`cold start: round ${latest.ref?.queryJobId ?? '-'} asked the person questions (needs_decision) instead of a plan; the person answered on the request`);
      next = await submitRequest(project, PLAN_QUESTIONS_ANSWER, { continues: requestRoot });
    } else {
      next = latest.ideas.length >= 2
        ? await project.host.client.command('requests/select-idea', project.scope, { commandId: newId('idea'), round: latest.ref, index: 0 })
        : await submitRequest(project, '按你的判断直接给出目标卡和首个方案，不用再问我。', { continues: requestRoot });
    }
    if (next?.status !== 'queued') throw broken(ctx, `request follow-up: ${said(next)}`);
    view = await waitRequest(ctx, project, requestRoot);
  }
  // `goals/confirm-draft` takes only the latest answered round (`goal-confirm.ts:33-35`), and a questions round's draft
  // can never be adopted: the round must be the latest answered one and carry a plan.
  const round = latestAnswered(view);
  if (!planReady(round)) {
    throw broken(ctx, `the secretary gave no Goal card draft with a plan after three rounds (closes: ${view.rounds.map(entry => entry.closeCode ?? 'ok').join(', ')}; last answered round ${
      round === undefined ? 'none' : askedQuestions(round) ? 'asked questions' : 'had no draft'})`);
  }
  const { draft, binding, goalsBeforeConfirm } = await confirmCard(ctx, project, round, rec);
  // P6J C-216: the caller can fix the observation that already existed before this adoption (the check asks for an
  // observation of the existing repository *before* it is adopted, not only the adoption's own capture).
  await beforeAdopt?.(round);
  const adopted = await adoptBinding(ctx, project, binding);
  rec.link('plan', adopted.receipt.plan, null);
  await settleAutonomy(ctx, project, binding.goalRef, rec);
  return { goalRef: binding.goalRef, requestRoot, round, draft, binding, plan: adopted.receipt.plan, goalsBeforeConfirm };
}

/** The person confirms the round's first Goal card draft (`goals/confirm-draft`); a refusal is the platform's on `check`. */
export async function confirmCard(ctx, project, round, rec, check) {
  const draft = round?.goalCardDrafts?.[0];
  if (draft === undefined) throw broken(ctx, `the round ${round?.ref?.queryJobId ?? '?'} carried no Goal card draft`, check);
  // What existed before the person's confirm: the draft must not have become a Goal by itself (C-46).
  const goalsBeforeConfirm = (ready(await project.host.client.read('goals/list', project.scope, { workspace: project.scope }))?.goals ?? [])
    .map(goal => goal.ref.goalId);
  const confirmed = await project.host.client.command('goals/confirm-draft', project.scope,
    { commandId: newId('confirm'), round: round.ref, index: draft.index });
  const binding = committed(confirmed)?.binding;
  if (binding === undefined) throw broken(ctx, `goals/confirm-draft: ${said(confirmed)}`, check);
  rec.ownGoal(project, binding.goalRef, binding.goalRevision);
  return { draft, binding, goalsBeforeConfirm };
}

/** `initialization/adopt` from a confirmed binding; a `pending` answer is retried with the same command (`:55`). */
export async function adoptBinding(ctx, project, binding) {
  const input = { commandId: newId('adopt'), source: { kind: 'binding', answerRef: binding.answerRef, draftIndex: binding.draftIndex },
    expectedAnswerDigest: binding.answerDigest, expectedGoal: { ref: binding.goalRef, revision: binding.goalRevision } };
  let adopted = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    adopted = await project.host.client.command('initialization/adopt', project.scope, input);
    if (adopted?.status !== 'pending' || adopted.retryable === false) break;
    await ctx.budget.tick();
    await sleep(10_000);
  }
  if (adopted?.status !== 'committed') {
    throw broken(ctx, `initialization/adopt: ${adopted?.status} ${adopted?.code ?? adopted?.stage ?? ''} ${adopted?.reason ?? JSON.stringify(adopted?.failure ?? null)}`);
  }
  return adopted;
}

/**
 * The scenario's ruled autonomy (next1113c 14:0x §9.1). A confirmed Goal is born with the draft's level (C-133a,
 * `goal-confirm.ts:54`), and setting it between confirm and adopt makes the binding stale (C-133a), so it is set
 * right after the adoption when the draft chose otherwise; that change applies to later actions only (C-126).
 */
export async function settleAutonomy(ctx, project, goalRef, rec) {
  const goal = ready(await project.host.client.read('goals/read', project.scope, goalRef));
  rec.facts.draftAutonomy = goal?.goal?.settings?.autonomy ?? null;
  if (rec.autonomy === null || goal === null || goal.goal.settings.autonomy === rec.autonomy) return;
  const set = await project.host.client.write('goals/settings/set', project.scope,
    { goalRef, autonomy: rec.autonomy, waitForGoalRef: null }, [{ ref: goalRef, revision: goal.goal.revision }]);
  rec.note(`${goalRef.goalId}: the draft chose ${goal.goal.settings.autonomy}; set to ${rec.autonomy} after adoption (${set?.status} ${set?.code ?? ''})`);
}

// ---------------------------------------------------------------------------- a new Goal in an initialized project

const CARD_ASK = '这是一项新工作：请先给出它的目标卡（单独成一个新目标），再给 2–3 个做法思路。';
const IDEAS_ASK = '目标卡我确认了。请给 2–3 个做法思路，我来选一个。';
/** G7 W5: the person's fixed answer to a plan round's questions. */
export const PLAN_QUESTIONS_ANSWER = '按你推荐的做法；没提到的按最简单的处理';
/** The plan round's questions are answered at most this many times on one request (`answerPlanQuestions`'s cap). */
export const PLAN_QUESTION_MAX = 2;
/** The request's latest answered round; confirm and select-idea only take that one (`request-service.ts:780-783`). */
const latestAnswered = view => [...view.rounds].reverse().find(round => round.answer !== null);
/** The round's saved answer as JSON; a missing or non-JSON answer is null (`requests/read` keeps it as text). */
export function savedAnswerOf(round) {
  try { return JSON.parse(round?.answer ?? 'null'); } catch { return null; }
}

/** The round's saved answer is the plan round's questions (`needs_decision`, `answer-tools.ts:262-266`). */
export const askedQuestions = round => savedAnswerOf(round)?.kind === 'needs_decision';

/**
 * The person's follow-ups on one request while `needed(view)` holds, at most `max`: each is `text` on the same
 * request (`continues`, plus `extra`), then the rounds settle. Returns the last view and how many were sent; a refused
 * follow-up is the platform's failure on `check`; `waitCheck` is the settle wait's own check (omitted: the next
 * unjudged; null: none).
 */
async function followUps(ctx, project, requestRoot, view, { needed, text, max, extra = {}, what, check, waitCheck, onSent, timeoutMs,
  settle = true }) {
  let asks = 0;
  for (; asks < max && needed(view); asks += 1) {
    const sent = await submitRequest(project, text, { continues: requestRoot, ...extra });
    if (sent?.status !== 'queued') throw broken(ctx, `request follow-up ${what}: ${said(sent)}`, check);
    onSent?.();
    // P6LO B5: `settle: false` (always with `max: 1`) leaves the follow to the caller.
    if (settle) view = await waitRequest(ctx, project, requestRoot, timeoutMs, waitCheck);
  }
  return { view, asks };
}

/**
 * G7 W5: a plan round that asked the person questions (instead of writing the candidate) is answered the way the
 * request thread takes it, at most `max` times (default 2): one follow-up with `PLAN_QUESTIONS_ANSWER`, recorded in
 * `userCommand`. A request round's question cards resume nothing (`plan-readers.ts:2729`: only intervention rounds
 * form a group), so the person's channel is the request itself. Returns the request view after the last answer and how
 * many answers were sent (the caller's shared count, E08b); `timeoutMs` is the enclosing wait's remaining limit and
 * `waitCheck` is passed to each settle wait.
 */
export async function answerPlanQuestions(ctx, project, requestRoot, view, rec, { max = PLAN_QUESTION_MAX, extra = {}, check, waitCheck, timeoutMs,
  settle = true } = {}) {
  const answered = await followUps(ctx, project, requestRoot, view, { needed: current => askedQuestions(current.rounds.at(-1)),
    text: PLAN_QUESTIONS_ANSWER, max, extra, what: "answering the plan round's questions", check, waitCheck, timeoutMs, settle,
    onSent: () => { rec.facts.userCommand.push(PLAN_QUESTIONS_ANSWER); } });
  if (answered.asks > 0) rec.note(`the plan round asked questions; the person answered ${answered.asks} time(s) (cap ${max})`);
  return answered;
}

/**
 * The confirmed Goal card of a no-goal request in an initialized project (MVP-BEHAVIOR.md:343; G6F F3, F4 E12): the
 * latest answered round's card, after at most `maxCardFollowups` follow-ups asking for one (default 3, the cold start's
 * count; E12 passes 1, G6F R3), without the cold start's idea selection (an idea selected before the card is confirmed
 * makes every later round of the request a plan round with no goal), then `goals/confirm-draft`. No card or a refused
 * confirm is the platform's failure on `check`.
 */
export async function confirmNewGoal(ctx, project, requestRoot, rec, check, maxCardFollowups = 3) {
  const { view, asks } = await followUps(ctx, project, requestRoot, await waitRequest(ctx, project, requestRoot), {
    needed: current => !(latestAnswered(current)?.goalCardDrafts.length > 0), text: CARD_ASK, max: maxCardFollowups,
    what: 'asking for a Goal card', check });
  const round = latestAnswered(view);
  if (round === undefined || round.goalCardDrafts.length === 0) {
    throw broken(ctx, `the secretary gave no Goal card draft after ${asks} follow-up(s) asking for one (cap ${maxCardFollowups}; closes: ${
      view.rounds.map(entry => entry.closeCode ?? 'ok').join(', ')})`, check);
  }
  const { draft, binding, goalsBeforeConfirm } = await confirmCard(ctx, project, round, rec, check);
  return { goalRef: binding.goalRef, requestRoot, view, round, draft, binding, goalsBeforeConfirm };
}

/**
 * A new Goal in an initialized project, on the same request (MVP-BEHAVIOR.md:343; G6F F3): the confirmed card
 * (`confirmNewGoal`) → `requests/select-idea` of the first idea (one follow-up asks for ideas when the card round has
 * none) → the plan round writes the new Goal's request candidate (F3a) → the person's `plans/apply`. Never
 * `initialization/adopt` (an initialized project's rounds are `semantic_query`, `initial-planning-parse.ts:26` refuses
 * their answer) and never `plans/propose`. Starting the Goal is the caller's `workflow/driver-start`.
 */
export async function newGoalInProject(ctx, project, requestRoot, rec, check, maxCardFollowups = 3) {
  const confirmed = await confirmNewGoal(ctx, project, requestRoot, rec, check, maxCardFollowups);
  const goalRef = confirmed.goalRef;
  let view = confirmed.view;
  if (latestAnswered(view).ideas.length === 0) {
    const asked = await submitRequest(project, IDEAS_ASK, { continues: requestRoot });
    if (asked?.status !== 'queued') throw broken(ctx, `request follow-up asking for ideas: ${said(asked)}`, check);
    view = await waitRequest(ctx, project, requestRoot);
  }
  const ideasRound = latestAnswered(view);
  if (ideasRound === undefined || ideasRound.ideas.length === 0) {
    throw broken(ctx, `the secretary gave no idea to select after ${goalRef.goalId} was confirmed`, check);
  }
  const picked = await project.host.client.command('requests/select-idea', project.scope,
    { commandId: newId('idea'), round: ideasRound.ref, index: 0 });
  if (picked?.status !== 'queued') throw broken(ctx, `requests/select-idea: ${said(picked)}`, check);
  rec.note(`${goalRef.goalId}: the person selected idea 1 of ${ideasRound.ideas.length} (${ideasRound.ideas[0].title})`);
  await waitRequest(ctx, project, requestRoot);
  const candidate = await waitCandidate(ctx, project, goalRef, requestRoot, `the request candidate of ${goalRef.goalId}`,
    { check });
  const goal = ready(await project.host.client.read('goals/read', project.scope, goalRef));
  if (goal === null) throw broken(ctx, `goals/read of ${goalRef.goalId} did not answer before plans/apply`, check);
  const applied = await applyCandidate(project, { ref: goalRef, revision: goal.goal.revision }, candidate.head);
  const plan = committed(applied);
  if (plan === null) throw broken(ctx, `plans/apply of ${goalRef.goalId}'s request candidate: ${said(applied)}`, check);
  rec.link('plan', plan.ref, plan.revision);
  await settleAutonomy(ctx, project, goalRef, rec);
  return { ...confirmed, plan: plan.ref, applied };
}

// ---------------------------------------------------------------------------- the explicit Goal and Plan path

export async function registration(ctx, project) {
  const body = await project.host.client.read('workspaces/registration', project.scope, project.scope);
  if (ready(body) === null) throw broken(ctx, `workspaces/registration: ${said(body)}`);
  return body.value;
}

async function projectPins(ctx, project) {
  const value = await registration(ctx, project);
  return [{ ref: value.project.ref, revision: value.project.revision }, { ref: value.workspace.ref, revision: value.workspace.revision }];
}

export async function createGoal(ctx, project, goalId, objective, rec) {
  const created = await project.host.client.write('goals/create', project.scope,
    { goalId, workspace: project.scope, objective }, await projectPins(ctx, project));
  const goal = committed(created);
  if (goal === null) throw broken(ctx, `goals/create: ${said(created)}`);
  rec.ownGoal(project, goal.ref, goal.revision);
  return goal;
}

export async function adoptArchitecture(ctx, project, catalog) {
  const adopted = await project.host.client.write('architecture/adopt-initial', project.scope,
    { baselineId: `g6-${project.name}-baseline`, description: `G6 ${project.name} architecture`, constraints: [], catalog },
    await projectPins(ctx, project));
  if (adopted?.status !== 'committed') throw broken(ctx, `architecture/adopt-initial: ${said(adopted)}`);
  return adopted.value;
}

/** Make sure the active completion policy admits `kinds`; installs and activates a new one when it does not. */
export async function ensurePolicy(ctx, project, kinds) {
  const current = ready(await project.host.client.read('completion-policies/read', project.scope,
    { projectId: project.scope.projectId }, { expect: ['not_found'] }));
  const content = current?.policy?.content ?? null;
  const have = content?.requirementKinds ?? [];
  if (kinds.every(kind => have.includes(kind))) return content;
  const next = { schemaVersion: 1, requirementKinds: [...new Set([...have, ...kinds])],
    minimumRequiredRequirementsPerObligation: content?.minimumRequiredRequirementsPerObligation ?? 1 };
  const policyId = `g6-${project.name}-${Date.now().toString(36)}`;
  const [projectPin] = await projectPins(ctx, project);
  const installed = await project.host.client.write('completion-policies/install', project.scope,
    { policyId, contentRevision: 1, content: next },
    [projectPin, { ref: { aggregateType: 'CompletionPolicyRevision', projectId: project.scope.projectId, policyId, revision: 1 }, revision: 0 }]);
  if (installed?.status !== 'committed') throw broken(ctx, `completion-policies/install: ${said(installed)}`);
  const [projectAfter] = await projectPins(ctx, project);
  const activated = await project.host.client.write('completion-policies/activate', project.scope,
    { target: { ref: installed.value.ref, digest: installed.value.contentDigest } },
    [projectAfter, { ref: { aggregateType: 'ProjectCompletionPolicyActive', projectId: project.scope.projectId }, revision: current?.active?.revision ?? 0 }]);
  if (activated?.status !== 'committed') throw broken(ctx, `completion-policies/activate: ${said(activated)}`);
  return next;
}

/**
 * G8A A7b: a hand-written plan meets the completion policy in force: each required obligation gets at least the
 * policy's minimum of required requirements, the missing ones repeating its first requirement's kind (and read paths).
 */
export function padToPolicy(draft, policy) {
  const minimum = policy.minimumRequiredRequirementsPerObligation;
  return { ...draft, obligations: draft.obligations.map(obligation => {
    if (obligation.requirementLevel !== 'required') return obligation;
    const requirements = [...obligation.verificationRequirements];
    const first = requirements.find(requirement => requirement.requirementLevel === 'required');
    for (let n = requirements.filter(entry => entry.requirementLevel === 'required').length + 1; n <= minimum; n += 1) {
      requirements.push({ ...first, requirementId: `${first.requirementId}-${n}`,
        description: `${first.description}（按完成策略补足的第 ${n} 条）` });
    }
    return { ...obligation, verificationRequirements: requirements };
  }) };
}

/** G8A A7b: the plan's own `node --test` check over its Tasks; the person's `plans/apply` installs it with the plan. */
export const testCheck = (goalId, taskIds) =>
  ({ checkId: `${goalId}-node-test`, kind: 'static', command: 'node --test', cwd: '.', timeoutMs: 120_000, taskIds });

/**
 * `plans/propose` then `plans/apply` (two routes, `core-routes.ts:683-684`); a plan with issues stops here. The draft is
 * padded to the active completion policy (`completion-policies/read`) and carries the plan's own `checks` (G8A A7b).
 */
export async function proposeAndApply(ctx, project, goalRef, draft, reasonText, rec, checks) {
  const policy = ready(await project.host.client.read('completion-policies/read', project.scope,
    { projectId: project.scope.projectId }, { expect: ['not_found'] }))?.policy?.content ?? null;
  const proposed = await project.host.client.write('plans/propose', project.scope,
    { goalRef, basedOn: null, draft: policy === null ? draft : padToPolicy(draft, policy),
      reason: { text: reasonText, sources: [] }, checks }, []);
  const proposal = committed(proposed);
  if (proposal === null) throw broken(ctx, `plans/propose: ${said(proposed)}`);
  if (proposal.issues.length > 0) throw broken(ctx, `plans/propose issues: ${JSON.stringify(proposal.issues)}`);
  const applied = await project.host.client.write('plans/apply', project.scope,
    { proposalRef: proposal.ref, expectedProposalRevision: proposal.revision, decisionRefs: [] }, []);
  const plan = committed(applied);
  if (plan === null) throw broken(ctx, `plans/apply: ${said(applied)}`);
  rec.link('plan', plan.ref, plan.revision);
  return plan;
}

/** `role-lines/open` (`core-routes.ts:867`); a line that waits on a card gets the person's approval, then one retry. */
export async function openRoleLine(ctx, project, duty, scope, rec) {
  let unreadable = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const opened = committed(await project.host.client.write('role-lines/open', project.scope, { duty, scope }, []));
    if (opened?.session !== null && opened?.session !== undefined) {
      rec.link('session', opened.session);
      return opened.session;
    }
    const waiting = await readWaiting(project, null, rec);
    unreadable = waiting.unreadable;
    for (const card of waiting.cards) {
      const selection = approve(card);
      if (selection !== null) await answerCard(ctx, project, card, selection, '', rec);
    }
  }
  // 121-146：最后一次读队列时整张没读到，或有卡的来源暂时读不到，是人看不到要答的卡，不能说成人已经答过。
  if (unreadable === null) throw broken(ctx, `role-lines/open ${duty}：没开出工作线；决定队列读不到，看不到要答的卡`);
  if (unreadable.length > 0) {
    throw broken(ctx, `role-lines/open ${duty}：没开出工作线；决定队列暂时读不到 ${unreadable.map(entry => entry.source).join('、')}，看不到这几种要答的卡`);
  }
  throw broken(ctx, `role-lines/open ${duty}: no line opened after the person approved its cards`);
}

// ---------------------------------------------------------------------------- reads

export async function sessionQueries(project, sessionRef, gaps = null) {
  const items = [];
  let cursor = null;
  do {
    const body = await project.host.client.read('sessions/queries', project.scope,
      { sessionRef, page: { limit: 100, ...(cursor === null ? {} : { cursor }) } });
    const page = ready(body);
    if (page === null) {
      gaps?.push(`sessions/queries ${sessionRef.sessionId}: ${said(body)}`);
      break;
    }
    items.push(...page.items);
    cursor = page.nextCursor ?? null;
  } while (cursor !== null);
  return items;
}

/** Every page of a line's raw history; a page that does not answer ends the read and, given `gaps`, is named there. */
export async function sessionHistory(project, sessionRef, gaps = null) {
  const items = [];
  let afterCursor = null;
  do {
    const body = await project.host.client.read('sessions/history', project.scope,
      { sessionRef, afterCursor, throughCursor: null, limit: 200 });
    const page = ready(body);
    if (page === null) {
      gaps?.push(`sessions/history ${sessionRef.sessionId}: ${said(body)}`);
      break;
    }
    items.push(...page.items);
    afterCursor = page.nextCursor ?? null;
  } while (afterCursor !== null);
  return items;
}

/**
 * A Run's saved graph history (`executions/history`, the same Kernel entries as `sessions/history`), every page; a
 * page that does not answer ends the read and, given `gaps`, is named there.
 */
export async function runHistory(project, runRef, gaps = null) {
  const items = [];
  let afterCursor = null;
  do {
    const body = await project.host.client.read('executions/history', project.scope, { runRef, afterCursor, limit: 200 });
    const page = ready(body);
    if (page === null) {
      gaps?.push(`executions/history ${runRef.runId}: ${said(body)}`);
      break;
    }
    items.push(...page.items);
    afterCursor = page.nextCursor ?? null;
  } while (afterCursor !== null);
  return items;
}

/** A tool output's values: each `json` part's value and each `text` part that is JSON. */
function outputValues(output) {
  return (Array.isArray(output) ? output : []).flatMap(part => {
    if (part?.kind === 'json') return [part.value];
    if (part?.kind !== 'text') return [];
    try { return [JSON.parse(part.text)]; } catch { return []; }
  });
}

const partsText = value => (typeof value === 'string' ? value : Array.isArray(value)
  ? value.map(part => (typeof part === 'string' ? part : part?.text ?? (part?.value === undefined ? JSON.stringify(part) : JSON.stringify(part.value)))).join('\n')
  : JSON.stringify(value ?? ''));

/**
 * Raw history entries split by turn identity (Kernel `runId` + `turnId`, `kernel-turn-facts.ts:40-84`), so each
 * criterion is judged only on the part it is about (lead ruling 11-14 #9):
 * - `input`: what the turn actually received (`turn.started` user message, `run.input_accepted` / `run.yielded`);
 * - `accepted`: the `run.input_accepted` items in acceptance order, each with its `sourceRef` (P6HD waiting `supply-order`);
 * - `calls`: the model's tool calls with their arguments and, once settled, their status;
 * - `results`: the successful tool results only (`tool.completed`, output text and `effects.changedPaths`);
 * - `final`: the final assistant message named by `run.completed` (null when the turn did not complete).
 */
export function turnsOf(entries) {
  const turns = new Map();
  const turn = (runId, turnId) => {
    const key = `${runId}#${turnId}`;
    if (!turns.has(key)) turns.set(key, { runId, turnId, input: [], accepted: [], calls: new Map(), results: [], refusals: [], messages: new Map(), final: null, finalId: null });
    return turns.get(key);
  };
  for (const entry of entries) {
    let record = null;
    try { record = JSON.parse(entry.body?.text ?? 'null'); } catch { record = null; }
    if (record?.recordType === 'turn.started' && record.payload?.run !== undefined) {
      const run = record.payload.run;
      turn(run.runId, run.turn.turnId).input.push(partsText(run.turn.userMessage?.content));
    } else if (record?.recordType === 'agent.event') {
      const event = record.payload?.event;
      if (event?.meta === undefined) continue;
      const current = turn(event.meta.runId, event.meta.turnId);
      if (event.type === 'run.input_accepted') {
        const input = event.payload?.input;
        if (typeof input?.text === 'string') current.input.push(input.text);
        current.accepted.push({ text: typeof input?.text === 'string' ? input.text : '', sourceRef: input?.sourceRef ?? null });
      } else if (event.type === 'run.yielded' && typeof event.payload?.input?.text === 'string') {
        current.input.push(event.payload.input.text);
      } else if (event.type === 'assistant.message_completed') {
        current.messages.set(event.payload.message.messageId, partsText(event.payload.message.content));
        for (const call of event.payload.toolCalls ?? []) current.calls.set(call.callId, { callId: call.callId, name: call.name, args: call.arguments, status: null, at: event.meta.occurredAt ?? entry.recordedAt });
      } else if (event.type.startsWith('tool.') && event.type !== 'tool.started') {
        const call = current.calls.get(event.payload.callId);
        if (call !== undefined) call.status = event.type;
        const result = event.type === 'tool.outcome_unknown' ? event.payload.synthesizedResult : event.payload.result;
        const values = outputValues(result?.output);
        // A refusal inside the history (second review #15): a failed tool result (its JSON output keeps the domain
        // code and reason, `communication-tools.ts:141-147`), or a successful one whose own answer is `rejected`
        // (`project-source-tool.ts:312-334`). The identity is the Kernel record's, so a re-scan never adds it twice.
        const rejectedValue = values.find(value => value?.status === 'rejected');
        if (result?.status === 'error' || rejectedValue !== undefined) {
          current.refusals.push({ key: `${record.sessionId}#${event.meta.runId}#${event.meta.turnId}#${event.payload.callId}`,
            at: event.meta.occurredAt ?? entry.recordedAt, tool: call?.name ?? null, callId: event.payload.callId,
            code: rejectedValue?.code ?? result?.error?.code ?? null, reason: rejectedValue?.reason ?? result?.error?.message ?? '' });
        }
        if (event.type === 'tool.completed' && result?.status === 'success') {
          // `at` is when the result was recorded, so results of different Runs can be put back in their real order.
          current.results.push({ callId: event.payload.callId, name: call?.name ?? null, args: call?.args ?? null, values,
            text: partsText(result.output), changedPaths: result.effects?.changedPaths ?? [], at: event.meta.occurredAt ?? entry.recordedAt ?? null });
        }
      } else if (event.type === 'run.completed') {
        current.finalId = event.payload.finalMessageId;
      }
    }
  }
  return [...turns.values()].map(entry => ({ ...entry, input: entry.input.join('\n'),
    final: entry.finalId === null ? null : entry.messages.get(entry.finalId) ?? null }));
}

/** The last turn that actually completed with a final answer, or null when none did. */
export function lastFinalOf(turns) {
  return turns.map(turn => turn.final).filter(text => text !== null).at(-1) ?? null;
}

/** Every line of the project, archived ones included (`sessions/find`). */
export async function projectSessions(project) {
  const refs = [];
  let cursor = null;
  do {
    const page = ready(await project.host.client.read('sessions/find', project.scope,
      { workspace: project.scope, includeArchived: true, page: { limit: 200, ...(cursor === null ? {} : { cursor }) } }));
    if (page === null) break;
    refs.push(...page.items.map(card => ({ projectId: card.record.ref.projectId, sessionId: card.record.ref.sessionId })));
    cursor = page.nextCursor ?? null;
  } while (cursor !== null);
  return refs;
}

export async function sessionTurns(project, sessionRef, gaps = null) {
  return turnsOf(await sessionHistory(project, sessionRef, gaps));
}

/** The Goal's display phase, or null when the read did not answer. */
export async function goalPhase(project, goalRef) {
  return ready(await project.host.client.read('goals/display', project.scope, { goalRef }))?.display?.phase ?? null;
}

/**
 * Cancel one in-flight item the way the person would: a Query with `queries/cancel`, a Work Run with a `cancel`
 * control (`controls/submit`, pinned to the Run, then `controls/deliver`). A refusal is also a wall row (http.mjs).
 * Shared by the unit-end drain and B06 (lead 11-18, G6 第十一次): one implementation, moved here from `run.mjs`.
 */
export async function cancelItem(ctx, item, why) {
  // Recorded before it is sent: the request this cancel cuts is a known outcome for the meter (ruling after the real run).
  ctx.budget.markCancelled(item.kind === 'query' ? item.ref : item.run.ref);
  const client = item.host.client;
  if (item.kind === 'query') {
    // The cancel and its confirming read both go to the Run's own workspace, where its claim is settled.
    const answer = await client.read('queries/cancel', item.runScope ?? item.scope, { queryRunRef: item.ref });
    const stop = answer?.status === 'ready' ? answer.value?.stop : null;
    const text = `queries/cancel ${item.ref.queryJobId}: ${answer?.status} ${stop ?? answer?.code ?? ''} ${answer?.reason ?? ''}`.trim();
    // P6I D3: `stopping` (the entered Turn was told to stop) and `stopped` (closed before entry) go on to the drain.
    if (stop === 'stopping' || stop === 'stopped') return { ok: true, text };
    if (stop !== 'not_running') return { ok: false, text };
    // `not_running` stops nothing, so the Run is read again: one that ended (or that a new attempt replaced) is done;
    // one still holding its line, or one that cannot be read, is not shown stopped.
    const ref = item.ref;
    const read = ready(await client.read('queries/read', item.runScope ?? item.scope,
      { aggregateType: 'QueryJob', projectId: ref.projectId, workspaceId: ref.workspaceId, queryJobId: ref.queryJobId }));
    const replaced = read !== null && queryRunKey(read.run?.ref) !== queryRunKey(ref);
    const ended = read !== null && (replaced || read.run.run.status === 'closed' || read.run.run.status === 'answered');
    return { ok: ended, text: `${text}; the Run reads ${read === null ? 'unreadable'
      : replaced ? 'replaced by a new attempt' : `${read.run.run.status}/${read.run.run.executionState?.phase ?? '-'}`}` };
  }
  const submitted = await client.write('controls/submit', item.scope, { runRef: item.run.ref, kind: 'cancel', reason: `G6: ${why}` },
    [{ ref: item.run.ref, revision: item.run.revision }]);
  if (submitted?.status !== 'committed') return { ok: false, text: `controls/submit cancel ${item.run.ref.runId}: ${submitted?.status} ${submitted?.code ?? ''} ${submitted?.reason ?? ''}` };
  const delivered = await client.read('controls/deliver', item.scope, { intentRef: submitted.value.intent.ref });
  return { ok: delivered?.status !== 'rejected', text: `cancel ${item.run.ref.runId}: submit committed, deliver ${delivered?.status} ${delivered?.code ?? ''} ${delivered?.reason ?? ''}` };
}

/**
 * Ask one Goal that is not finished or paused to pause (lead ruling 11-14 #5, second review #4). `ok` is false when
 * the state cannot be read or the pause is not committed; a sent pause is not yet a stopped Goal, so the caller
 * still reads the phase until it shows PAUSED.
 */
export async function pauseGoal(project, goalRef, why) {
  const client = project.host.client;
  const phase = await goalPhase(project, goalRef);
  if (phase === null) return { ok: false, text: `${goalRef.goalId}: goals/display did not answer before the pause` };
  if (TERMINAL.includes(phase) || phase === 'PAUSED') return { ok: true, text: null };
  const goal = ready(await client.read('goals/read', project.scope, goalRef));
  if (goal === null) return { ok: false, text: `${goalRef.goalId}: goals/read did not answer before the pause` };
  const paused = await client.write('goals/control', project.scope, { goalRef, control: 'pause', reason: `G6: ${why}` },
    [{ ref: goalRef, revision: goal.goal.revision }, { ref: { aggregateType: 'GoalPhase', projectId: goalRef.projectId, goalId: goalRef.goalId }, revision: 0 }]);
  return { ok: paused?.status === 'committed', text: `${goalRef.goalId} (${phase}): pause because ${why}: ${said(paused)}` };
}

/**
 * Every check round of one work Task, read the way the product requires (second review #1): a work chain is read by
 * its subject Run (`verification-round-read.ts:405-410`), one chain per Run; each round of each chain comes with the
 * Run it judged. Newest Run last. A read that is not `not_found` is named in `gaps`.
 * With `latest`, return at most one entry: the newest Run that has a round, with that chain's head and no earlier
 * detail. Newest is by each Run's own claim time (`startedAt` stays null until the Run enters), and within one
 * millisecond by its entry cursor. Any read gap returns nothing, so a caller cannot fall back to an older Run.
 */
export async function taskRounds(project, goalRef, taskId, gaps = null, { latest = false } = {}) {
  const runs = (await executions(project, goalRef, gaps)).filter(item => item.run.task.taskId === taskId);
  if (latest) {
    if (gaps?.length > 0) return [];
    const newestFirst = runs.sort((left, right) =>
      Date.parse(right.outbox.claim.claimedAt) - Date.parse(left.outbox.claim.claimedAt)
      || (right.run.startedSince ?? '').localeCompare(left.run.startedSince ?? ''));
    for (const item of newestFirst) {
      const body = await project.host.client.read('verification/round', project.scope, { subjectRunRef: item.run.ref }, { expect: ['not_found'] });
      const head = ready(body);
      if (head !== null) return [{ item, head, rounds: [] }];
      if (body?.status !== 'not_found') {
        gaps?.push(`verification/round ${item.run.ref.runId}: ${said(body)}`);
        return [];
      }
    }
    return [];
  }
  runs.sort((left, right) => Date.parse(left.run.startedAt) - Date.parse(right.run.startedAt));
  const out = [];
  for (const item of runs) {
    const body = await project.host.client.read('verification/round', project.scope, { subjectRunRef: item.run.ref }, { expect: ['not_found'] });
    const head = ready(body);
    if (head === null) {
      if (body?.status !== 'not_found') gaps?.push(`verification/round ${item.run.ref.runId}: ${said(body)}`);
      out.push({ item, head: null, rounds: [] });
      continue;
    }
    const rounds = [];
    for (const entry of head.chain.rounds) {
      if (JSON.stringify(entry.roundRef) === JSON.stringify(head.roundRef)) { rounds.push(head); continue; }
      const body = await project.host.client.read('verification/round', project.scope, { roundRef: entry.roundRef });
      const round = ready(body);
      // P6J4 E05: an older round that does not answer is named with the read's own words, so the report says which
      // round of which Run is missing and why (quick check row 6).
      if (round !== null) rounds.push(round);
      else gaps?.push(`verification/round ${entry.roundRef?.roundId ?? '?'}（Run ${item.run.ref.runId} 的旧轮）: ${said(body)}`);
    }
    out.push({ item, head, rounds });
  }
  return out;
}

/** Every value inside a JSON-ish tree that `test` accepts (tool outputs, queue sections). */
export function findAll(value, test) {
  const found = [];
  const walk = node => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node !== null && typeof node === 'object') {
      if (test(node)) found.push(node);
      Object.values(node).forEach(walk);
    }
  };
  walk(value);
  return found;
}


export async function executions(project, goalRef, gaps = null) {
  const items = [];
  let afterCursor = null;
  do {
    const body = await project.host.client.read('executions/list', project.scope, { goalRef, page: { afterCursor, limit: 100 } });
    const page = ready(body);
    if (page === null) {
      gaps?.push(`executions/list: ${said(body)}`);
      break;
    }
    items.push(...page.items);
    afterCursor = page.nextCursor ?? null;
  } while (afterCursor !== null);
  return items;
}

/** The project's lines; a read that does not answer gives none and, given `gaps`, is named there. */
export async function lines(project, gaps = null) {
  const body = await project.host.client.read('lines/list', project.scope, { workspace: project.scope });
  const rows = ready(body)?.rows;
  if (rows === undefined) gaps?.push(`lines/list: ${said(body)}`);
  return rows ?? [];
}

export const textOf = value => JSON.stringify(value ?? null);

// ---------------------------------------------------------------------------- P2 messages and the task card (P6)

/**
 * The person's direct intervention on a line, the UI's own request body (`boot.ts:1583-1597`): `messages/send` with
 * `entry: 'person_intervention'` and `needsReply: true`, no `intent` (P2 refuses it, `message-payload.ts:95-96`), no
 * `wake`. Only a stored `person_intervention` claims, plans or opens a new-Goal request (`mailbox-send.ts:575-576`,
 * `intervention.ts:245-247`). `ok` only for a committed write whose envelope `sendStatus` (beside `value`,
 * `communication-contracts.ts:340-342`) is `sent`; `said` is the platform's own words otherwise.
 */
export async function interveneLine(project, lineKey, text, { goalRef = null } = {}) {
  const reply = await project.host.client.write('messages/send', project.scope,
    { recipient: lineKey, text, needsReply: true, entry: 'person_intervention', ...(goalRef === null ? {} : { goalRef }) }, []);
  const value = committed(reply);
  const sendStatus = reply?.sendStatus ?? null;
  return { ok: value !== null && sendStatus === 'sent', value, sendStatus,
    said: `messages/send: ${said(reply)}${sendStatus === null ? '' : ` (sendStatus ${sendStatus})`}` };
}

/** `messages/view` (`core-routes.ts:723`, `mailbox.ts:222-229`): `{message, delivery, disposition}`, or null. */
export async function messageView(project, ref) {
  return ready(await project.host.client.read('messages/view', project.scope, ref));
}

/** One part's text of a message (`messages/body`, `core-routes.ts:719`, `mailbox.ts:242-248`); inbox items carry only a bodyRef. */
export async function messageBody(project, ref, part = 'message') {
  return ready(await project.host.client.read('messages/body', project.scope, { messageRef: ref, part }))?.text ?? null;
}

/**
 * The task card the person sees (`graph/detail` summary of a task node, `core-routes.ts:856`; `work-line.ts:373-452`):
 * `holds[]`, `holdRelease`, `dispatch` (`request`, `claimableNow`, …) and `stop` (`request`, `steps`). Without `planRef`
 * the Goal's current plan is read first. Null when either read does not answer.
 */
export async function taskCard(project, goalRef, taskId, planRef = null) {
  let plan = planRef;
  if (plan === null) plan = ready(await project.host.client.read('tasks/query', project.scope, { goalRef }))?.plan?.ref ?? null;
  if (plan === null) return null;
  return ready(await project.host.client.read('graph/detail', project.scope, { goalRef,
    node: { kind: 'task', ref: { projectId: goalRef.projectId, goalId: goalRef.goalId, taskId }, planRef: plan },
    section: 'summary', page: { afterCursor: null, limit: 1 } }))?.task ?? null;
}

/**
 * The saved message's own ref inside a tool result (`{aggregateType:'SessionMessage', projectId, workspaceId,
 * messageId}`, `session-message.ts:29-34`: no sessionId), or null. lead 11-25 (P6 run): a follow-up's result also
 * carries the message it follows (`followupOf`), found first by a plain walk, so the record's own `ref` is taken by
 * position first, and the walk skips the refs the call's arguments name (`followupOf`, a replied `messageRef`).
 */
const isMessageRef = node => node?.aggregateType === 'SessionMessage' && typeof node.messageId === 'string';
export const messageRefOf = result => {
  for (const value of result?.values ?? []) {
    for (const own of [value?.message?.ref, value?.value?.message?.ref, value?.value?.ref, value?.ref]) if (isMessageRef(own)) return own;
  }
  const named = new Set([result?.args?.followupOf?.messageId, result?.args?.messageRef?.messageId].filter(id => typeof id === 'string'));
  return findAll(result?.values ?? [], isMessageRef).find(node => !named.has(node.messageId)) ?? null;
};

/** The end state of one Goal (spec §5.6 "终态"). */
export async function finalState(project, goalRef) {
  const display = ready(await project.host.client.read('goals/display', project.scope, { goalRef }));
  const goal = ready(await project.host.client.read('goals/read', project.scope, goalRef));
  const tasks = ready(await project.host.client.read('tasks/query', project.scope, { goalRef }));
  const runs = await executions(project, goalRef);
  const queue = ready(await project.host.client.read('decisions/queue', project.scope,
    { workspace: project.scope, goalRef, sections: ['waiting_answer', 'answered_pending_application'], page: { limit: 50 } }));
  return {
    autonomy: goal?.goal?.settings?.autonomy ?? null,
    goalDisplay: display === null ? null : { phase: display.display.phase, row: display.display.row },
    taskPhase: Object.fromEntries((tasks?.tasks ?? []).map(task => [task.ref.taskId, task.effectivePhase])),
    runOutcome: Object.fromEntries(runs.map(item => [item.run.ref.runId, item.run.outcome ?? item.run.status])),
    lineState: (await lines(project)).map(row => ({ session: row.key.sessionId, duty: row.duty, status: row.status?.own ?? row.status })),
    queueCounts: queue?.counts ?? null,
    queueUnreadable: unreadableSources(queue).map(entry => ({ source: entry.source, reason: entry.reason ?? null })),
  };
}
