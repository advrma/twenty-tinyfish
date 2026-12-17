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
import { setCompaniesStatus } from 'src/logic-functions/lib/company-records';

// Background job: research one company on the live web and write the
// results to its record. Queued by research-companies.
const handler = async ({
  companyId,
}: {
  companyId?: string;
}): Promise<CompanyOutcome> => {
  const client = new CoreApiClient();
  const tinyfish = getTinyFishClient();

  if (!companyId) {
    return {
      recordId: '',
      name: '',
      status: 'FAILED',
      updatedFields: [],
      errors: ['No company id in the job payload'],
    };
  }

  if (!tinyfish) {
    await setCompaniesStatus({ client, recordIds: [companyId], status: 'FAILED' });

    return {
      recordId: companyId,
      name: '',
      status: 'FAILED',
      updatedFields: [],
      errors: [MISSING_API_KEY_MESSAGE],
    };
  }

  return researchOneCompany({ companyId, client, tinyfish });
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTIONS.researchCompanyJob.universalIdentifier,
  name: 'research-company-job',
  description:
    'Background job: research one Company on the live web with TinyFish and write the results to the record.',
  timeoutSeconds: 900,
  handler,
});
