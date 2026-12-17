// A small, dependency-free client for the three TinyFish endpoints this app
// uses. Every call has its own timeout so one slow site can't eat the whole
// logic-function budget, and every request is tagged so TinyFish can see the
// traffic came from the Twenty integration.

export const TINYFISH_SEARCH_URL = 'https://api.search.tinyfish.ai';
export const TINYFISH_FETCH_URL = 'https://api.fetch.tinyfish.ai';
export const TINYFISH_AGENT_URL = 'https://agent.tinyfish.ai/v1/automation/run';
export const TINYFISH_AGENT_SSE_URL =
  'https://agent.tinyfish.ai/v1/automation/run-sse';

export const TINYFISH_CLIENT_NAME = 'twenty';
export const TINYFISH_CLIENT_VERSION = '0.1.0';

const SEARCH_TIMEOUT_MS = 15_000;
const FETCH_TIMEOUT_MS = 150_000;
// Long on purpose: a TinyFish plan runs a few agents at a time and queues the
// rest, and time spent waiting in that queue counts toward this limit.
const AGENT_TIMEOUT_MS = 780_000;

export type TinyFishSearchResult = {
  position: number;
  site_name: string;
  title: string;
  snippet: string;
  url: string;
  date?: string;
  publisher?: string;
};

export type TinyFishSearchResponse = {
  query: string;
  results: TinyFishSearchResult[];
};

export type TinyFishSearchParams = {
  query: string;
  purpose?: string;
  domainType?: 'web' | 'news';
  recencyMinutes?: number;
  excludeDomains?: string[];
};

export type TinyFishFetchResult = {
  url: string;
  final_url?: string;
  title?: string | null;
  description?: string | null;
  text?: string;
  links?: string[];
};

export type TinyFishFetchError = {
  url: string;
  error: string;
  status?: number;
};

export type TinyFishFetchResponse = {
  results: TinyFishFetchResult[];
  errors: TinyFishFetchError[];
};

export type TinyFishAgentRun<TResult> = {
  run_id: string | null;
  status: 'COMPLETED' | 'FAILED';
  num_of_steps: number | null;
  result: TResult | null;
  error: { message: string; category?: string; code?: string } | null;
};

export type TinyFishAgentParams = {
  url: string;
  goal: string;
  outputSchema?: Record<string, unknown>;
};

export type TinyFishAgentStreamHooks = {
  // The live browser view of the run, sent a few seconds after it starts.
  onStreamingUrl?: (streamingUrl: string) => void | Promise<void>;
  // What the agent is doing right now, e.g. "Clicking Pricing in the nav".
  onProgress?: (purpose: string) => void | Promise<void>;
  // Sent before the run starts: the request is waiting for a free browser.
  onWaiting?: () => void | Promise<void>;
};

type AgentStreamEvent =
  | { type: 'STARTED'; run_id: string }
  | { type: 'STREAMING_URL'; run_id: string; streaming_url: string }
  | { type: 'PROGRESS'; run_id: string; purpose: string }
  | {
      type: 'COMPLETE';
      run_id: string;
      status: 'COMPLETED' | 'FAILED' | 'CANCELLED';
      result?: Record<string, unknown> | null;
      error?: string;
    }
  | { type: 'HEARTBEAT' }
  | { type: string };

// Splits a Server-Sent Events body into the JSON objects on its "data:" lines.
export const parseSseEvents = (
  chunk: string,
): { events: AgentStreamEvent[]; rest: string } => {
  const blocks = chunk.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  const events: AgentStreamEvent[] = [];

  for (const block of blocks) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');

    if (!data) {
      continue;
    }

    try {
      events.push(JSON.parse(data) as AgentStreamEvent);
    } catch {
      // Ignore a malformed event rather than failing the whole run.
    }
  }

  return { events, rest };
};

export class TinyFishError extends Error {
  constructor(
    message: string,
    readonly endpoint: 'search' | 'fetch' | 'agent',
    readonly code?: string,
  ) {
    super(message);
    this.name = 'TinyFishError';
  }
}

export type FetchLike = typeof fetch;

