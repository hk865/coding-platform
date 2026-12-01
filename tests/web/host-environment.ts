/**
 * The environment of the page tests on an in-process Host (`tests/web/**\/*-host.test.tsx`, the `web-host` project in
 * `vitest.config.ts`): vitest's own jsdom window, with Node's (SSR) module transform instead of the browser one. The
 * browser transform of the `web` project rewrites `new URL(…, import.meta.url)` in the Host's code and in the frozen
 * `vendor/coding-agent/dist` into asset URLs, so no Host world could start there; here the page and the world load in
 * one module graph, as `tests/app` loads the Host.
 */
import { builtinEnvironments, type Environment } from 'vitest/runtime';

export default { ...builtinEnvironments.jsdom, name: 'jsdom-host', viteEnvironment: 'ssr' } satisfies Environment;
