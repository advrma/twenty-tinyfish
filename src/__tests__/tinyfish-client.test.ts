import { describe, expect, it, vi } from 'vitest';

import {
  createTinyFishClient,
  TINYFISH_AGENT_URL,
  TINYFISH_FETCH_URL,
  TinyFishError,
} from 'src/logic-functions/lib/tinyfish-client';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('createTinyFishClient', () => {
  it('sends search as a GET with the API key and Twenty attribution headers', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ query: 'linear', results: [] }),
    );
    const client = createTinyFishClient({ apiKey: 'tf_test', fetchImpl });

    await client.search({
      query: '"Linear"',
      domainType: 'news',
      recencyMinutes: 60,
    });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const parsed = new URL(url);

    expect(parsed.origin).toBe('https://api.search.tinyfish.ai');
    expect(parsed.searchParams.get('query')).toBe('"Linear"');
    expect(parsed.searchParams.get('domain_type')).toBe('news');
    expect(parsed.searchParams.get('recency_minutes')).toBe('60');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({
      'X-API-Key': 'tf_test',
      'X-TF-Client-Name': 'twenty',
    });
  });

  it('asks Fetch for markdown and links', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ results: [], errors: [] }));
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    await client.fetch({ urls: ['https://linear.app'] });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];

    expect(url).toBe(TINYFISH_FETCH_URL);
    expect(JSON.parse(init.body as string)).toEqual({
      urls: ['https://linear.app'],
      format: 'markdown',
      links: true,
    });
  });

  it('sends the agent goal, output schema and step limits', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ run_id: 'r1', status: 'COMPLETED', num_of_steps: 4, result: { ok: true }, error: null }),
    );
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    const run = await client.agent({
      url: 'https://linear.app',
      goal: 'Find pricing',
      outputSchema: { type: 'object', properties: {} },
    });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string);

    expect(url).toBe(TINYFISH_AGENT_URL);
    expect(body).toMatchObject({
      url: 'https://linear.app',
      goal: 'Find pricing',
      api_integration: 'twenty',
      output_schema: { type: 'object', properties: {} },
    });
    // Custom step and time limits are beta-only on most accounts.
    expect(body).not.toHaveProperty('agent_config');
    expect(run.status).toBe('COMPLETED');
  });

  it('returns a failed agent run instead of throwing when TinyFish answers 500 with a run body', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        {
          run_id: 'r2',
          status: 'FAILED',
          num_of_steps: 3,
          result: null,
          error: { message: 'Browser crashed during execution', category: 'SYSTEM_FAILURE' },
        },
        500,
      ),
    );
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    const run = await client.agent({ url: 'https://x.dev', goal: 'g' });

    expect(run.status).toBe('FAILED');
    expect(run.error?.message).toBe('Browser crashed during execution');
  });

  it('turns API errors into TinyFishError with the code', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code: 'INVALID_API_KEY', message: 'Invalid API key' } }, 401),
    );
    const client = createTinyFishClient({ apiKey: 'bad', fetchImpl });

    await expect(client.search({ query: 'x' })).rejects.toMatchObject({
      name: 'TinyFishError',
      code: 'INVALID_API_KEY',
      message: 'Invalid API key',
    });
  });

  it('reports a timeout clearly', async () => {
    const fetchImpl = vi.fn(async () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    });
    const client = createTinyFishClient({ apiKey: 'k', fetchImpl });

    const error = await client.search({ query: 'x' }).catch((caught) => caught);

    expect(error).toBeInstanceOf(TinyFishError);
    expect(error.code).toBe('TIMEOUT');
    expect(error.message).toMatch(/timed out/);
  });
});
