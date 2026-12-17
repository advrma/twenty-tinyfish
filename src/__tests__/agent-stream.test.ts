import { type CoreApiClient } from 'twenty-client-sdk/core';
import { describe, expect, it, vi } from 'vitest';

import { createLiveUpdates } from 'src/logic-functions/lib/live-updates';
import {
  createTinyFishClient,
  parseSseEvents,
  TINYFISH_AGENT_SSE_URL,
} from 'src/logic-functions/lib/tinyfish-client';

const sseResponse = (chunks: string[], status = 200) =>
  new Response(
    new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    { status, headers: { 'content-type': 'text/event-stream' } },
  );

const event = (data: Record<string, unknown>) => `data: ${JSON.stringify(data)}\n\n`;

describe('parseSseEvents', () => {
  it('keeps an unfinished event for the next chunk', () => {
    const { events, rest } = parseSseEvents(
      `${event({ type: 'STARTED', run_id: 'r1' })}data: {"type":"PROG`,
    );

    expect(events).toEqual([{ type: 'STARTED', run_id: 'r1' }]);
    expect(rest).toBe('data: {"type":"PROG');
  });
});

describe('agentStream', () => {
  it('reports the live view and each step, then returns the result', async () => {
    const complete = event({
      type: 'COMPLETE',
      run_id: 'r1',
      status: 'COMPLETED',
      result: { open_roles: 4 },
    });
    // Split the final event across two chunks to test buffering.
    const fetchImpl = vi.fn(async () =>
      sseResponse([
        event({ type: 'STARTED', run_id: 'r1' }),
        event({ type: 'STREAMING_URL', run_id: 'r1', streaming_url: 'https://live.tinyfish.ai/r1' }),
        event({ type: 'HEARTBEAT' }),
        event({ type: 'PROGRESS', run_id: 'r1', purpose: 'Clicking Pricing in the nav' }),
        complete.slice(0, 20),
        complete.slice(20),
      ]),
    );
    const onStreamingUrl = vi.fn();
    const onProgress = vi.fn();
    const onWaiting = vi.fn();
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    const run = await client.agentStream(
      { url: 'https://acme.com', goal: 'g' },
      { onStreamingUrl, onProgress, onWaiting },
    );

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(TINYFISH_AGENT_SSE_URL);
    expect(JSON.parse(init.body as string)).toMatchObject({ api_integration: 'twenty' });
    expect(onStreamingUrl).toHaveBeenCalledWith('https://live.tinyfish.ai/r1');
    expect(onWaiting).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith('Clicking Pricing in the nav');
    expect(run).toEqual({
      run_id: 'r1',
      status: 'COMPLETED',
      num_of_steps: null,
      result: { open_roles: 4 },
      error: null,
    });
  });

  it('returns a failed run with the reason', async () => {
    const fetchImpl = vi.fn(async () =>
      sseResponse([
        event({ type: 'COMPLETE', run_id: 'r2', status: 'FAILED', error: 'Site blocked the agent' }),
      ]),
    );
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    const run = await client.agentStream({ url: 'https://acme.com', goal: 'g' });

    expect(run.status).toBe('FAILED');
    expect(run.error).toEqual({ message: 'Site blocked the agent' });
  });

  it('throws if the stream ends without a result', async () => {
    const fetchImpl = vi.fn(async () =>
      sseResponse([event({ type: 'STARTED', run_id: 'r3' })]),
    );
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    await expect(
      client.agentStream({ url: 'https://acme.com', goal: 'g' }),
    ).rejects.toMatchObject({ code: 'STREAM_ENDED' });
  });

  it('turns an API error before the stream into TinyFishError', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { code: 'INSUFFICIENT_CREDITS', message: 'Add credits' } }),
          { status: 402 },
        ),
    );
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    await expect(
      client.agentStream({ url: 'https://acme.com', goal: 'g' }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_CREDITS', message: 'Add credits' });
  });
});

describe('createLiveUpdates', () => {
  const makeClient = () => {
    const writes: Record<string, unknown>[] = [];
    const client = {
      mutation: vi.fn(async (request: { updateCompany: { __args: { data: Record<string, unknown> } } }) => {
        writes.push(request.updateCompany.__args.data);
        return {};
      }),
    } as unknown as CoreApiClient;
    return { client, writes };
  };

  it('shows the wait, then the live link, then throttled steps', async () => {
    const { client, writes } = makeClient();
    let clock = 0;
    const live = createLiveUpdates({
      client,
      recordId: 'a',
      minIntervalMs: 2_500,
      now: () => clock,
    });

    await live.hooks.onWaiting?.();
    await live.hooks.onStreamingUrl?.('https://live.tinyfish.ai/r1');
    clock = 1_000;
    await live.hooks.onProgress?.('Scrolling'); // too soon after the link, skipped
    clock = 3_000;
    await live.hooks.onProgress?.('Clicking Careers');
    await live.settle();

    expect(writes).toEqual([
      { tinyfishActivity: 'Waiting for a free TinyFish browser' },
      {
        tinyfishLiveView: {
          primaryLinkUrl: 'https://live.tinyfish.ai/r1',
          primaryLinkLabel: 'Watch live',
          secondaryLinks: null,
        },
        tinyfishActivity: 'Opening the website',
      },
      { tinyfishActivity: 'Clicking Careers' },
    ]);
  });

  it('stops writing once settled, so the final result is always last', async () => {
    const { client, writes } = makeClient();
    const live = createLiveUpdates({ client, recordId: 'a', now: () => 0 });

    await live.settle();
    await live.hooks.onStreamingUrl?.('https://late.example');

    expect(writes).toEqual([]);
  });
});
