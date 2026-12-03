/**
 * The Decide page on the Decide board scene (`tests/web/scenes/Decide.scene.mjs`): Goals 1 S6A goal one / 2 S6A goal
 * two; 10 waiting cards (four stop cards on ag2b-work, a structural proposal, a node review, two candidates, a Goal
 * interruption, a conflict), five notices (three automatic reworks, two knowledge notices); the executor line on
 * ag2b-work. The scene keeps what writes moved in module state, so every test imports a fresh copy. `extra` answers
 * the routes the scene does not (the page's other writes), and may override any reply.
 */
import { screen, within } from '@testing-library/react';

import { renderRoute } from '../helpers/render.js';
import { sceneHost, type Scene } from '../helpers/scene-host.js';

let fresh = 0;
export type Extra = Readonly<Record<string, (input: any, reply: unknown) => unknown>>;

export async function openDecide(path = '/decide', extra: Extra = {}, mode?: string) {
  fresh += 1;
  if (mode === undefined) delete process.env.SCENE_MODE; else process.env.SCENE_MODE = mode;
  const { scene } = await import(/* @vite-ignore */ '../scenes/Decide.scene.mjs?fresh=' + String(fresh)) as { scene: Scene };
  const host = sceneHost({ reply: (route, input, body) => {
    const reply = scene.reply(route, input, body);
    const own = extra[route];
    return own === undefined ? reply : own(input, reply);
  } });
  const view = renderRoute(path, host.runtime());
  const sent = (route: string) => host.calls.filter((call) => call.route === route);
  /** A graph write's request (its input and pins). */
  const write = (route: string, index = 0) => (sent(route)[index]?.body as { request: { input: any; meta: { expected: any[] } } }).request;
  return { host, ...view, sent, write };
}

/** The rows of one queue section, by their names (not the 请知悉 head's 全部标为已读). */
export const sectionRows = (name: string) => within(screen.getByRole('group', { name })).queryAllByRole('button')
  .filter((row) => row.classList.contains('row')).map((row) => row.querySelector('.row-name')?.textContent ?? '');
export const card = () => screen.getByRole('region', { hidden: true, name: /要决定|请知悉|已处理|待落实/ });
export const cardButton = (name: string | RegExp) => within(document.querySelector('section.decision') as HTMLElement).getByRole('button', { name });
export const isOff = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true';
/** Waits until the reads after a click have answered. */
export const settle = () => new Promise((done) => setTimeout(done, 60));
