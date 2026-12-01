/**
 * The change stream on a real Host and a real browser (fe2e2; fe2cut §3 rows 10 and 23, the deleted E33-real-page and
 * E3N-2 page rows, `git show 9af8b97c:tests/ui/E33-real-page.test.ts`): `npm run build`'s output served by the E3N world
 * (W3, SQLite, so the Host can restart on the same store), Chromium on a fixed address in front of it (a restarted Host
 * listens on a new port; the browser keeps its address, as with a Host restarted on its configured port).
 *  ① a write made outside the page shows up without a reload, through the one stream of the tab;
 *  ② moving to another page inside the app opens no second stream;
 *  ③ after a Host restart the page takes the new token from `/workbench/` and comes back by itself;
 *  ④ with the Host's stream seats full the page says so and still rereads everything every 15 s (row 10, task map).
 */
import { createServer, request as forward, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { s6aCardsWorkspace } from '../helpers/S6A-cards-fixture.js';
import { S6A_SCOPE, S6A_WORK_ROLE } from '../helpers/S6A-request-fixture.js';
import { adoptS6BPlan, governS6B } from '../helpers/S6B1-fixture.js';
import { openRealHost, type RealHost } from '../web/helpers/real-host.js';

const CHANGES = '/api/real/core/changes';
const TOO_MANY_PAGES = '这台主机同时打开的页面太多，这一页暂时不自动更新；关掉别的页签后会自己接上。';

/** A fixed address in front of the world's current Host; `Host`/`Origin` are rewritten to the Host's own, as a browser
 *  on that address would send them. While the Host is down the address answers 502. */
async function openFront(target: () => string): Promise<{ base: string; close(): Promise<void> }> {
  const server = createServer((request, response) => {
    let to: URL;
    try { to = new URL(target()); } catch { response.writeHead(502).end(); return; }
    const headers: IncomingHttpHeaders = { ...request.headers, host: to.host };
    if (headers.origin !== undefined) headers.origin = to.origin;
    const out = forward({ host: to.hostname, port: to.port, path: request.url, method: request.method, headers }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    });
    out.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
    request.pipe(out);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }) };
}

type Watched = { page: Page; streams: string[]; loads: number[]; problems: string[] };

async function watch(browser: Browser): Promise<Watched> {
  const page = await browser.newPage();
  const watched: Watched = { page, streams: [], loads: [0], problems: [] };
  page.on('request', (request) => { if (new URL(request.url()).pathname === CHANGES) watched.streams.push(request.headers()['x-platform-token'] ?? ''); });
  page.on('load', () => { watched.loads[0]! += 1; });
  page.on('pageerror', (error) => watched.problems.push(`pageerror: ${error.message}`));
  return watched;
}

const until = async (what: string, check: () => boolean | Promise<boolean>, timeoutMs = 20_000): Promise<void> => {
  for (const start = performance.now(); performance.now() - start < timeoutMs;) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`fe2e2: ${what} did not happen within ${timeoutMs} ms`);
};

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch(process.env['FE2_CHROMIUM'] === undefined ? {} : { executablePath: process.env['FE2_CHROMIUM'] });
});
afterAll(async () => { await browser?.close(); });

