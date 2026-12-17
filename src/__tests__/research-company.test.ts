import { describe, expect, it, vi } from 'vitest';

import { buildCompanyUpdate } from 'src/logic-functions/lib/company-records';
import {
  type AgentFindings,
  buildNewsQuery,
  formatNews,
  formatPricing,
  getResearchStatus,
  researchCompany,
} from 'src/logic-functions/lib/research-company';
import {
  type TinyFishClient,
  TinyFishError,
} from 'src/logic-functions/lib/tinyfish-client';

const FINDINGS: AgentFindings = {
  one_line_summary: 'Issue tracking and planning for software teams.',
  has_public_pricing: true,
  pricing_plans: [
    { plan: 'Free', price: '$0' },
    { plan: 'Basic', price: '$10 per user/month' },
  ],
  pricing_url: 'https://linear.app/pricing',
  open_roles: 12,
  careers_url: 'https://linear.app/careers',
};

const makeTinyFish = (overrides: Partial<TinyFishClient> = {}): TinyFishClient => ({
  search: vi.fn(async ({ domainType }) =>
    domainType === 'news'
      ? {
          query: '"Linear"',
          results: [
            {
              position: 1,
              site_name: 'techcrunch.com',
              publisher: 'TechCrunch',
              title: 'Linear launches agents',
              url: 'https://techcrunch.com/linear-agents',
              snippet: '',
              date: '2026-12-01T10:00:00Z',
            },
          ],
        }
      : {
          query: 'Linear official website',
          results: [
            { position: 1, site_name: 'linkedin.com', title: '', snippet: '', url: 'https://www.linkedin.com/company/linear' },
            { position: 2, site_name: 'linear.app', title: '', snippet: '', url: 'https://linear.app/' },
          ],
        },
  ),
  fetch: vi.fn(async () => ({
    results: [
      {
        url: 'https://linear.app',
        description: 'Linear is a purpose-built tool for planning software.',
        links: ['https://www.linkedin.com/company/linear-app', 'https://x.com/linear'],
      },
    ],
    errors: [],
  })),
  agent: vi.fn() as unknown as TinyFishClient['agent'],
  agentStream: vi.fn(async () => ({
    run_id: 'run_1',
    status: 'COMPLETED' as const,
    num_of_steps: 9,
    result: FINDINGS,
    error: null,
  })) as unknown as TinyFishClient['agentStream'],
  ...overrides,
});

describe('researchCompany', () => {
  it('combines Search, Fetch and the web agent into one result', async () => {
    const tinyfish = makeTinyFish();
    tinyfish.fetch = vi.fn(async () => ({
      results: [
        {
          url: 'https://linear.app',
          title: 'Linear – Plan and build products',
          description: 'Linear is a purpose-built tool for planning software.',
          links: ['https://www.linkedin.com/company/linear-app', 'https://x.com/linear'],
        },
      ],
      errors: [],
    }));

    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: 'linear.app' },
      tinyfish,
    });

    expect(research.steps).toEqual({
      website: 'skipped',
      fetch: 'ok',
      news: 'ok',
      agent: 'ok',
    });
    expect(research.summary).toBe('Issue tracking and planning for software teams.');
    expect(research.pricing).toBe('Free: $0 · Basic: $10 per user/month');
    expect(research.openRoles).toBe(12);
    expect(research.linkedinUrl).toBe('https://www.linkedin.com/company/linear-app');
    expect(research.sources).toEqual([
      'https://linear.app',
      'https://linear.app/pricing',
      'https://linear.app/careers',
      'https://x.com/linear',
      'https://techcrunch.com/linear-agents',
    ]);
    expect(getResearchStatus(research)).toBe('DONE');

    // News is searched with what the company does, from the homepage title.
    expect(tinyfish.search).toHaveBeenCalledWith(
      expect.objectContaining({ domainType: 'news', query: '"Linear" Plan and build products' }),
    );

    // The web agent starts from the company's own homepage.
    expect(tinyfish.agentStream).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://linear.app' }),
      undefined,
    );
  });

  it('finds the website with TinyFish Search when the CRM has none', async () => {
    const tinyfish = makeTinyFish();

    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: null },
      tinyfish,
    });

    expect(research.website).toBe('https://linear.app');
    expect(research.websiteWasFound).toBe(true);
    expect(research.steps.website).toBe('ok');
  });

  it('keeps going when the web agent fails and marks the result partial', async () => {
    const tinyfish = makeTinyFish({
      agentStream: vi.fn(async () => ({
        run_id: 'run_2',
        status: 'FAILED' as const,
        num_of_steps: 2,
        result: null,
        error: { message: 'Site blocked the agent', category: 'AGENT_FAILURE' },
      })) as unknown as TinyFishClient['agentStream'],
    });

    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: 'linear.app' },
      tinyfish,
    });

    expect(research.steps.agent).toBe('failed');
    expect(research.errors).toContain('agent: Site blocked the agent');
    // Falls back to the homepage description from Fetch.
    expect(research.summary).toBe('Linear is a purpose-built tool for planning software.');
    expect(research.pricing).toBeNull();
    expect(getResearchStatus(research)).toBe('PARTIAL');
  });

  it('fails cleanly when nothing can be read', async () => {
    const boom = async () => {
      throw new TinyFishError('TinyFish search timed out after 15s', 'search', 'TIMEOUT');
    };
    const tinyfish = makeTinyFish({
      search: vi.fn(boom) as unknown as TinyFishClient['search'],
    });

    const research = await researchCompany({
      company: { id: 'c1', name: 'Ghost Co', domain: null },
      tinyfish,
    });

    expect(research.website).toBeNull();
    expect(research.steps).toEqual({
      website: 'failed',
      fetch: 'skipped',
      news: 'failed',
      agent: 'skipped',
    });
    expect(getResearchStatus(research)).toBe('FAILED');
    expect(tinyfish.fetch).not.toHaveBeenCalled();
    expect(tinyfish.agentStream).not.toHaveBeenCalled();
  });
});

