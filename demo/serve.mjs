// The complex demo, long-running: the REAL static server (dist/app/server.js createWorkbenchServer, platform token
// 'scene' written into the page meta as usual) behind a small front server that answers /api/real/** from
// complex.scene.mjs. Run from the WSL tree root (serve.sh does): node <this folder>/serve.mjs
// Env: PORT (default 3232), HOST (default 127.0.0.1), DEMO_NOW, DEMO_TREE (see complex.scene.mjs).
// The change stream is answered 200 and held open with no frames (connected, nothing ever changes); writes are refused.
import { createServer, request as httpRequest } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT || 3232);
const HOST = process.env.HOST || '127.0.0.1';
const dist = (file) => import(pathToFileURL(resolve('dist', file)).href);
const { createWorkbenchServer } = await dist('app/server.js');
const { scene } = await import(new URL('./complex.scene.mjs', import.meta.url).href);
const stamp = () => new Date().toISOString();
const log = (text) => console.log(stamp() + ' ' + text);

const inner = createWorkbenchServer({
  token: 'scene', bindings: () => null, actor: { kind: 'system', id: 'demo-complex' },
  bootstrap: () => scene.reply('bootstrap'), allowsScope: () => true,
  publicDir: resolve('dist/app/public/workbench'),
});
const innerUrl = new URL((await inner.listen(0)).url);
const streams = new Set();
let served = 0;

const outer = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const api = /^\/api\/real\/(core|settings)\/(.+)$/.exec(url.pathname);
  if (api !== null) {
    const route = api[1] === 'settings' ? `settings/${api[2]}` : api[2];
    if (route === 'changes') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.flushHeaders();
      streams.add(res);
      req.on('close', () => streams.delete(res));
      return;
    }
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch { body = {}; }
    const input = api[1] === 'settings' ? body : body.input;
    let answer;
    try {
      answer = route === 'bootstrap' ? scene.reply('bootstrap') : scene.reply(route, input, body);
    } catch (error) {
      log(`ERROR ${route}: ${String(error?.stack ?? error).slice(0, 600)}`);
      answer = { status: 'rejected', code: 'unavailable', reason: 'the demo scene failed: ' + String(error).slice(0, 200) };
    }
    served += 1;
    if (answer === undefined) log(`404 ${route} ${JSON.stringify(input ?? null).slice(0, 160)}`);
    else if (answer?.status === 'rejected') log(`rejected ${route} ${answer.code}`);
    res.writeHead(answer === undefined ? 404 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer ?? { status: 'rejected', code: 'not_found', reason: 'no scene answer' }));
    return;
  }
  const headers = { ...req.headers, host: innerUrl.host };
  delete headers.origin;
  const proxied = httpRequest({ host: innerUrl.hostname, port: innerUrl.port, method: req.method, path: req.url, headers }, (answer) => {
    if ((answer.statusCode ?? 0) >= 400) log(`static ${url.pathname} -> ${answer.statusCode}`);
    res.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(res);
  });
  proxied.on('error', (error) => { res.writeHead(502); res.end(String(error)); });
  req.pipe(proxied);
});
outer.requestTimeout = 0;
await new Promise((ok, fail) => { outer.once('error', fail); outer.listen(PORT, HOST, ok); });
const s = scene.world.summary;
log(`demo-complex on http://${HOST}:${PORT}/workbench/tasks?goal=scene-goal  (pid ${process.pid}, now=${scene.now})`);
log(`tasks ${s.tasks}, stages ${s.stages}, dependencies ${s.edges}, bars ${s.bars}+${s.queries} queries, lines ${s.lines}; `
  + `modules ${scene.arch.stats.modules}, module edges ${scene.arch.stats.moduleEdges}, files ${scene.arch.stats.files}`);

const stop = async (signal) => {
  log(`stopping on ${signal} after ${served} answers`);
  for (const res of streams) res.end();
  outer.close();
  await inner.close();
  process.exit(0);
};
process.on('SIGTERM', () => { void stop('SIGTERM'); });
process.on('SIGINT', () => { void stop('SIGINT'); });
