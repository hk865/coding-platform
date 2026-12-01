/** The board scene modules (`tests/web/scenes/*.scene.mjs`, plain JS) as the scene host reads them. */
declare module '*.scene.mjs' {
  export const scene: { now: string; reply(route: string, input?: unknown, body?: unknown): unknown };
}
