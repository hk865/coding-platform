/**
 * One change-stream connection (foundation §3.1, §3.4): whole frames with their JSON data, the resume header,
 * 429 and 403. Expected values follow E33-8 (token only in the header, frames parsed, resume from the last id)
 * and the spec's 403/429 rules.
 */
import { describe, expect, it } from 'vitest';
import { parseFrame, streamConnector, type StreamFrame } from '../../../src/web/api/change-stream.js';
import { createTokenSource } from '../../../src/web/api/token.js';
import { sceneHost } from '../helpers/scene-host.js';

const connector = (host: ReturnType<typeof sceneHost>, token: string) => streamConnector({
  token: createTokenSource(token, async () => await (await host.fetch('http://scene.test/workbench/')).text()),
  base: 'http://scene.test', fetch: host.fetch,
});

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i += 1) await new Promise(resolve => setTimeout(resolve, 0));
};

describe('change stream connection', () => {
  it('opens on 2xx, hands over change/reset frames with parsed data, skips heartbeats, ends when the Host closes (catches dropping data or ids)', async () => {
    const host = sceneHost({ reply: () => undefined });
    const frames: StreamFrame[] = [];
    let opened = 0;
    const ended = connector(host, host.token)('h0000000007', new AbortController().signal, {
      onOpen: () => { opened += 1; }, onFrame: frame => frames.push(frame),
    });
    await until(() => host.stream.connections.length === 1);
    host.stream.emit({ name: 'ready', data: { cursor: 'h0000000007' } });
    host.stream.emit({ name: 'change', id: 'h0000000008', data: { projectId: 'p1', kinds: ['goals'] } });
    host.stream.end();
    await expect(ended).resolves.toBe('closed');
    expect(opened).toBe(1);
    expect(host.stream.connections).toEqual(['h0000000007']);
    expect(frames).toEqual([
      { name: 'ready', id: null, data: { cursor: 'h0000000007' } },
      { name: 'change', id: 'h0000000008', data: { projectId: 'p1', kinds: ['goals'] } },
    ]);
    expect(parseFrame(': hb')).toBeNull();
    expect(parseFrame('event: change\ndata: not json')).toEqual({ name: 'change', id: null, data: null });
  });

  it('a 429 ends as too_many_pages without opening and without rereading the token (catches a page refetch per 429)', async () => {
    const host = sceneHost({ reply: () => undefined });
    host.stream.refuseNext(429);
    let opened = 0;
    await expect(connector(host, host.token)(null, new AbortController().signal, { onOpen: () => { opened += 1; }, onFrame: () => undefined }))
      .resolves.toBe('too_many_pages');
    expect(opened).toBe(0);
    expect(host.pageReads.count).toBe(0);
  });

  it('a 403 rereads the token once and connects with the new one (catches a stream stuck on a restarted Host)', async () => {
    const host = sceneHost({ reply: () => undefined }, 'restarted');
    let opened = 0;
    const ended = connector(host, 'before-restart')(null, new AbortController().signal, {
      onOpen: () => { opened += 1; }, onFrame: () => undefined,
    });
    await until(() => host.stream.connections.length === 1);
    host.stream.end();
    await expect(ended).resolves.toBe('closed');
    expect(opened).toBe(1);
    expect(host.pageReads.count).toBe(1);
  });
});
