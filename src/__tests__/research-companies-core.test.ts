import { type CoreApiClient } from 'twenty-client-sdk/core';
import { describe, expect, it, vi } from 'vitest';

import { buildStartSnackbar } from 'src/front-components/research-companies';
import {
  MAX_COMPANIES_PER_RUN,
  researchOneCompany,
  startResearch,
} from 'src/logic-functions/lib/research-companies-core';
import { type TinyFishClient } from 'src/logic-functions/lib/tinyfish-client';

const makeCrm = (companies: { id: string; name: string; domain?: string }[]) => {
  const mutations: Record<string, unknown>[] = [];

  const client = {
    query: vi.fn(async () => ({
      companies: {
        edges: companies.map(({ id, name, domain }) => ({
          node: { id, name, domainName: { primaryLinkUrl: domain ?? '' } },
        })),
      },
    })),
    mutation: vi.fn(async (request: Record<string, unknown>) => {
      mutations.push(request);
      return {};
    }),
  } as unknown as CoreApiClient;

  return { client, mutations };
};

const tinyfish: TinyFishClient = {
  search: vi.fn(async () => ({ query: '', results: [] })),
  fetch: vi.fn(async ({ urls }: { urls: string[] }) => ({
    results: [{ url: urls[0], description: 'A company.', links: [] }],
    errors: [],
  })),
  agent: vi.fn() as unknown as TinyFishClient['agent'],
  agentStream: vi.fn(async () => ({
    run_id: 'r',
    status: 'COMPLETED' as const,
    num_of_steps: 5,
    result: {
      one_line_summary: 'Makes things.',
      has_public_pricing: false,
      pricing_plans: [],
      pricing_url: null,
      open_roles: 3,
      careers_url: null,
    },
    error: null,
  })) as unknown as TinyFishClient['agentStream'],
};

describe('startResearch', () => {
  it('marks rows as researching, then queues one job per company', async () => {
    const { client, mutations } = makeCrm([
      { id: 'a', name: 'Acme', domain: 'acme.com' },
      { id: 'b', name: 'Globex', domain: 'globex.com' },
    ]);
    const enqueue = vi.fn(async () => undefined);

    const result = await startResearch({
      recordIds: ['a', 'b', 'a'],
      client,
      enqueue,
    });

    expect(result).toEqual({
      success: true,
      queued: 2,
      message:
        'TinyFish is researching 2 companies on the live web. Rows update as each one finishes.',
    });
    expect(mutations).toEqual([
      {
        updateCompanies: {
          __args: {
            filter: { id: { in: ['a', 'b'] } },
            data: { tinyfishStatus: 'RESEARCHING' },
          },
          id: true,
        },
      },
    ]);
    expect(enqueue).toHaveBeenCalledWith(['a', 'b']);
  });

  it(`refuses more than ${MAX_COMPANIES_PER_RUN} companies in one click`, async () => {
    const { client } = makeCrm([]);
    const enqueue = vi.fn();
    const ids = Array.from({ length: MAX_COMPANIES_PER_RUN + 1 }, (_, i) => `id${i}`);

    const result = await startResearch({ recordIds: ids, client, enqueue });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/up to/);
    expect(client.query).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('marks the rows failed if the jobs cannot be queued', async () => {
    const { client, mutations } = makeCrm([{ id: 'a', name: 'Acme' }]);
    const enqueue = vi.fn(async () => {
      throw new Error('queue unavailable');
    });

    await expect(startResearch({ recordIds: ['a'], client, enqueue })).rejects.toThrow(
      'queue unavailable',
    );
    expect(mutations[mutations.length - 1]).toMatchObject({
      updateCompanies: { __args: { data: { tinyfishStatus: 'FAILED' } } },
    });
  });
});

describe('researchOneCompany', () => {
  it('writes the research back to the record', async () => {
    const { client, mutations } = makeCrm([{ id: 'a', name: 'Acme', domain: 'acme.com' }]);

    const outcome = await researchOneCompany({
      companyId: 'a',
      client,
      tinyfish,
      now: () => new Date('2026-12-14T12:00:00Z'),
    });

    expect(outcome).toMatchObject({ recordId: 'a', name: 'Acme', status: 'DONE' });
    expect(mutations[0]).toMatchObject({
      updateCompany: {
        __args: {
          id: 'a',
          data: {
            tinyfishStatus: 'DONE',
            tinyfishSummary: 'Makes things.',
            tinyfishPricing: 'No public pricing (contact sales)',
            tinyfishOpenRoles: 3,
            tinyfishResearchedAt: '2026-12-14T12:00:00.000Z',
          },
        },
      },
    });
  });

  it('shows the live view while the agent runs, then clears it with the result', async () => {
    const { client, mutations } = makeCrm([{ id: 'a', name: 'Acme', domain: 'acme.com' }]);
    const streaming: TinyFishClient = {
      ...tinyfish,
      agentStream: vi.fn(async (_params, hooks) => {
        await hooks?.onStreamingUrl?.('https://live.tinyfish.ai/r9');
        await hooks?.onProgress?.('Clicking Pricing');
        return {
          run_id: 'r9',
          status: 'COMPLETED' as const,
          num_of_steps: null,
          result: {
            one_line_summary: 'Makes things.',
            has_public_pricing: false,
            pricing_plans: [],
            pricing_url: null,
            open_roles: 3,
            careers_url: null,
          },
          error: null,
        };
      }) as unknown as TinyFishClient['agentStream'],
    };

    await researchOneCompany({ companyId: 'a', client, tinyfish: streaming });

    const writes = mutations.map(
      (m) => (m as { updateCompany: { __args: { data: Record<string, unknown> } } })
        .updateCompany.__args.data,
    );

    expect(writes[0]).toEqual({
      tinyfishLiveView: {
        primaryLinkUrl: 'https://live.tinyfish.ai/r9',
        primaryLinkLabel: 'Watch live',
        secondaryLinks: null,
      },
      tinyfishActivity: 'Opening the website',
    });
    // 'Clicking Pricing' lands within the throttle window, so it is skipped.
    expect(writes[1]).toMatchObject({
      tinyfishStatus: 'DONE',
      tinyfishActivity: null,
      tinyfishLiveView: { primaryLinkUrl: '' },
    });
  });

  it('marks the company failed if writing its result throws', async () => {
    const { client } = makeCrm([{ id: 'a', name: 'Acme', domain: 'acme.com' }]);
    let call = 0;
    (client.mutation as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => {
      call += 1;
      if (call === 1) throw new Error('GraphQL error');
      return {};
    });

    const outcome = await researchOneCompany({ companyId: 'a', client, tinyfish });

    expect(outcome.status).toBe('FAILED');
    expect(outcome.errors).toEqual(['GraphQL error']);
    expect(client.mutation).toHaveBeenCalledTimes(2);
  });

  it('reports a missing company', async () => {
    const { client } = makeCrm([]);

    const outcome = await researchOneCompany({ companyId: 'gone', client, tinyfish });

    expect(outcome).toMatchObject({ status: 'FAILED', errors: ['Company not found'] });
  });
});

describe('buildStartSnackbar', () => {
  it('shows success when the jobs were queued', () => {
    expect(
      buildStartSnackbar({ success: true, queued: 3, message: 'Queued.' }),
    ).toEqual({ message: 'Queued.', variant: 'success' });
  });

  it('shows the reason when research could not start', () => {
    expect(
      buildStartSnackbar({ success: false, queued: 0, message: 'Select at least one company.' }),
    ).toEqual({ message: 'Select at least one company.', variant: 'error' });
  });
});
