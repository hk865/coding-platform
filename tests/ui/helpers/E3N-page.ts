import { expect } from 'vitest';
import { bootPage, findAllClass, findClass, findElement, type BootedPage, type PageFetch } from './boot-page.js';
import { FakeElement } from './dom.js';
import { click } from './E3N-interact.js';
import type { S6ARequestWorld } from '../../helpers/S6A-request-fixture.js';

/** The Host a page talks to: an S6A world, or a Host scenario's `h.host` (read on every call). */
export type E3NTarget = Pick<S6ARequestWorld, 'base' | 'token'>;

/**
 * E3W page base: the one boot wrapper for the Main and TaskMap rows. It boots
 * the real page through `bootPage`, forwards every non-stream request to the
 * real Host (only the change stream may be controlled, E33-page-stream's
 * pattern), and reads the page through the fake DOM only.
 */

export type RecordedCall = {
  route: string;
  url: string;
  input: unknown;
  body: unknown;
  token: string;
  /** The Host's answer body once it arrived (`undefined` while the call is open). */
  reply: unknown;
};

export type PageLog = {
  calls: RecordedCall[];
  changes: number;
  changesTokens: string[];
  openings: ReadableStreamDefaultController<Uint8Array>[];
  /** Set to hold the next change-stream request before it answers. */
  changesGate: Promise<void> | null;
  /** Releases a gated change-stream request (no-op when it is not held). */
  releaseChanges(): void;
  /** The answers of `requests/submit`, in call order (G21/G22 read `status` and `requestRoot`). */
  submits: unknown[];
  /** The answers of `decisions/answer`, in call order (G13/G14/G16 read the `committed` receipt). */
  answers: unknown[];
};

export type ChangeMode = 'stream' | 'controlled' | '429' | '429-once';

export const CORE = '/api/real/core/';
export const SETTINGS = '/api/real/settings/';

export function newPageLog(): PageLog {
  let release: () => void = () => undefined;
  const log: PageLog = {
    calls: [], changes: 0, changesTokens: [], openings: [], changesGate: null, submits: [], answers: [],
    releaseChanges(): void {
      log.changesGate = null;
      release();
    },
  };
  return log;
}

/** Hold the first change-stream request until `releaseChanges`; boundary 1 of N16 needs it. */
export function gateChanges(log: PageLog): void {
  log.changesGate = new Promise<void>((resolve) => {
    const previous = log.releaseChanges;
    log.releaseChanges = (): void => { previous(); resolve(); };
  });
}

/** The cause code of one queue card (`source.key` is its JSON). */
export function parsedCode(card: { source: { key?: string } }): unknown {
  try { return (JSON.parse(String(card.source.key ?? '')) as { code?: unknown }).code; } catch { return undefined; }
}

export function routeOf(url: string): string {
  const at = url.indexOf(CORE);
  return at < 0 ? url : url.slice(at + CORE.length);
}

/** The settings route of a `/api/real/settings/` URL, or '' for any other URL. */
export function settingsRouteOf(url: string): string {
  const at = url.indexOf(SETTINGS);
  return at < 0 ? '' : 'settings/' + url.slice(at + SETTINGS.length);
}

