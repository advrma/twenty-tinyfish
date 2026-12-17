import {
  type TinyFishAgentStreamHooks,
  type TinyFishClient,
  type TinyFishFetchResult,
  type TinyFishSearchResult,
  TinyFishError,
} from 'src/logic-functions/lib/tinyfish-client';
import {
  findSocialLinks,
  normalizeWebsiteUrl,
  pickOfficialWebsite,
} from 'src/logic-functions/lib/url-utils';

// What the web agent hands back after clicking through the company's site.
export type AgentFindings = {
  one_line_summary: string | null;
  has_public_pricing: boolean;
  pricing_plans: { plan: string; price: string }[];
  pricing_url: string | null;
  open_roles: number | null;
  careers_url: string | null;
};

export type NewsItem = {
  title: string;
  url: string;
  date?: string;
  publisher?: string;
};

export type CompanyResearch = {
  website: string | null;
  websiteWasFound: boolean;
  summary: string | null;
  pricing: string | null;
  openRoles: number | null;
  news: NewsItem[];
  linkedinUrl: string | null;
  xUrl: string | null;
  sources: string[];
  steps: {
    website: 'ok' | 'failed' | 'skipped';
    fetch: 'ok' | 'failed' | 'skipped';
    news: 'ok' | 'failed';
    agent: 'ok' | 'failed' | 'skipped';
  };
  errors: string[];
};

export type CompanyInput = {
  id: string;
  name: string;
  domain: string | null;
};

const NEWS_WINDOW_MINUTES = 60 * 24 * 120; // about four months
const MAX_NEWS_ITEMS = 3;

export const AGENT_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    one_line_summary: {
      type: 'string',
      nullable: true,
    },
    has_public_pricing: { type: 'boolean' },
    pricing_plans: {
      type: 'array',
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          plan: { type: 'string' },
          price: { type: 'string' },
        },
        required: ['plan', 'price'],
      },
    },
    pricing_url: { type: 'string', nullable: true },
    open_roles: { type: 'integer', minimum: 0, nullable: true },
    careers_url: { type: 'string', nullable: true },
  },
  required: ['has_public_pricing', 'pricing_plans'],
  propertyOrdering: [
    'one_line_summary',
    'has_public_pricing',
    'pricing_plans',
    'pricing_url',
    'open_roles',
    'careers_url',
  ],
} as const;

export const buildAgentGoal = (companyName: string) =>
  [
    `You are on the official website of ${companyName}.`,
    '1. In one plain sentence (under 25 words), say what the company sells and who it is for.',
    '2. Find the pricing page through the navigation or the footer. For each plan, record its name and its starting price exactly as shown (for example "$10 per user/month" or "Free"). If pricing is "contact sales" only or there is no pricing page, set has_public_pricing to false and leave pricing_plans empty.',
    '3. Find the careers or jobs page (it may be in the footer or on an external job board such as Ashby, Greenhouse or Lever). Count the open roles listed. If there is no careers page, set open_roles to null.',
    'Return the full URLs of the pricing and careers pages you used. Do not sign up, log in or submit any form.',
  ].join('\n');

// "Twenty | #1 Open Source CRM" → "Twenty" Open Source CRM
export const buildNewsQuery = (
  companyName: string,
  homepageTitle?: string | null,
): string => {
  const name = companyName.trim();
  const nameWords = new Set(name.toLowerCase().split(/\s+/));
  const context = (homepageTitle ?? '')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !nameWords.has(word.toLowerCase()))
    .slice(0, 5)
    .join(' ');

  return context ? `"${name}" ${context}` : `"${name}"`;
};

export const formatPricing = (findings: AgentFindings | null): string | null => {
  if (!findings) {
    return null;
  }

  const plans = Array.isArray(findings.pricing_plans) ? findings.pricing_plans : [];

  if (!findings.has_public_pricing || plans.length === 0) {
    return 'No public pricing (contact sales)';
  }

  return plans
    .map(({ plan, price }) => `${plan.trim()}: ${price.trim()}`)
    .join(' · ');
};

export const formatNews = (news: NewsItem[]): string | null => {
  if (news.length === 0) {
    return null;
  }

  return news
    .map(({ title, date, publisher }) => {
      const prefix = date ? `${date.slice(0, 10)} · ` : '';
      const suffix = publisher ? ` (${publisher})` : '';

      return `${prefix}${title.trim()}${suffix}`;
    })
    .join('\n');
};

const describeError = (step: string, error: unknown) =>
  `${step}: ${error instanceof Error ? error.message : String(error)}`;

