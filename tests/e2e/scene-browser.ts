/**
 * The built pages on a scene in a real browser (polish 121-178 rule 7: geometry is checked in Chromium on scene data).
 * Every request of the page is answered here: the page and its assets from `npm run build`'s output (the token written
 * into the page as the Host does), the Host's routes from the scene through `sceneHost`, the change stream left open
 * (the page stays connecting, as the board screenshots do), anything off the page's origin refused (web fonts).
 */
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { Browser, Page } from 'playwright';
import { BUILT_WORKBENCH } from '../web/helpers/real-host.js';
import { sceneHost, type Scene } from '../web/helpers/scene-host.js';

const ORIGIN = 'http://scene.test';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

/** `prefs`: this browser's own preferences (`workbench.*` in localStorage: 字号, the pane layout…) before the page loads. */
export async function openScene(browser: Browser, scene: Scene, path: string, viewport: { width: number; height: number },
  prefs: Readonly<Record<string, string>> = {}): Promise<Page> {
  const host = sceneHost(scene);
  const page = await browser.newPage({ viewport });
  await page.addInitScript((kept) => { for (const [key, value] of Object.entries(kept)) window.localStorage.setItem(key, value); }, prefs);
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== ORIGIN) { await route.abort(); return; }
    if (url.pathname === '/api/real/core/changes') return;
    if (url.pathname.startsWith('/api/real/')) {
      const answer = await host.fetch(url.href, { method: request.method(), headers: request.headers(), body: request.postData() ?? null });
      await route.fulfill({ status: answer.status, contentType: 'application/json', body: await answer.text() });
      return;
    }
    const file = url.pathname.startsWith('/workbench/assets/') ? url.pathname.slice('/workbench/'.length) : 'index.html';
    const body = await readFile(join(BUILT_WORKBENCH, file));
    await route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream',
      body: file === 'index.html' ? body.toString('utf8').replace('__PLATFORM_TOKEN__', host.token) : body });
  });
  await page.goto(ORIGIN + '/workbench' + path);
  return page;
}

/** The same scene with every answer's JSON text edited. */
const rewrite = (scene: Scene, edit: (json: string) => string): Scene => ({ reply: (route, input, body) => {
  const reply = scene.reply(route, input, body);
  return reply === undefined ? undefined : JSON.parse(edit(JSON.stringify(reply)));
} });
/* The pages name a Goal by the part before 完成标准 (`goalTitleOf`, polish.md R3), so the long part goes there. */
const NAME_TAIL = '把工作台的页头、外框和窗格之间的遮挡一起修好，标题很长时页头的每颗按钮都点得到，窄窗口没有整页横向滚动。';
const TAIL = '：' + NAME_TAIL.repeat(3) + '完成标准：- 标题很长时页头的每颗按钮都点得到 - 窄窗口没有整页横向滚动';
const LONG_ID = 'goal-confirm:goal.confirmDraft:' + '7cfcec0868c1201dfb9c8e222818468cbc41bbae093444761fc35d50d1a2fd40';

/** The same scene with every Goal's objective made long: a long name (`goalTitleOf` keeps it), then the whole 完成标准
 * (the G6 Goals carry it in the objective; the pages leave it out of the name). */
export const longTitles = (scene: Scene): Scene =>
  rewrite(scene, (json) => json.replace(/"objective":"((?:[^"\\]|\\.)*)"/g, (_all, text: string) => '"objective":"' + text + TAIL + '"'));

/** The same scene with every Goal's objective made this text (a long field of a chosen length: the node detail's 目标原文). */
export const withObjective = (scene: Scene, text: string): Scene =>
  rewrite(scene, (json) => json.replace(/"objective":"(?:[^"\\]|\\.)*"/g, () => '"objective":' + JSON.stringify(text)));

/** The same scene with a Task's title made long (45 characters, as long as the G6 Tasks' titles: review M5). */
export const LONG_TASK = '把执行链页头的标题和浅字的收缩顺序改对，任务名很长时轨迹和标准两颗按钮也都点得到';
export const longTask = (scene: Scene, title: string): Scene => rewrite(scene, (json) => json.replaceAll(title, LONG_TASK));

/** The 任务书 files named as the G6 ones are: one long file name with no space in it (review C1). */
const TASKBOOK = 'goal-g6-e05-mx0blvsw-27__plan-initial-candidate-3__stage-readme-and-tests__rev-2.md';
export const longTaskbook = (scene: Scene): Scene =>
  rewrite(scene, (json) => json.replaceAll('reports/任务书.md', 'reports/' + TASKBOOK).replace(/taskbooks\/scene-S\d\.md/g, 'taskbooks/' + TASKBOOK));

/** Every notice's summary ending in a long id with no break in it (a G6 queue notice names a whole Goal ref). */
export const longIds = (scene: Scene): Scene =>
  rewrite(scene, (json) => json.replace(/"summary":"((?:[^"\\]|\\.)*)"/g, (_all, text: string) => '"summary":"' + text + ' ' + LONG_ID + '"'));

/** The Decide queue with two rows to decide, then 请知悉 (as G6 iter's): a section head comes before the third row. */
export const twoDecisions = (scene: Scene): Scene => ({ reply: (route, input, body) => {
  const reply = scene.reply(route, input, body) as { value: { waitingAnswer: unknown[] } } | undefined;
  if (route !== 'decisions/queue' || reply === undefined) return reply;
  return { ...reply, value: { ...reply.value, waitingAnswer: reply.value.waitingAnswer.slice(0, 2) } };
} });

/** The architecture without a 业务 module (most projects; polish 121-178 M1): its workflow module moved out of src/business. */
export const withoutBusiness = (scene: Scene): Scene => rewrite(scene, (json) => json.replaceAll('src/business/', 'src/flows/'));

/** The centre head's controls and the pane area's top row whose centre is not the control itself (covered, or off screen
 * where the page cannot scroll: one column puts the pane area under the centre, a scroll away). A tab the strip lists
 * under …n is reached there (polish 121-178 rule 4), not counted. */
export const blockedControls = (page: Page) => page.evaluate(() => {
  const scrolls = document.documentElement.scrollHeight > window.innerHeight;
  const panel = document.querySelector('aside.panel');
  const top = panel === null ? 0 : panel.getBoundingClientRect().top + 52;
  const controls = [...document.querySelectorAll('.main .head :is(button, a)'),
    ...(panel === null ? [] : [...panel.querySelectorAll('button, a')].filter((el) => el.getBoundingClientRect().bottom <= top
      && el.closest('[data-hidden="true"]') === null))];
  return controls.flatMap((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || (scrolls && r.top >= window.innerHeight)) return [];
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at !== null && (at === el || el.contains(at)) ? []
      : [(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 12) + ' → ' + (at === null ? 'off screen' : at.className)];
  });
});
