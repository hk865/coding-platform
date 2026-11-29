/**
 * R6.1a HTTP/static shell for the local workbench.
 *
 * The server owns ONLY transport concerns: it binds the fixed local Host and
 * same-origin boundary, checks the temporary instance token, enforces the JSON
 * and request-size boundary, derives a real `AbortSignal` from the socket, and
 * forwards the parsed payload to `core-routes.ts`. It never touches the
 * RecordStore or a domain service directly.
 *
 * Task E adds one long-lived GET transport endpoint beside bootstrap: the
 * change-notification stream. It keeps the same token and same-origin boundary,
 * writes only the `ChangeFeed` notices as `text/event-stream`, and ends every
 * open stream before the listener closes.
 *
 * The new workbench (frontend-2026-11, foundation §4.2): `/workbench/` and every page route of
 * `WORKBENCH_PAGES` answer the Vite `index.html` with the token substituted; `/workbench/assets/*` serves only
 * the files the Vite manifest lists, cached as immutable. The frozen boards stay on their closed name list
 * until the switch.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { CoreRouteSuffix } from './core-http-types.js';
import {
  BOOTSTRAP_SUFFIX,
  CHANGES_SUFFIX,
  CORE_API_PREFIX,
  LAST_EVENT_ID_HEADER,
  type CoreScope,
  PLATFORM_TOKEN_HEADER,
  PLATFORM_TOKEN_PLACEHOLDER,
  WORKBENCH_PATH,
  type BootstrapResponse,
} from './core-http-types.js';
import { SETTINGS_API_PREFIX, type HostSettingsPort } from './host-settings-types.js';
import { isSettingsRoute } from './host-settings.js';
import type { HostActor } from './core-call-context.js';
import { createHostCoreCallContext } from './core-call-context.js';
import {
  CORE_ROUTE_SPECS,
  CoreRouteRejectionError,
  dispatchCoreRoute,
  parseChangeStreamResume,
  parseCoreRouteRequest,
  type CoreRouteBindings,
} from './core-routes.js';
import type { ChangeFeed, ChangeFeedEvent } from './change-feed.js';
import { PLATFORM_TOKEN_META_NAME, WORKBENCH_PAGES } from '../contracts/host-http.js';

const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
/** Heartbeat comment period of an idle change stream. */
const DEFAULT_CHANGES_HEARTBEAT_MS = 15_000;
/** One stream per visible page. The loopback listener is plain HTTP/1.1, and a
 * browser allows 6 connections per host for ALL tabs and windows of a profile
 * together, so the ceiling keeps at least 2 of them free for ordinary requests;
 * a further page gets 429 and keeps the old polling while it retries. */
const DEFAULT_MAX_CHANGE_STREAMS = 4;
/** A stream whose client stops reading is ended; the page resumes it with
 * `Last-Event-ID`. */
const DEFAULT_MAX_CHANGE_STREAM_BACKLOG_BYTES = 64 * 1024;
/** After `end()` a stream that cannot flush is destroyed so close never hangs. */
const CHANGE_STREAM_END_GRACE_MS = 1_000;

/** The only static asset names the workbench publishes. A path outside this
 * closed set is a 404, so no directory traversal is expressible. */
const STATIC_CONTENT_TYPES: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'ArchOverview.dc.html': 'text/html; charset=utf-8',
  'Chain.dc.html': 'text/html; charset=utf-8',
  'Decide.dc.html': 'text/html; charset=utf-8',
  'Done.dc.html': 'text/html; charset=utf-8',
  'Goals.dc.html': 'text/html; charset=utf-8',
  'Main.dc.html': 'text/html; charset=utf-8',
  'Member.dc.html': 'text/html; charset=utf-8',
  'Phone.dc.html': 'text/html; charset=utf-8',
  'Plan.dc.html': 'text/html; charset=utf-8',
  'Settings.dc.html': 'text/html; charset=utf-8',
  'TaskMap.dc.html': 'text/html; charset=utf-8',
  'kit.css': 'text/css; charset=utf-8',
  'support.js': 'text/javascript; charset=utf-8',
};

