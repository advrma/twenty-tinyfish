import { type CoreApiClient } from 'twenty-client-sdk/core';

import {
  type CompanyResearch,
  formatNews,
  getResearchStatus,
} from 'src/logic-functions/lib/research-company';

export type CompanyNode = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  linkedinLink?: { primaryLinkUrl?: string | null } | null;
};

export type TinyFishStatus = 'RESEARCHING' | 'DONE' | 'PARTIAL' | 'FAILED';

export const readCompanies = async ({
  client,
  recordIds,
}: {
  client: CoreApiClient;
  recordIds: string[];
}): Promise<CompanyNode[]> => {
  if (recordIds.length === 0) {
    return [];
  }

  const result = (await client.query({
    companies: {
      __args: { filter: { id: { in: recordIds } }, first: recordIds.length },
      edges: {
        node: {
          id: true,
          name: true,
          domainName: { primaryLinkUrl: true },
          linkedinLink: { primaryLinkUrl: true },
        },
      },
    },
  })) as { companies?: { edges?: { node: CompanyNode }[] } };

  return (result.companies?.edges ?? [])
    .map((edge) => edge?.node)
    .filter((node): node is CompanyNode => Boolean(node?.id));
};

export const setCompaniesStatus = async ({
  client,
  recordIds,
  status,
}: {
  client: CoreApiClient;
  recordIds: string[];
  status: TinyFishStatus;
}) => {
  if (recordIds.length === 0) {
    return;
  }

  await client.mutation({
    updateCompanies: {
      __args: {
        filter: { id: { in: recordIds } },
        data: { tinyfishStatus: status },
      },
      id: true,
    },
  });
};

const isEmptyLink = (link?: { primaryLinkUrl?: string | null } | null) =>
  !link?.primaryLinkUrl?.trim();

// Twenty's LINKS fields take the full composite value.
export const toLinks = (url: string, label = '') => ({
  primaryLinkUrl: url,
  primaryLinkLabel: label,
  secondaryLinks: null,
});

export const EMPTY_LINKS = toLinks('');

// Maps research results onto the record. TinyFish fields are always
// refreshed; the standard Domain and LinkedIn fields are only filled when
// they are empty, so the app never overwrites what a rep typed in.
export const buildCompanyUpdate = ({
  company,
  research,
  researchedAt,
}: {
  company: CompanyNode;
  research: CompanyResearch;
  researchedAt: string;
}): Record<string, unknown> => {
  const data: Record<string, unknown> = {
    tinyfishStatus: getResearchStatus(research),
    tinyfishSummary: research.summary,
    tinyfishPricing: research.pricing,
    tinyfishOpenRoles: research.openRoles,
    tinyfishLatestNews: formatNews(research.news),
    tinyfishSources: research.sources,
    tinyfishResearchedAt: researchedAt,
    tinyfishNotes:
      research.errors.length > 0 ? research.errors.join('\n') : null,
    // The live view and current step only make sense while the agent runs.
    tinyfishLiveView: EMPTY_LINKS,
    tinyfishActivity: null,
  };

  if (isEmptyLink(company.domainName) && research.website) {
    data.domainName = toLinks(research.website);
  }

  if (isEmptyLink(company.linkedinLink) && research.linkedinUrl) {
    data.linkedinLink = toLinks(research.linkedinUrl);
  }

  return data;
};

export const updateCompany = async ({
  client,
  recordId,
  data,
}: {
  client: CoreApiClient;
  recordId: string;
  data: Record<string, unknown>;
}) => {
  await client.mutation({
    updateCompany: { __args: { id: recordId, data }, id: true },
  });
};