export const createTinyFishClient = ({
  apiKey,
  fetchImpl = fetch,
}: {
  apiKey: string;
  fetchImpl?: FetchLike;
}) => {
  const headers = {
    'X-API-Key': apiKey,
    'X-TF-Client-Name': TINYFISH_CLIENT_NAME,
    'X-TF-Client-Version': TINYFISH_CLIENT_VERSION,
  };

  const request = async <T>(
    endpoint: 'search' | 'fetch' | 'agent',
    url: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<T> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });

      const body = (await response.json().catch(() => null)) as
        | (T & { error?: { code?: string; message?: string } })
        | null;

      // The agent endpoint answers 500 with a run body when the run itself
      // failed. Hand that back so the caller can read run.error.
      if (endpoint === 'agent' && body && 'status' in body) {
        return body as T;
      }

      if (!response.ok || body === null) {
        throw new TinyFishError(
          body?.error?.message ?? `TinyFish ${endpoint} returned ${response.status}`,
          endpoint,
          body?.error?.code,
        );
      }

      return body as T;
    } catch (error) {
      if (error instanceof TinyFishError) {
        throw error;
      }

      const isTimeout =
        error instanceof Error && error.name === 'AbortError';

      throw new TinyFishError(
        isTimeout
          ? `TinyFish ${endpoint} timed out after ${Math.round(timeoutMs / 1000)}s`
          : `TinyFish ${endpoint} request failed: ${error instanceof Error ? error.message : String(error)}`,
        endpoint,
        isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    search: ({
      query,
      purpose,
      domainType,
      recencyMinutes,
      excludeDomains,
    }: TinyFishSearchParams) => {
      const params = new URLSearchParams({ query });

      if (purpose) params.set('purpose', purpose);
      if (domainType) params.set('domain_type', domainType);
      if (recencyMinutes) params.set('recency_minutes', String(recencyMinutes));
      if (excludeDomains?.length) {
        params.set('exclude_domains', excludeDomains.join(','));
      }

      return request<TinyFishSearchResponse>(
        'search',
        `${TINYFISH_SEARCH_URL}?${params.toString()}`,
        { method: 'GET', headers },
        SEARCH_TIMEOUT_MS,
      );
    },

    fetch: ({ urls, purpose }: { urls: string[]; purpose?: string }) =>
      request<TinyFishFetchResponse>(
        'fetch',
        TINYFISH_FETCH_URL,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            urls,
            format: 'markdown',
            links: true,
            ...(purpose ? { purpose } : {}),
          }),
        },
        FETCH_TIMEOUT_MS,
      ),

    agent: <TResult>({
      url,
      goal,
      outputSchema,
    }: TinyFishAgentParams) =>
      request<TinyFishAgentRun<TResult>>(
        'agent',
        TINYFISH_AGENT_URL,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            goal,
            browser_profile: 'lite',
            api_integration: TINYFISH_CLIENT_NAME,
            // No agent_config: custom step and time limits are a beta feature
            // on most TinyFish accounts. The client-side timeout caps the wait.
            ...(outputSchema ? { output_schema: outputSchema } : {}),
          }),
        },
        AGENT_TIMEOUT_MS,
      ),

    // Same run as `agent`, streamed: reports the live browser URL and each
    // step as it happens, then resolves with the final run.
    agentStream: async <TResult>(
      {
        url,
        goal,
        outputSchema,
      }: TinyFishAgentParams,
      hooks: TinyFishAgentStreamHooks = {},
    ): Promise<TinyFishAgentRun<TResult>> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);
      let runId: string | null = null;

      try {
        await hooks.onWaiting?.();

        const response = await fetchImpl(TINYFISH_AGENT_SSE_URL, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({
            url,
            goal,
            browser_profile: 'lite',
            api_integration: TINYFISH_CLIENT_NAME,
            // No agent_config: custom step and time limits are a beta feature
            // on most TinyFish accounts. The client-side timeout caps the wait.
            ...(outputSchema ? { output_schema: outputSchema } : {}),
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const body = (await response.json().catch(() => null)) as {
            error?: { code?: string; message?: string };
          } | null;

          throw new TinyFishError(
            body?.error?.message ?? `TinyFish agent returned ${response.status}`,
            'agent',
            body?.error?.code,
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();

          buffer += done ? '\n\n' : decoder.decode(value, { stream: true });

          const { events, rest } = parseSseEvents(buffer);
          buffer = rest;

          for (const event of events) {
            if ('run_id' in event && typeof event.run_id === 'string') {
              runId = event.run_id;
            }

            if (event.type === 'STREAMING_URL' && 'streaming_url' in event) {
              await hooks.onStreamingUrl?.(event.streaming_url);
            } else if (event.type === 'PROGRESS' && 'purpose' in event) {
              await hooks.onProgress?.(event.purpose);
            } else if (event.type === 'COMPLETE' && 'status' in event) {
              await reader.cancel().catch(() => undefined);

              return {
                run_id: runId,
                status: event.status === 'COMPLETED' ? 'COMPLETED' : 'FAILED',
                num_of_steps: null,
                result: (event.result ?? null) as TResult | null,
                error:
                  event.status === 'COMPLETED'
                    ? null
                    : {
                        message:
                          event.error ??
                          (event.status === 'CANCELLED'
                            ? 'The run was cancelled'
                            : 'The run failed'),
                      },
              };
            }
          }

          if (done) {
            break;
          }
        }

        throw new TinyFishError(
          'TinyFish agent stream ended before the run completed',
          'agent',
          'STREAM_ENDED',
        );
      } catch (error) {
        if (error instanceof TinyFishError) {
          throw error;
        }

        const isTimeout = error instanceof Error && error.name === 'AbortError';

        throw new TinyFishError(
          isTimeout
            ? `TinyFish agent timed out after ${Math.round(AGENT_TIMEOUT_MS / 1000)}s`
            : `TinyFish agent request failed: ${error instanceof Error ? error.message : String(error)}`,
          'agent',
          isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
};

export type TinyFishClient = ReturnType<typeof createTinyFishClient>;
