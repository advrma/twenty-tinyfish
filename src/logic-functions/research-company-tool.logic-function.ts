import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTIONS } from 'src/constants/universal-identifiers';
import {
  getTinyFishClient,
  MISSING_API_KEY_MESSAGE,
} from 'src/logic-functions/lib/get-tinyfish-client';
import {
  type CompanyOutcome,
  researchOneCompany,
} from 'src/logic-functions/lib/research-companies-core';

// The same research, exposed as a tool so Twenty's AI chat and agents can say
// "research Acme with TinyFish" and get the record filled in.
const handler = async ({
  companyId,
}: {
  companyId?: string;
}): Promise<CompanyOutcome | { status: 'FAILED'; errors: string[] }> => {
  const tinyfish = getTinyFishClient();

  if (!tinyfish) {
    return { status: 'FAILED', errors: [MISSING_API_KEY_MESSAGE] };
  }

  if (!companyId) {
    return { status: 'FAILED', errors: ['companyId is required'] };
  }

  return researchOneCompany({
    companyId,
    client: new CoreApiClient(),
    tinyfish,
  });
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTIONS.researchCompanyTool.universalIdentifier,
  name: 'tinyfish_research_company',
  description:
    "Research one Company record on the live web with TinyFish. Searches the web for the company, reads its homepage, finds recent news, and sends a web agent to click through its pricing and careers pages. Writes a summary, pricing, open roles, latest news and sources back to the record. Use it when the user asks to research, look up or enrich a company. Takes up to about three minutes.",
  timeoutSeconds: 900,
  handler,
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        companyId: {
          type: 'string',
          description: 'The id of the Company record to research.',
        },
      },
      required: ['companyId'],
      additionalProperties: false,
    },
  },
});