describe('buildNewsQuery', () => {
  it('adds what the company does, so generic names still find the right news', () => {
    expect(buildNewsQuery('Twenty', 'Twenty | #1 Open Source CRM')).toBe(
      '"Twenty" Open Source CRM',
    );
    expect(
      buildNewsQuery('Supabase', 'Supabase | The Postgres Development Platform.'),
    ).toBe('"Supabase" The Postgres Development Platform.');
  });

  it('falls back to the quoted name without a homepage title', () => {
    expect(buildNewsQuery('Linear', null)).toBe('"Linear"');
  });
});

describe('formatters', () => {
  it('says when a company has no public pricing', () => {
    expect(
      formatPricing({ ...FINDINGS, has_public_pricing: false, pricing_plans: [] }),
    ).toBe('No public pricing (contact sales)');
  });

  it('formats news with date and publisher', () => {
    expect(
      formatNews([
        { title: 'Linear raises', url: 'u', date: '2026-11-02T00:00:00Z', publisher: 'Axios' },
      ]),
    ).toBe('2026-11-02 · Linear raises (Axios)');
  });
});

describe('buildCompanyUpdate', () => {
  it("never overwrites a LinkedIn link or domain the rep already entered", async () => {
    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: 'linear.app' },
      tinyfish: makeTinyFish(),
    });

    const data = buildCompanyUpdate({
      company: {
        id: 'c1',
        name: 'Linear',
        domainName: { primaryLinkUrl: 'linear.app' },
        linkedinLink: { primaryLinkUrl: 'https://linkedin.com/company/custom' },
      },
      research,
      researchedAt: '2026-12-14T00:00:00.000Z',
    });

    expect(data).not.toHaveProperty('domainName');
    expect(data).not.toHaveProperty('linkedinLink');
    expect(data).toMatchObject({
      tinyfishStatus: 'DONE',
      tinyfishPricing: 'Free: $0 · Basic: $10 per user/month',
      tinyfishOpenRoles: 12,
      tinyfishResearchedAt: '2026-12-14T00:00:00.000Z',
    });
  });

  it('fills empty domain and LinkedIn fields', async () => {
    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: null },
      tinyfish: makeTinyFish(),
    });

    const data = buildCompanyUpdate({
      company: { id: 'c1', name: 'Linear', domainName: { primaryLinkUrl: '' } },
      research,
      researchedAt: '2026-12-14T00:00:00.000Z',
    });

    expect(data.domainName).toEqual({
      primaryLinkUrl: 'https://linear.app',
      primaryLinkLabel: '',
      secondaryLinks: null,
    });
    expect(data.linkedinLink).toEqual({
      primaryLinkUrl: 'https://www.linkedin.com/company/linear-app',
      primaryLinkLabel: '',
      secondaryLinks: null,
    });
    expect(data.tinyfishNotes).toBeNull();
  });

  it('records what could not be read in TinyFish notes', async () => {
    const research = await researchCompany({
      company: { id: 'c1', name: 'Linear', domain: 'linear.app' },
      tinyfish: makeTinyFish({
        agentStream: vi.fn(async () => ({
          run_id: 'run_3',
          status: 'FAILED' as const,
          num_of_steps: 1,
          result: null,
          error: { message: 'Site blocked the agent' },
        })) as unknown as TinyFishClient['agentStream'],
      }),
    });

    const data = buildCompanyUpdate({
      company: { id: 'c1', name: 'Linear' },
      research,
      researchedAt: '2026-12-14T00:00:00.000Z',
    });

    expect(data.tinyfishStatus).toBe('PARTIAL');
    expect(data.tinyfishNotes).toBe('agent: Site blocked the agent');
  });
});