/** The page routes of the new workbench; each answers the token page `index.html`. */
const WEB_ROUTES: ReadonlySet<string> = new Set(WORKBENCH_PAGES.map((page) => page.route));
/** The Vite build's asset folder; only the names its manifest lists are served from it. */
const WEB_ASSET_DIR = 'assets/';
/** The new workbench's asset types by extension; another extension is never served. */
const WEB_ASSET_CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

type ViteManifestChunk = { file: string; css?: string[]; assets?: string[] };

/** Every file a Vite manifest names (each chunk's `file`, `css[]`, `assets[]`) plus the source map beside each
 * script and style sheet. The manifest file itself is not in the set. */
function webAssetNamesOf(manifestText: string): ReadonlySet<string> {
  const names = new Set<string>();
  for (const chunk of Object.values(JSON.parse(manifestText) as Record<string, ViteManifestChunk>)) {
    for (const name of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) {
      names.add(name);
      if (name.endsWith('.js') || name.endsWith('.css')) names.add(`${name}.map`);
    }
  }
  return names;
}

export type WorkbenchAddress = { host: string; port: number; url: string };

export type WorkbenchServerOptions = {
  /** One random per-Host-instance temporary bearer token. */
  token: string;
  /** The route bindings of one project, taken after the scope check; null when that project's store is not
   * available, which is answered `unavailable` (no runtime is made here). */
  bindings: (projectId: string) => CoreRouteBindings | null;
  actor: HostActor;
  /** Trusted LIVE projection; never built by scanning the ledger. It is a
   * function so a newly opened scope is visible without restarting the Host. */
  bootstrap: () => BootstrapResponse;
  /** Trusted Host-local settings port. Absence keeps every settings route an
   * explicit `unsupported` gap; the transport boundary is unchanged. */
  settings?: HostSettingsPort;
  /** The live trusted scope predicate; a request scope outside it is forbidden. */
  allowsScope: (scope: CoreScope) => boolean;
  host?: string;
  publicDir?: string;
  maxBodyBytes?: number;
  /** Task E change feed. Absence keeps the stream an explicit `unsupported` gap. */
  changes?: ChangeFeed;
  /** Heartbeat period of the change stream (tests shorten it). */
  changesHeartbeatMs?: number;
  /** Concurrent change-stream ceiling; one more is answered 429 `capacity`. */
  maxChangeStreams?: number;
  /** Unsent bytes a change stream may queue before it is ended (tests shrink it). */
  maxChangeStreamBacklogBytes?: number;
};

export type WorkbenchServer = {
  listen(port?: number): Promise<WorkbenchAddress>;
  close(): Promise<void>;
  readonly address: WorkbenchAddress | null;
};

class BodyTooLargeError extends Error {}
class BodyParseError extends Error {}

const defaultPublicDir = (): string => fileURLToPath(new URL('./public/workbench/', import.meta.url));

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  response.end(body);
}

/** One SSE frame. `data` is a single JSON line, so it never needs splitting. */
function sseFrame(event: ChangeFeedEvent): string {
  const id = event.id === null ? '' : `id: ${event.id}\n`;
  return `event: ${event.name}\n${id}data: ${JSON.stringify(event.data)}\n\n`;
}

function sendText(response: ServerResponse, status: number, contentType: string, body: string, cache: string): void {
  response.writeHead(status, {
    'content-type': contentType,
    'content-length': Buffer.byteLength(body),
    'cache-control': cache,
  });
  response.end(body);
}

/** `Host` must address the exact loopback boundary this instance listens on. */
function hostHeaderMatches(hostHeader: string | undefined, host: string, port: number): boolean {
  if (!hostHeader) return false;
  let parsed: URL;
  try { parsed = new URL(`http://${hostHeader}`); } catch { return false; }
  const name = parsed.hostname;
  const loopback = name === host || name === 'localhost' || name === '127.0.0.1' || name === '[::1]' || name === '::1';
  if (!loopback) return false;
  return parsed.port === String(port);
}