// Runs the full live-web research for one company. Search and Fetch are free
// on TinyFish, so they run first and in parallel with the news search; the web
// agent (the only paid call) runs alongside them once we know the website.
export const researchCompany = async ({
  company,
  tinyfish,
  agentHooks,
}: {
  company: CompanyInput;
  tinyfish: TinyFishClient;
  // Live updates from the web agent (its browser view and current step).
  agentHooks?: TinyFishAgentStreamHooks;
}): Promise<CompanyResearch> => {
  const errors: string[] = [];
  const steps: CompanyResearch['steps'] = {
    website: 'skipped',
    fetch: 'skipped',
    news: 'failed',
    agent: 'skipped',
  };

  // 1. Website: use the one in the CRM, or find it with TinyFish Search.
  let website = normalizeWebsiteUrl(company.domain);
  let websiteWasFound = false;

  if (!website) {
    try {
      const { results } = await tinyfish.search({
        query: `${company.name} official website`,
        purpose: `Find the official homepage of the company "${company.name}" to enrich its CRM record.`,
      });

      website = pickOfficialWebsite(results);
      websiteWasFound = website !== null;
      steps.website = website ? 'ok' : 'failed';

      if (!website) {
        errors.push('website: no official website found in search results');
      }
    } catch (error) {
      steps.website = 'failed';
      errors.push(describeError('website', error));
    }
  }

  // 2. In parallel: read the homepage, search recent news, run the web agent.
  const fetchPromise: Promise<TinyFishFetchResult | null> = website
    ? tinyfish
        .fetch({
          urls: [website],
          purpose: `Read ${company.name}'s homepage to summarize what it does and find its social profiles.`,
        })
        .then(({ results, errors: fetchErrors }) => {
          if (results[0]) {
            return results[0];
          }

          throw new TinyFishError(
            fetchErrors[0]?.error ?? 'no content returned',
            'fetch',
          );
        })
    : Promise.resolve(null);

  // News runs once the homepage is read, so a generic name like "Twenty" is
  // searched with what the company does ("Twenty" Open Source CRM). The web
  // agent takes longer than both, so this adds no time to the run.
  const newsPromise = fetchPromise
    .catch(() => null)
    .then((homepage) =>
      tinyfish.search({
        query: buildNewsQuery(company.name, homepage?.title),
        domainType: 'news',
        recencyMinutes: NEWS_WINDOW_MINUTES,
        purpose: `Find recent news about the company ${company.name} for a sales rep.`,
      }),
    );

  const agentPromise = website
    ? tinyfish.agentStream<AgentFindings>(
        {
          url: website,
          goal: buildAgentGoal(company.name),
          outputSchema: AGENT_OUTPUT_SCHEMA as unknown as Record<string, unknown>,
        },
        agentHooks,
      )
    : Promise.resolve(null);

  const [fetchOutcome, newsOutcome, agentOutcome] = await Promise.allSettled([
    fetchPromise,
    newsPromise,
    agentPromise,
  ]);

  let homepage: TinyFishFetchResult | null = null;

  if (fetchOutcome.status === 'fulfilled' && fetchOutcome.value) {
    homepage = fetchOutcome.value;
    steps.fetch = 'ok';
  } else if (fetchOutcome.status === 'rejected') {
    steps.fetch = 'failed';
    errors.push(describeError('fetch', fetchOutcome.reason));
  }

  let news: NewsItem[] = [];

  if (newsOutcome.status === 'fulfilled') {
    steps.news = 'ok';
    news = newsOutcome.value.results
      .slice(0, MAX_NEWS_ITEMS)
      .map((result: TinyFishSearchResult) => ({
        title: result.title,
        url: result.url,
        date: result.date,
        publisher: result.publisher ?? result.site_name,
      }));
  } else {
    errors.push(describeError('news', newsOutcome.reason));
  }

  let findings: AgentFindings | null = null;

  if (agentOutcome.status === 'fulfilled' && agentOutcome.value) {
    const run = agentOutcome.value;

    if (run.status === 'COMPLETED' && run.result) {
      findings = run.result;
      steps.agent = 'ok';
    } else {
      steps.agent = 'failed';
      errors.push(
        `agent: ${run.error?.message ?? 'the run finished without a result'}`,
      );
    }
  } else if (agentOutcome.status === 'rejected') {
    steps.agent = 'failed';
    errors.push(describeError('agent', agentOutcome.reason));
  }

  const socials = findSocialLinks(homepage?.links ?? []);

  const summary =
    findings?.one_line_summary?.trim() ||
    homepage?.description?.trim() ||
    null;

  const sources = [
    website,
    findings?.pricing_url ?? null,
    findings?.careers_url ?? null,
    socials.xUrl,
    ...news.map(({ url }) => url),
  ].filter((url, index, all): url is string =>
    Boolean(url) && all.indexOf(url) === index,
  );

  return {
    website,
    websiteWasFound,
    summary,
    pricing: formatPricing(findings),
    openRoles: findings?.open_roles ?? null,
    news,
    linkedinUrl: socials.linkedinUrl,
    xUrl: socials.xUrl,
    sources,
    steps,
    errors,
  };
};

export type ResearchStatus = 'DONE' | 'PARTIAL' | 'FAILED';

export const getResearchStatus = (research: CompanyResearch): ResearchStatus => {
  const { fetch, agent, news } = research.steps;
  const succeeded = [fetch, agent, news].filter((step) => step === 'ok').length;

  if (succeeded === 0) {
    return 'FAILED';
  }

  return fetch === 'ok' && agent === 'ok' && news === 'ok' ? 'DONE' : 'PARTIAL';
};
