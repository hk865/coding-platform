/**
 * A change stream the test drives by hand (foundation §7.2): each connection is a 200 response with an open
 * body; `emit` writes one SSE frame to the open connection, `end` closes it as the Host would, and
 * `refuseNext` answers the next connection with a status (429, 403…). An aborted fetch errors the body.
 */
export type FakeStream = {
  /** `last-event-id` of every connection, in order. */
  readonly connections: Array<string | null>;
  open(lastEventId: string | null, signal: AbortSignal | undefined): Response;
  emit(frame: { name: string; id?: string; data?: unknown }): void;
  end(): void;
  refuseNext(status: number): void;
};

export function createFakeStream(): FakeStream {
  const encoder = new TextEncoder();
  const refusals: number[] = [];
  let current: ReadableStreamDefaultController<Uint8Array> | null = null;
  const connections: Array<string | null> = [];
  return {
    connections,
    open(lastEventId, signal) {
      connections.push(lastEventId);
      const refused = refusals.shift();
      if (refused !== undefined) return new Response(JSON.stringify({ status: 'rejected', code: 'refused' }), { status: refused });
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          current = controller;
          signal?.addEventListener('abort', () => { try { controller.error(signal.reason); } catch { /* closed */ } });
        },
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    },
    emit({ name, id, data }) {
      const lines = [`event: ${name}`, ...(id === undefined ? [] : [`id: ${id}`]), `data: ${JSON.stringify(data ?? {})}`];
      current?.enqueue(encoder.encode(`${lines.join('\n')}\n\n`));
    },
    end() {
      try { current?.close(); } catch { /* already closed */ }
      current = null;
    },
    refuseNext(status) { refusals.push(status); },
  };
}
