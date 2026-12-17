import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  defineLogicFunction,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';
import { enqueueJobs, type RoutePayload } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTIONS } from 'src/constants/universal-identifiers';
import {
  getTinyFishClient,
  MISSING_API_KEY_MESSAGE,
} from 'src/logic-functions/lib/get-tinyfish-client';
import {
  startResearch,
  type StartResearchResult,
} from 'src/logic-functions/lib/research-companies-core';

type ResearchCompaniesInput = {
  recordIds?: string[];
  records?: { id?: string }[] | string;
};

const toRecordIds = (input: ResearchCompaniesInput): string[] => {
  if (Array.isArray(input.recordIds)) {
    return input.recordIds.filter((id): id is string => typeof id === 'string');
  }

  if (typeof input.records === 'string') {
    return [input.records];
  }

  if (Array.isArray(input.records)) {
    return input.records
      .map((record) => record?.id)
      .filter((id): id is string => typeof id === 'string');
  }

  return [];
};

// One job per company, started a few seconds apart so a big selection
// doesn't hit TinyFish all at once.
const enqueueResearchJobs = async (companyIds: string[]) => {
  const batch = Date.now();

  await enqueueJobs({
    logicFunctionUniversalIdentifier:
      LOGIC_FUNCTIONS.researchCompanyJob.universalIdentifier,
    jobs: companyIds.map((companyId) => ({
      jobId: `tinyfish-research-${companyId}-${batch}`,
      payload: { companyId },
    })),
    limiter: { max: 12, durationMs: 60_000 },
  });
};

// Called by the "Research with TinyFish" command (HTTP route) and by
// workflows. Returns right away; the research runs as background jobs and
// each row updates when its job finishes.
const handler = async (
  payload: RoutePayload | ResearchCompaniesInput,
): Promise<StartResearchResult> => {
  const input = (
    'body' in payload && payload.body ? payload.body : payload
  ) as ResearchCompaniesInput;

  if (!getTinyFishClient()) {
    return { success: false, queued: 0, message: MISSING_API_KEY_MESSAGE };
  }

  return startResearch({
    recordIds: toRecordIds(input),
    client: new CoreApiClient(),
    enqueue: enqueueResearchJobs,
  });
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTIONS.researchCompanies.universalIdentifier,
  name: 'research-companies',
  description:
    'Start TinyFish research on the selected Company records. Marks them as Researching and queues one background job per company.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: LOGIC_FUNCTIONS.researchCompanies.path,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Research with TinyFish',
    icon: 'IconWorldSearch',
    inputSchema: [
      {
        type: 'object',
        properties: {
          records: {
            type: 'records',
            objectUniversalIdentifier:
              STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
            label: 'Companies',
          },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean', label: 'Success' },
          queued: { type: 'number', label: 'Queued' },
          message: { type: 'string', label: 'Message' },
        },
      },
    ],
  },
});