function tokenOf(init: RequestInit | undefined): string {
  const headers = init?.headers as Record<string, string> | undefined;
  return headers?.['x-platform-token'] ?? '';
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
  const raw = typeof init?.body === 'string' ? init.body : '{}';
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

/** A2 (tests/RULES.md): the one route a row holds `unavailable`, answered as the Host's own rejection shape. */
const UNAVAILABLE = { status: 'rejected', code: 'unavailable', reason: 'E3U: this route is held unavailable' };

type OneShotRejection = { route: string; input?: (input: unknown) => boolean; code: string; reason: string };

/**
 * The forwarded Host origin is read on every call, so a reopen's new address
 * is used. `unavailable` names one core route whose every call answers the
 * Host's `unavailable` rejection instead of reaching the Host; `rejectOnce`
 * answers the first call it matches with its own code and then forwards.
 */
export function forwardPage(world: Pick<E3NTarget, 'base'>, log: PageLog, mode: ChangeMode = 'stream',
  unavailable: string | null = null, rejectOnce: OneShotRejection | null = null): PageFetch {
  let rejected = false;
  return async (url, init, realFetch) => {
    const route = routeOf(url);
    if (route === 'changes') {
      log.changes += 1;
      log.changesTokens.push(tokenOf(init));
      if (log.changesGate !== null) await log.changesGate;
      if (mode === '429' || (mode === '429-once' && log.changes === 1)) return new Response('{}', { status: 429 });
      if (mode === 'controlled' || mode === '429-once') {
        return new Response(new ReadableStream<Uint8Array>({
          start(controller) { log.openings.push(controller); },
        }), { status: 200 });
      }
    }
    const body = bodyOf(init);
    const writeInput = body['request'] as { input?: unknown } | undefined;
    /* Only core-route calls are page reads. `world.reopen` reads the new Host's
     * page through this same global fetch (no token header); it is not a page
     * read and must not enter the log. An absolute URL is already the target
     * (the reopened Host), so it must not resolve against a closed `world.base`. */
    let call: RecordedCall | null = null;
    if (route !== 'changes' && url.includes(CORE)) {
      call = { route, url, input: body['input'] ?? writeInput?.input ?? null, body, token: tokenOf(init), reply: undefined };
      log.calls.push(call);
      if (route === unavailable) {
        call.reply = UNAVAILABLE;
        return new Response(JSON.stringify(UNAVAILABLE), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (!rejected && rejectOnce?.route === route && (rejectOnce.input === undefined || rejectOnce.input(call.input))) {
        rejected = true;
        const answer = { status: 'rejected', code: rejectOnce.code, reason: rejectOnce.reason };
        call.reply = answer;
        return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    } else if (route !== 'changes' && settingsRouteOf(url) !== '') {
      call = { route: settingsRouteOf(url), url, input: body, body, token: tokenOf(init), reply: undefined };
      log.calls.push(call);
    }
    const target = /^https?:/i.test(url) ? url : new URL(url, world.base).href;
    const answer = await realFetch(target, init);
    if (call !== null) call.reply = await answer.clone().json().catch(() => null);
    if (route === 'requests/submit') {
      log.submits.push(await answer.clone().json().catch(() => null));
    }
    if (route === 'decisions/answer') {
      log.answers.push(await answer.clone().json().catch(() => null));
    }
    return answer;
  };
}

export async function bootE3N(world: E3NTarget, name: 'Main' | 'TaskMap' | 'Goals' | 'ArchOverview' | 'Decide' | 'Member' | 'Chain' | 'Done' | 'Plan' | 'Settings', options: {
  search?: string; hash?: string; mode?: ChangeMode; token?: string | (() => string | null); source?: string;
  gate?: boolean; unavailable?: string; unavailableOnce?: string; failOnce?: string; rejectOnce?: OneShotRejection;
  before?: Record<string, (log: PageLog) => Promise<void>>;
} = {}): Promise<{ page: BootedPage; log: PageLog }> {
  const log = newPageLog();
  if (options.gate === true) gateChanges(log);
  const forward = forwardPage(world, log, options.mode ?? 'stream', options.unavailable ?? null, options.rejectOnce ?? null);
  let failed = false;
  let unavailableOnce = false;
  const pageRequest: PageFetch = async (url, init, realFetch) => {
    const route = routeOf(url);
    if (options.failOnce !== undefined && !failed && route === options.failOnce) {
      failed = true;
      throw new TypeError('E3N: the network dropped this request');
    }
    const settingsRoute = settingsRouteOf(url);
    if (options.unavailableOnce !== undefined && !unavailableOnce
      && (route === options.unavailableOnce || settingsRoute === options.unavailableOnce)) {
      unavailableOnce = true;
      /* Recorded like `unavailable`'s answer, so a row can count the failed read. */
      const body = bodyOf(init);
      log.calls.push({ route: settingsRoute === '' ? route : settingsRoute, url,
        input: settingsRoute === '' ? body['input'] ?? null : body, body, token: tokenOf(init), reply: UNAVAILABLE });
      return new Response(JSON.stringify(UNAVAILABLE), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (options.before !== undefined && options.before[route] !== undefined) await options.before[route]!(log);
    return await forward(url, init, realFetch);
  };
  const page = await bootPage({
    name,
    ...(options.search === undefined ? {} : { search: options.search }),
    ...(options.hash === undefined ? {} : { hash: options.hash }),
    token: options.token ?? (() => world.token),
    request: pageRequest,
    ...(options.source === undefined ? {} : { source: options.source }),
  });
  const restore = page.restore;
  page.restore = async (): Promise<void> => {
    /* Do not close the controlled openings here: the page's abort signal ends
       them inside `restore`'s own turn window, where a reconnect scheduled by
       `onEnd` is still tracked and cleared. Closing them first schedules the
       same timer outside that window, after `restore` has returned. */
    await restore();
  };
  return { page, log };
}

/**
 * E3U card worlds (test sheet §0): Main booted on a Host scenario (`h.host`,
 * as `E3D-page.ts` `hostTarget`); every non-stream request goes to that Host.
 */
export async function bootMainCard(h: { readonly host: E3NTarget }, search: string): Promise<{ page: BootedPage; log: PageLog }> {
  return await bootE3N({ get base() { return h.host.base; }, get token() { return h.host.token; } }, 'Main', { search });
}

/** E3U pages: `name` on `search` (the S6A worlds' `?goal=ag2b-goal` when not given) in controlled mode (`options` as
 *  `bootE3N`'s), after its first reads settle; the row's `body`, then the page restored. */
export async function onBoard(name: Parameters<typeof bootE3N>[1], world: E3NTarget,
  body: (page: BootedPage, log: PageLog) => Promise<void>,
  { search = '?goal=ag2b-goal', ...options }: NonNullable<Parameters<typeof bootE3N>[2]> = {}): Promise<void> {
  const { page, log } = await bootE3N(world, name, { mode: 'controlled', ...options, search });
  try {
    await quietPage(log);
    await body(page, log);
  } finally {
    await page.restore();
  }
}

/** E3U Main B: `onBoard` on Main. */
export async function onMain(world: E3NTarget, body: (page: BootedPage, log: PageLog) => Promise<void>,
  options: NonNullable<Parameters<typeof bootE3N>[2]> = {}): Promise<void> {
  return onBoard('Main', world, body, options);
}

/** E3U Main B: selects the right-panel tab `name`, waits for it and for its reads to settle; returns the log index the click starts at. */
export async function pickTab(page: BootedPage, log: PageLog, name: string): Promise<number> {
  const before = log.calls.length;
  click(auxTab(page.root, name)!);
  await waitFor(() => auxTab(page.root, name)?.getAttribute('aria-selected') === 'true');
  await quietPage(log);
  return before;
}

/** Waits until `route` has `n` answered calls. */
export function settledN(log: PageLog, route: string, n: number): Promise<void> {
  return waitFor(() => callsTo(log, route).filter((call) => call.reply !== undefined).length === n);
}

export function callsOf(log: PageLog, route: string): RecordedCall[] {
  return log.calls.filter((call) => call.route === route);
}
export function count(log: PageLog, route: string): number {
  return callsOf(log, route).length;
}
export function countRoute(log: PageLog, route: string): number {
  return log.calls.filter((call) => call.route === route).length;
}

export function callsTo(log: PageLog, route: string): RecordedCall[] {
  return log.calls.filter((call) => call.route === route);
}

/** A graph write's `{ input, meta }` as the page sent it. */
export function sentWrite(call: RecordedCall | undefined): { input: Record<string, unknown>; meta: { requestId?: string; expected: unknown[] } } {
  return (call?.body as { request: { input: Record<string, unknown>; meta: { requestId?: string; expected: unknown[] } } }).request;
}

/**
 * Waits until no new core call starts for `stillMs` and every call has its
 * answer (25 ms turns of the runner's clock, never `Date`: the S6A worlds fake it).
 */
/** The page's first read and its stream-open reread landed; same rule as E3D's `opened`, for a `PageLog`. */
export async function openedPage(log: PageLog, timeoutMs = 6_000): Promise<number> {
  for (let waited = 0; waited < timeoutMs; waited += 25) {
    if (log.calls.some((call) => call.route === 'decisions/queue' && call.reply !== undefined)) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return await quietPage(log);
}

export async function quietPage(log: PageLog, stillMs = 300, timeoutMs = 8_000): Promise<number> {
  let last = -1;
  let still = 0;
  for (let waited = 0; waited < timeoutMs; waited += 25) {
    const open = log.calls.some((call) => call.reply === undefined);
    if (log.calls.length !== last || open) {
      last = log.calls.length;
      still = 0;
    } else {
      still += 25;
      if (still >= stillMs) return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return log.calls.length;
}

export function routesSince(log: PageLog, from: number): string[] {
  return log.calls.slice(from).map((call) => call.route);
}

export async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * The S6A world fakes `Date` alone (`holdFakeDate`), so `until`'s Date-based
 * deadline never advances. This bounded wait runs on the test runner's clock
 * and fails on its own assertion when the condition does not hold in time.
 */
export async function waitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  await expect.poll(predicate, { timeout: timeoutMs, interval: 25 }).toBe(true);
}

/** The same bounded wait without `expect.poll`: it never advances the Host's
 * fake timers, for a page whose only pending work is its own real requests. */
export async function turns(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  const count = Math.max(1, Math.ceil(timeoutMs / 25));
  for (let turn = 0; turn < count; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    if (predicate()) return;
  }
  if (predicate()) return;
  throw new Error(`condition not reached within ${timeoutMs} ms`);
}

/* ---------------------------------------------------------------- DOM reads */

export function descendants(element: FakeElement): FakeElement[] {
  const found: FakeElement[] = [];
  const walk = (current: FakeElement): void => {
    for (const child of current.childNodes) {
      if (child instanceof FakeElement) { found.push(child); walk(child); }
    }
  };
  walk(element);
  return found;
}

export function hasClass(element: FakeElement, name: string): boolean {
  return (element.getAttribute('class') ?? '').split(/\s+/).includes(name);
}

export function textOf(element: FakeElement | undefined): string {
  return (element?.textContent ?? '').trim();
}

/** The board's one top-bar `why` node: Main's `.gb-why`, TaskMap's `.tm-goal .why`. */
export function whyText(root: FakeElement, board: 'Main' | 'TaskMap'): string {
  return textOf(findClass(root, board === 'Main' ? 'gb-why' : 'why'));
}

/** The rail's Goal rows, in document order: `button.row` carrying `.row-ord`. */
export function goalRows(root: FakeElement): FakeElement[] {
  const rail = findClass(root, 'rail');
  if (rail === undefined) return [];
  return descendants(rail).filter((element) => element.tagName.toLowerCase() === 'button'
    && hasClass(element, 'row') && findClass(element, 'row-ord') !== undefined);
}

export function goalRowNamed(root: FakeElement, name: string): FakeElement | undefined {
  return goalRows(root).find((row) => {
    const text = textOf(findClass(row, 'row-name'));
    return text === name || text.endsWith(' · ' + name);
  });
}

/** The working-line rows in the rail, excluding the 已归档 expansion's rows. */
export function lineRows(root: FakeElement): FakeElement[] {
  const rail = findClass(root, 'rail');
  if (rail === undefined) return [];
  const archived = findClass(rail, 'rail-archived');
  const hidden = archived === undefined ? new Set<FakeElement>() : new Set([archived, ...descendants(archived)]);
  return descendants(rail).filter((element) => hasClass(element, 'lv-rw') && !hidden.has(element));
}

export function lineRowNamed(root: FakeElement, name: string): FakeElement | undefined {
  const holder = lineRows(root).find((row) => {
    const named = findClass(row, 'row-name');
    return textOf(named ?? row) === name;
  });
  /* The row a click/hover reaches is the native button inside `.lv-rw` (the
   * prototype's own element), not its holder. */
  if (holder === undefined) return undefined;
  return descendants(holder).find((element) => element.tagName.toLowerCase() === 'button') ?? holder;
}

/** The main conversation's head title; empty while a line view replaces the head. */
export function mainHeadTitle(root: FakeElement): string {
  if (findClass(root, 'lv-headbar') !== undefined) return '';
  return textOf(findClass(root, 'head-title'));
}

export function lineHeadTitle(root: FakeElement): string {
  const head = findClass(root, 'lv-headbar');
  return textOf(head === undefined ? undefined : findClass(head, 'head-title'));
}

export function separator(root: FakeElement, label: string): FakeElement {
  const found = findElement(root, (element) => element.getAttribute('role') === 'separator'
    && element.getAttribute('aria-label') === label);
  if (found === undefined) throw new Error(`no separator named ${label}`);
  return found;
}

/* ------------------------------------------------- E3U Main thread DOM reads */

/** The main conversation (`.thread`); its rows are `.msg-user`, `.msg-agent` and `.sys-line`. */
export function thread(root: FakeElement): FakeElement | undefined {
  return findClass(root, 'thread');
}

/** The conversation's system lines (`.sys-line`), in document order. */
export function sysLines(root: FakeElement): string[] {
  return findAllClass(root, 'sys-line').map((line) => textOf(line));
}

/** The user bubbles' text in document order (a bubble without quotes is the round's input). */
export function userTexts(root: FakeElement): string[] {
  const holder = thread(root);
  return holder === undefined ? [] : findAllClass(holder, 'msg-user').map((row) => textOf(findClass(row, 'bubble')));
}

/** The secretary answers' text (`.msg-agent .prose`) in document order. */
export function answerTexts(root: FakeElement): string[] {
  const holder = thread(root);
  return holder === undefined ? [] : findAllClass(holder, 'msg-agent').map((row) => textOf(findClass(row, 'prose')));
}

/**
 * The element that carries a click listener and whose text contains `text`,
 * the narrowest one: the fake DOM does not bubble, so a row is clicked where
 * the board bound it.
 */
export function clickable(root: FakeElement, text: string): FakeElement | undefined {
  const found = [root, ...descendants(root)].filter((element) => (element.listeners.get('click')?.length ?? 0) > 0
    && element.textContent.includes(text));
  return found.sort((a, b) => a.textContent.length - b.textContent.length)[0];
}

/* ------------------------------------------- E3U Main B right-panel DOM reads */

/** The right panel (`aside.panel`: 任务图、架构图、文件、命令、Diff and the pages they open). */
export function auxPanel(root: FakeElement): FakeElement | undefined {
  return findElement(root, (element) => element.tagName.toLowerCase() === 'aside' && hasClass(element, 'panel'));
}

/** A right-panel tab (`.pt-list button.nm[role=tab]`) by its exact name. */
export function auxTab(root: FakeElement, name: string): FakeElement | undefined {
  const list = findClass(root, 'pt-list');
  return list === undefined ? undefined : descendants(list).find((element) => element.getAttribute('role') === 'tab'
    && textOf(element) === name);
}

/** The file rows of the right panel's 文件 tree (a folder row carries `aria-expanded`). */
export function auxFileRows(root: FakeElement): FakeElement[] {
  const tree = findClass(root, 'ftree');
  return tree === undefined ? [] : descendants(tree).filter((element) => element.tagName.toLowerCase() === 'button');
}

/** The name a 文件 tree row carries (`.fname`); a row without the name reads as ''. */
export function auxRowName(row: FakeElement | undefined): string {
  return textOf(row === undefined ? undefined : findClass(row, 'fname'));
}

/**
 * Opens `path` in the right panel: the 文件 tab, its folders one click each, then
 * the file, until the file page's code lines are drawn. One implementation for
 * the Main rows that open `src/module.ts` (E3U main B, GAPB).
 */
export async function openAuxFile(page: BootedPage, log: PageLog, path: string): Promise<void> {
  click(auxTab(page.root, '文件')!);
  await waitFor(() => auxFileRows(page.root).length > 0);
  const parts = path.split('/');
  for (const folder of parts.slice(0, -1)) {
    const row = auxFileRows(page.root).find((element) => textOf(findClass(element, 'fname')) === folder);
    if (row === undefined) throw new Error(`E3N: the file tree has no ${folder} folder`);
    if (row.getAttribute('aria-expanded') !== 'true') click(row);
  }
  await waitFor(() => auxFileRows(page.root).some((element) => textOf(findClass(element, 'fname')) === parts.at(-1)));
  const file = auxFileRows(page.root).find((element) => textOf(findClass(element, 'fname')) === parts.at(-1));
  if (file === undefined) throw new Error(`E3N: the file tree has no ${path}`);
  click(file);
  await waitFor(() => {
    const code = findClass(page.root, 'fcode');
    return code !== undefined && descendants(code).some((element) => hasClass(element, 'fl-n'));
  });
  await quietPage(log);
}

/**
 * The name a comb square (`.cc`, the 树 view's 组合方格, S17) carries: the
 * prototype's `taskTip`/`archTip` accessible name is `<name>，<state…>`.
 */
function combName(element: FakeElement): string {
  const label = element.getAttribute('aria-label') ?? '';
  const cut = label.indexOf('，');
  return cut < 0 ? label : label.slice(0, cut);
}

const isComb = (element: FakeElement): boolean => element.tagName.toLowerCase() === 'button' && hasClass(element, 'cc');

/**
 * Every node name the right panel's tree draws (task or architecture), in
 * document order: the named rows' `.tr-name`, and the comb squares a closed
 * group hangs its children on (the 树 view draws a stage's tasks that way).
 */
export function treeNames(root: FakeElement): string[] {
  const panel = auxPanel(root);
  return panel === undefined ? [] : descendants(panel)
    .filter((element) => hasClass(element, 'tr-name') || isComb(element))
    .map((element) => (isComb(element) ? combName(element) : textOf(element)));
}

/** The tree button of `name`: a leaf `nb` or branch label `tr-lb` (both carry `.tr-name`), or a comb square `cc`. */
export function treeNode(root: FakeElement, name: string): FakeElement | undefined {
  const panel = auxPanel(root);
  return panel === undefined ? undefined : descendants(panel).find((element) => (element.tagName.toLowerCase() === 'button'
    && (hasClass(element, 'nb') || hasClass(element, 'tr-lb')) && textOf(findClass(element, 'tr-name')) === name)
    || (isComb(element) && combName(element) === name));
}

/** The file leaves the architecture tree draws (leaf `.nb` rows), sorted; module
 * branches use `.tr-lb`, and a closed group's rest hangs on comb squares. */
export function treeFileNames(root: FakeElement): string[] {
  const panel = auxPanel(root);
  if (panel === undefined) return [];
  return descendants(panel)
    .filter((element) => element.tagName.toLowerCase() === 'button' && hasClass(element, 'nb'))
    .map((element) => textOf(findClass(element, 'tr-name')))
    .sort();
}

/**
 * Waits for the tree to draw `name`, opening collapsed branch labels one click
 * at a time the way a person would (at most `clicks` labels). The tab's read
 * lands after its click, so this polls for `timeoutMs` in 25 ms turns of the
 * runner's clock (never `Date`: the S6A worlds fake it). Returns the button or
 * undefined.
 */
export async function revealTreeNode(root: FakeElement, name: string, clicks = 6, timeoutMs = 10_000):
  Promise<FakeElement | undefined> {
  let opened = 0;
  for (let turn = 0, count = Math.ceil(timeoutMs / 25); turn < count; turn += 1) {
    const found = treeNode(root, name);
    if (found !== undefined) return found;
    const panel = auxPanel(root);
    const closed = panel === undefined || opened >= clicks ? undefined : descendants(panel)
      .find((element) => hasClass(element, 'tr-lb') && element.getAttribute('aria-expanded') === 'false');
    if (closed !== undefined) {
      click(closed);
      opened += 1;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return treeNode(root, name);
}