describe('one tab, one stream, on a real Host', () => {
  let host: RealHost;
  let front: { base: string; close(): Promise<void> };
  beforeAll(async () => {
    host = await openRealHost({ built: true, backend: 'sqlite' });
    front = await openFront(() => host.opened.world.base);
  });
  afterAll(async () => { await front?.close(); await host?.close(); });

  it('#23 ①② a Goal made outside shows up by itself through the tab’s one stream; another page of the app opens none', async () => {
    const tab = await watch(browser);
    const world = host.opened.world;
    await tab.page.goto(`${front.base}/workbench/goals?goal=${world.goals.first.goalId}`);
    await tab.page.getByRole('list', { name: '目标，按顺序排列' }).getByRole('listitem').first().waitFor();
    await until('the stream opening', () => tab.streams.length === 1);
    await s6aCardsWorkspace(world, S6A_SCOPE).createGoal('fe2e2-outside', 'fe2e2 外部新建的目标');
    /* 具名改坏: 页面不接变化流或收到通知不重读；不刷新就看不到新目标，本行超时。 */
    await tab.page.getByText('fe2e2 外部新建的目标').first().waitFor({ timeout: 15_000 });
    /* Back to the workbench through the app's own link: the same runtime, the same stream. */
    await tab.page.getByRole('link', { name: /返回工作台/ }).first().click();
    await tab.page.waitForURL(/\/workbench\/main\?goal=/);
    await tab.page.getByRole('navigation', { name: '项目、目标与工作线' }).waitFor();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    /* 具名改坏: 每个页面自己开一条 changes；换页后这里数到 2。 */
    expect(tab.streams).toEqual([world.token]);
    expect(tab.loads[0]).toBe(1);
    expect(tab.problems).toEqual([]);
    await tab.page.close();
  });

  it('#23 ③/#10 after a Host restart the page reads the new token and comes back without a reload', async () => {
    const tab = await watch(browser);
    const world = host.opened.world;
    await tab.page.goto(`${front.base}/workbench/goals?goal=${world.goals.first.goalId}`);
    await tab.page.getByRole('list', { name: '目标，按顺序排列' }).getByRole('listitem').first().waitFor();
    await until('the stream opening', () => tab.streams.length === 1);
    const before = world.token;
    await world.reopen();
    const after = world.token;
    expect(after).not.toBe(before);
    await s6aCardsWorkspace(world, S6A_SCOPE).createGoal('fe2e2-after-restart', 'fe2e2 重启后新建的目标');
    /* 具名改坏: 403 后不从 /workbench/ 重取令牌（或取到了不重发）；页面一直断着，本行超时。 */
    await tab.page.getByText('fe2e2 重启后新建的目标').first().waitFor({ timeout: 20_000 });
    expect(tab.streams.at(-1)).toBe(after);
    expect(tab.loads[0]).toBe(1);
    expect(await tab.page.locator('#root').innerText()).not.toContain('没有连上 Host');
    expect(tab.problems).toEqual([]);
    await tab.page.close();
  });
});

describe('the stream seats full, on a real Host', () => {
  let host: RealHost;
  beforeAll(async () => { host = await openRealHost({ built: true }); });
  afterAll(async () => { await host?.close(); });

  it('#10 the task map says it does not update by itself and still rereads everything every 15 s', async () => {
    const world = host.opened.world;
    const ws = s6aCardsWorkspace(world, S6A_SCOPE);
    await governS6B(world, ws, world.goals);
    /* Four other pages hold the Host's four stream seats (`DEFAULT_MAX_CHANGE_STREAMS`, src/app/server.ts:58). */
    const seats = new AbortController();
    const held = await Promise.all([1, 2, 3, 4].map(() => fetch(new URL(CHANGES, host.base), {
      headers: { 'x-platform-token': world.token }, signal: seats.signal })));
    expect(held.map((answer) => answer.status)).toEqual([200, 200, 200, 200]);
    const tab = await watch(browser);
    try {
      await tab.page.goto(`${host.base}/workbench/tasks?goal=${world.goals.first.goalId}`);
      await tab.page.getByText(TOO_MANY_PAGES).first().waitFor({ timeout: 15_000 });
      await tab.page.getByText('这个目标还没有采用的计划。').first().waitFor();
      await adoptS6BPlan(ws, world.goals.first, { label: 'fe2e2-429', taskIds: ['fe2e2-429-work'], role: S6A_WORK_ROLE.templateId });
      /* 具名改坏: 被 429 拒后既不重连成功也不定时全读；计划一直不出现，本行超时。 */
      await tab.page.locator('.dg-node').first().waitFor({ timeout: 25_000 });
      expect(tab.loads[0]).toBe(1);
      expect(tab.problems).toEqual([]);
    } finally {
      seats.abort();
      await tab.page.close();
    }
  }, 120_000);
});
