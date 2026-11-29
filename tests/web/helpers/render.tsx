/**
 * Render the app at an address the way the browser does (foundation §7.2): the real route table behind the
 * Host gate, inside the api provider, on a memory router. The runtime's hub and cache are closed when the
 * test ends. Page tests use this; a pure component test renders the component with view-model props instead.
 */
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { onTestFinished } from 'vitest';
import { ApiProvider } from '../../../src/web/api/hooks.js';
import type { ApiRuntime } from '../../../src/web/api/runtime.js';
import { appRoutes } from '../../../src/web/routes.js';

export function renderRoute(path: string, runtime: ApiRuntime) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  onTestFinished(() => { runtime.hub.stop(); runtime.queryClient.clear(); });
  const user = userEvent.setup();
  return { ...render(<ApiProvider runtime={runtime}><RouterProvider router={router} /></ApiProvider>), router, user };
}
