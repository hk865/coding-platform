/**
 * The page states every page shares (lead rulings 5 and 10, foundation §9 step 7), on a scene Host: no token,
 * loading, a failed bootstrap with "重试", and the connection line. Texts are the boards' (boot.ts:111, :113,
 * the read code table); the bootstrap is the Main board's scene.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RouteError } from '../../src/web/api/client.js';
import { RECONNECT_TEXT, TOO_MANY_PAGES_TEXT } from '../../src/web/api/error-text.js';
import { ApiProvider } from '../../src/web/api/hooks.js';
import { ConnectionNote, connectionNoteText } from '../../src/web/components/status/ConnectionNote.js';
import { scene as mainScene } from '../ui/scenes/Main.scene.mjs';
import { renderRoute } from './helpers/render.js';
import { sceneHost } from './helpers/scene-host.js';

describe('page states', () => {
  it('ruling 5: without a token the whole app says it is not connected and reads nothing (catches example data or reads without a token)', () => {
    const host = sceneHost(mainScene);
    renderRoute('/main', host.runtime({ token: null }));
    expect(screen.getByText('没有连上 Host。请用启动工作台时命令行打印的地址打开这一页。')).toBeInTheDocument();
    expect(host.requests).toEqual([]);
  });

  it('ruling 10: loading, then a failed bootstrap with 重试; a retry shows the page and opens the stream from changesHead (catches "empty" while loading or a stream before bootstrap)', async () => {
    let fail = true;
    const host = sceneHost({
      reply: (route, input, body) => route !== 'bootstrap' ? mainScene.reply(route, input, body)
        : fail ? { status: 'rejected', code: 'unavailable', reason: 'starting' }
        : { ...(mainScene.reply('bootstrap') as object), changesHead: 'h0000000009' },
    });
    const { user } = renderRoute('/main?goal=g1', host.runtime());
    expect(screen.getByRole('status')).toHaveTextContent('正在读取…');
    expect(await screen.findByText(/暂时读不到，可以重试。/)).toBeInTheDocument();
    expect(host.stream.connections).toEqual([]);
    fail = false;
    await user.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByRole('link', { name: '打开旧的主对话页' })).toHaveAttribute('href', '/workbench/Main.dc.html?goal=g1');
    await waitFor(() => expect(host.stream.connections).toEqual(['h0000000009']));
  });

  it('the connection line picks a reread failure, then too many pages, then reconnecting, as the boards did (catches a wrong order or a line while connected)', async () => {
    const down = { state: 'down', tooMany: false } as const;
    expect(connectionNoteText(down, null)).toBe(RECONNECT_TEXT);
    expect(connectionNoteText({ ...down, tooMany: true }, null)).toBe(TOO_MANY_PAGES_TEXT);
    expect(connectionNoteText({ state: 'open', tooMany: false }, new RouteError('goals/read', 'unavailable', ''))).toBe('暂时读不到，可以重试。');
    expect(connectionNoteText({ state: 'connecting', tooMany: false }, null)).toBeNull();

    const host = sceneHost(mainScene);
    const runtime = host.runtime();
    render(<ApiProvider runtime={runtime}><ConnectionNote /></ApiProvider>);
    act(() => runtime.hub.start(null));
    await waitFor(() => expect(runtime.hub.status().state).toBe('open'));
    expect(screen.queryByRole('status')).toBeNull();
    act(() => host.stream.end());
    expect(await screen.findByRole('status')).toHaveTextContent(RECONNECT_TEXT);
    runtime.hub.stop();
  });
});