/** A present `Origin` must be same-origin; the page never enables cross-origin reads. */
function originAllowed(origin: string | undefined, host: string, port: number): boolean {
  if (origin === undefined) return true;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return false; }
  return parsed.protocol === 'http:' && hostHeaderMatches(parsed.host, host, port);
}

function statusForCode(code: string): number {
  switch (code) {
    case 'invalid': return 400;
    case 'forbidden': return 403;
    case 'not_found': return 404;
    case 'revision_conflict':
    case 'idempotency_conflict':
    case 'dependency_blocked':
    case 'cycle':
    case 'busy':
    case 'source_stale':
    case 'incomplete': return 409;
    case 'capacity': return 429;
    case 'unsupported': return 501;
    case 'unavailable': return 503;
    case 'cancelled': return 408;
    default: return 400;
  }
}

async function readJsonBody(request: IncomingMessage, maxBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  return await new Promise<unknown>((resolvePromise, reject) => {
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) { reject(new BodyTooLargeError('request body exceeds the Host limit')); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      try { resolvePromise(JSON.parse(text)); } catch { reject(new BodyParseError('request body is not valid JSON')); }
    });
    request.on('error', reject);
  });
}

export function createWorkbenchServer(options: WorkbenchServerOptions): WorkbenchServer {
  const host = options.host ?? '127.0.0.1';
  const publicDir = options.publicDir ?? defaultPublicDir();
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const changesHeartbeatMs = options.changesHeartbeatMs ?? DEFAULT_CHANGES_HEARTBEAT_MS;
  const maxChangeStreams = options.maxChangeStreams ?? DEFAULT_MAX_CHANGE_STREAMS;
  const maxChangeStreamBacklogBytes = options.maxChangeStreamBacklogBytes ?? DEFAULT_MAX_CHANGE_STREAM_BACKLOG_BYTES;
  const inFlight = new Set<Promise<void>>();
  /** The `end` of every open change stream; `close()` ends them first. */
  const changeStreams = new Set<() => void>();
  let boundPort = 0;
  let closing: Promise<void> | undefined;

  async function serveIndex(response: ServerResponse): Promise<void> {
    let html: string;
    try { html = await readFile(`${publicDir}/index.html`, 'utf8'); }
    catch { sendJson(response, 503, { status: 'rejected', code: 'unavailable', reason: 'workbench static build is missing' }); return; }
    const withToken = html.split(PLATFORM_TOKEN_PLACEHOLDER).join(options.token);
    sendText(response, 200, STATIC_CONTENT_TYPES['index.html']!, withToken, 'no-store');
  }

  /** The manifest is read once per server (the Host serves a fixed `dist/`; a rebuild restarts it). A missing
   * or unreadable manifest is an empty set: every asset is a 404 and `index.html` is still served. */
  let webAssets: Promise<ReadonlySet<string>> | undefined;
  function loadWebAssets(): Promise<ReadonlySet<string>> {
    webAssets ??= readFile(`${publicDir}/.vite/manifest.json`, 'utf8').then(webAssetNamesOf).catch(() => new Set<string>());
    return webAssets;
  }

  async function serveWebAsset(name: string, response: ServerResponse): Promise<void> {
    const contentType = WEB_ASSET_CONTENT_TYPES[name.slice(name.lastIndexOf('.'))];
    if (contentType === undefined || !(await loadWebAssets()).has(name)) { sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'unknown workbench asset' }); return; }
    let body: Buffer;
    try { body = await readFile(`${publicDir}/${name}`); }
    catch { sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'workbench asset is missing' }); return; }
    // The names carry a content hash, so a cached copy never goes stale.
    response.writeHead(200, { 'content-type': contentType, 'content-length': body.byteLength, 'cache-control': 'public, max-age=31536000, immutable' });
    response.end(body);
  }

  async function serveStatic(name: string, response: ServerResponse): Promise<void> {
    const contentType = STATIC_CONTENT_TYPES[name];
    if (contentType === undefined || name === 'index.html') { sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'unknown workbench asset' }); return; }
    try {
      const body = await readFile(`${publicDir}/${name}`);
      const text = body.toString('utf8');
      // E3-2 ruling item 4: only a served board HTML gets the token meta and
      // `no-store`; every other asset is unchanged. The token is never written
      // back to the file or into the build.
      if (name.endsWith('.dc.html')) {
        const meta = `<meta name="${PLATFORM_TOKEN_META_NAME}" content="${options.token}">`;
        const headEnd = text.indexOf('</head>');
        sendText(response, 200, contentType, `${text.slice(0, headEnd)}${meta}${text.slice(headEnd)}`, 'no-store');
      } else sendText(response, 200, contentType, text, 'no-cache');
    } catch {
      sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'workbench asset is missing' });
    }
  }

  function handleToken(request: IncomingMessage): boolean {
    return request.headers[PLATFORM_TOKEN_HEADER] === options.token;
  }

  async function handleCore(suffix: string, request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    if (!(suffix in CORE_ROUTE_SPECS)) return false;
    if (!handleToken(request)) { sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'the local platform token is missing or stale' }); return true; }
    const controller = new AbortController();
    response.on('close', () => { if (!response.writableEnded) controller.abort(); });
    request.setTimeout(120_000, () => controller.abort());
    let raw: unknown;
    try { raw = await readJsonBody(request, maxBodyBytes); }
    catch (error) {
      if (error instanceof BodyTooLargeError) sendJson(response, 413, { status: 'rejected', code: 'capacity', reason: error.message });
      else sendJson(response, 400, { status: 'rejected', code: 'invalid', reason: error instanceof Error ? error.message : 'invalid request body' });
      return true;
    }
    if (controller.signal.aborted) { sendJson(response, 408, { status: 'rejected', code: 'cancelled', reason: 'the client cancelled the request' }); return true; }
    const parsed = parseCoreRouteRequest(suffix as CoreRouteSuffix, raw);
    try {
      if (!parsed.ok) throw new CoreRouteRejectionError(parsed.rejection);
      if (!options.allowsScope(parsed.scope)) {
        throw new CoreRouteRejectionError({
          status: 'rejected', code: 'forbidden',
          reason: 'the requested scope is not part of the trusted Host configuration',
        });
      }
      const bindings = options.bindings(parsed.scope.projectId);
      if (bindings === null) {
        throw new CoreRouteRejectionError({
          status: 'rejected', code: 'unavailable', reason: 'the project store is not available',
        });
      }
      const ctx = createHostCoreCallContext({ scope: parsed.scope, actor: options.actor, signal: controller.signal });
      const result = await dispatchCoreRoute(bindings, suffix as CoreRouteSuffix, ctx, parsed);
      sendJson(response, 200, result);
    } catch (error) {
      if (error instanceof CoreRouteRejectionError) sendJson(response, statusForCode(error.rejection.code), error.rejection);
      else sendJson(response, 500, { status: 'rejected', code: 'unavailable', reason: 'the Host failed to execute the route' });
    }
    return true;
  }

  /** The bootstrap plus, with a change feed, the feed head read FIRST: every
   * read the page makes after this reply is at least this new, so a stream
   * whose `ready` names a newer head proves a commit landed while it loaded. */
  function bootstrapReply(): BootstrapResponse {
    const changesHead = options.changes?.head();
    const body = options.bootstrap();
    return changesHead === undefined ? body : { ...body, changesHead };
  }

  /**
   * Task E change stream. The response stays open and carries only change
   * notices: `ready`/`change`/`reset` events plus a heartbeat comment. The
   * handler promise settles when the response closes (client gone, write
   * backlog, or Host shutdown), so it stays in `inFlight` until then.
   */
  async function serveChanges(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const feed = options.changes;
    if (feed === undefined) {
      sendJson(response, statusForCode('unsupported'), { status: 'rejected', code: 'unsupported', reason: 'the Host publishes no change stream' });
      return;
    }
    if (changeStreams.size >= maxChangeStreams) {
      sendJson(response, statusForCode('capacity'), { status: 'rejected', code: 'capacity', reason: 'too many open change streams' });
      return;
    }
    const resume = parseChangeStreamResume(request.headers[LAST_EVENT_ID_HEADER]);
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      // `end()` then releases the socket, so a Host close never waits on keep-alive.
      connection: 'close',
    });
    response.flushHeaders();
    request.socket.setNoDelay(true);
    request.socket.setTimeout(0);
    const closed = new Promise<void>(resolvePromise => { response.once('close', () => resolvePromise()); });
    let ended = false;
    let grace: ReturnType<typeof setTimeout> | undefined;
    const end = (): void => {
      if (ended) return;
      ended = true;
      response.end();
      grace = setTimeout(() => response.destroy(), CHANGE_STREAM_END_GRACE_MS);
      grace.unref();
    };
    const write = (frame: string): void => {
      if (ended || response.destroyed) return;
      response.write(frame);
      if (response.writableLength > maxChangeStreamBacklogBytes) end();
    };
    const subscription = feed.open(resume, event => write(sseFrame(event)));
    const heartbeat = setInterval(() => write(': hb\n\n'), changesHeartbeatMs);
    heartbeat.unref();
    changeStreams.add(end);
    try {
      if (response.destroyed) return;
      for (const event of subscription.opening) write(sseFrame(event));
      await closed;
    } finally {
      clearInterval(heartbeat);
      if (grace !== undefined) clearTimeout(grace);
      subscription.close();
      changeStreams.delete(end);
    }
  }

  /**
   * Every settings suffix is POST with the corresponding DTO input as the JSON
   * body. The transport keeps the same token/same-origin boundary as the core
   * routes and never lets a settings request reach a domain owner directly: an
   * absent port is an explicit `unsupported` gap and a port failure is a bounded
   * `unavailable` response. A body that cannot be parsed is `invalid`; on the
   * prompt-pack routes it also carries the `problems` contract they use for a
   * broken body.
   */
  async function handleSettings(suffix: string, request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    if (!isSettingsRoute(suffix)) return false;
    if (!handleToken(request)) { sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'the local platform token is missing or stale' }); return true; }
    const controller = new AbortController();
    response.on('close', () => { if (!response.writableEnded) controller.abort(); });
    request.setTimeout(120_000, () => controller.abort());
    let raw: unknown;
    try { raw = await readJsonBody(request, maxBodyBytes); }
    catch (error) {
      if (error instanceof BodyTooLargeError) sendJson(response, 413, { status: 'rejected', code: 'capacity', reason: error.message });
      else {
        const reason = error instanceof Error ? error.message : 'invalid request body';
        if (suffix.startsWith('prompts/')) {
          sendJson(response, 400, { status: 'rejected', code: 'invalid', reason,
            problems: [{ packId: '', templateId: null, kind: 'json_problem', reason }] });
        } else {
          sendJson(response, 400, { status: 'rejected', code: 'invalid', reason });
        }
      }
      return true;
    }
    if (controller.signal.aborted) { sendJson(response, 408, { status: 'rejected', code: 'cancelled', reason: 'the client cancelled the request' }); return true; }
    if (options.settings === undefined) {
      sendJson(response, statusForCode('unsupported'), { status: 'rejected', code: 'unsupported', reason: 'the Host has no settings configuration' });
      return true;
    }
    try {
      const result = await options.settings.call(suffix, raw as never);
      if (result.status === 'ready') sendJson(response, 200, result);
      else sendJson(response, statusForCode(result.code), result);
    } catch {
      sendJson(response, 500, { status: 'rejected', code: 'unavailable', reason: 'the Host failed to execute the settings route' });
    }
    return true;
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (closing !== undefined) { sendJson(response, 503, { status: 'rejected', code: 'unavailable', reason: 'the workbench Host is closing' }); return; }
    if (!hostHeaderMatches(request.headers.host, host, boundPort)) {
      sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'the request Host does not match this workbench listener' });
      return;
    }
    if (!originAllowed(request.headers.origin, host, boundPort)) {
      sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'cross-origin workbench reads are not enabled' });
      return;
    }
    const url = new URL(request.url ?? '/', `http://${host}:${boundPort}`);
    const pathname = url.pathname;
    const method = request.method ?? 'GET';
    if (pathname === '/workbench' || pathname === WORKBENCH_PATH) {
      if (method !== 'GET' && method !== 'HEAD') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use GET for the workbench page' }); return; }
      await serveIndex(response);
      return;
    }
    if (pathname.startsWith(WORKBENCH_PATH)) {
      const asset = pathname.slice(WORKBENCH_PATH.length);
      const webAsset = asset.startsWith(WEB_ASSET_DIR);
      if (asset.length === 0 || (!webAsset && asset.includes('/'))) { sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'unknown workbench asset' }); return; }
      if (method !== 'GET' && method !== 'HEAD') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use GET for static assets' }); return; }
      if (webAsset) await serveWebAsset(asset, response);
      else if (WEB_ROUTES.has(asset)) await serveIndex(response);
      else await serveStatic(asset, response);
      return;
    }
    if (pathname === `${CORE_API_PREFIX}${BOOTSTRAP_SUFFIX}`) {
      if (method !== 'GET') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use GET for bootstrap' }); return; }
      if (!handleToken(request)) { sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'the local platform token is missing or stale' }); return; }
      sendJson(response, 200, bootstrapReply());
      return;
    }
    if (pathname === `${CORE_API_PREFIX}${CHANGES_SUFFIX}`) {
      if (method !== 'GET') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use GET for the change stream' }); return; }
      if (!handleToken(request)) { sendJson(response, 403, { status: 'rejected', code: 'forbidden', reason: 'the local platform token is missing or stale' }); return; }
      await serveChanges(request, response);
      return;
    }
    if (pathname.startsWith(SETTINGS_API_PREFIX)) {
      if (method !== 'POST') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use POST for settings routes' }); return; }
      const suffix = pathname.slice(SETTINGS_API_PREFIX.length);
      if (await handleSettings(suffix, request, response)) return;
      sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: `unpublished settings route ${suffix}` });
      return;
    }
    if (pathname.startsWith(CORE_API_PREFIX)) {
      if (method !== 'POST') { sendJson(response, 405, { status: 'rejected', code: 'invalid', reason: 'use POST for core routes' }); return; }
      const suffix = pathname.slice(CORE_API_PREFIX.length);
      if (await handleCore(suffix, request, response)) return;
      sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: `unpublished core route ${suffix}` });
      return;
    }
    sendJson(response, 404, { status: 'rejected', code: 'not_found', reason: 'unknown workbench path' });
  }

  const server: Server = createServer((request, response) => {
    const run = handle(request, response).catch(() => {
      if (!response.writableEnded) sendJson(response, 500, { status: 'rejected', code: 'unavailable', reason: 'the Host failed to handle the request' });
    }).finally(() => { inFlight.delete(run); });
    inFlight.add(run);
  });
  let bound: WorkbenchAddress | null = null;

  return {
    get address(): WorkbenchAddress | null { return bound; },
    listen(port = 0): Promise<WorkbenchAddress> {
      return new Promise<WorkbenchAddress>((resolvePromise, reject) => {
        const onError = (error: Error) => reject(error);
        server.once('error', onError);
        server.listen(port, host, () => {
          server.removeListener('error', onError);
          const address = server.address();
          boundPort = typeof address === 'object' && address !== null ? address.port : port;
          bound = { host, port: boundPort, url: `http://${host}:${boundPort}${WORKBENCH_PATH}` };
          resolvePromise(bound);
        });
      });
    },
    close(): Promise<void> {
      closing ??= (async () => {
        // A change stream never ends by itself: end every open one first so the
        // listener can close and the stream handlers leave `inFlight`.
        for (const end of [...changeStreams]) end();
        await new Promise<void>((resolvePromise) => {
          server.close(() => resolvePromise());
          server.closeIdleConnections?.();
        });
        await Promise.allSettled([...inFlight]);
      })();
      return closing;
    },
  };
}
