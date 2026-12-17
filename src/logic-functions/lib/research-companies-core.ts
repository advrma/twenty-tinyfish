import { type CoreApiClient } from 'twenty-client-sdk/core';

import {
  buildCompanyUpdate,
  type CompanyNode,
  EMPTY_LINKS,
  readCompanies,
  setCompaniesStatus,
  updateCompany,
} from 'src/logic-functions/lib/company-records';
import { createLiveUpdates } from 'src/logic-functions/lib/live-updates';
import {
  getResearchStatus,
  researchCompany,
  type ResearchStatus,
} from 'src/logic-functions/lib/research-company';
import { type TinyFishClient } from 'src/logic-functions/lib/tinyfish-client';

// Each company gets its own background job, because the web agent can take a
// couple of minutes per site. This cap keeps one click from draining a
// TinyFish wallet by accident.
export const MAX_COMPANIES_PER_RUN = 25;

export type CompanyOutcome = {
  recordId: string;
  name: string;
  status: ResearchStatus;
  updatedFields: string[];
  errors: string[];
};

export type StartResearchResult = {
  success: boolean;
  queued: number;
  message: string;
};

export type EnqueueResearchJobs = (companyIds: string[]) => Promise<void>;

const plural = (count: number) => (count === 1 ? 'company' : 'companies');

// Step 1 (fast, called by the button): validate the selection, flip every row
// to "Researching" so the table shows progress, and queue one job per company.
export const startResearch = async ({
  recordIds,
  client,
  enqueue,
}: {
  recordIds: string[];
  client: CoreApiClient;
  enqueue: EnqueueResearchJobs;
}): Promise<StartResearchResult> => {
  const uniqueIds = [...new Set(recordIds.filter(Boolean))];

  if (uniqueIds.length === 0) {
    return { success: false, queued: 0, message: 'Select at least one company.' };
  }

  if (uniqueIds.length > MAX_COMPANIES_PER_RUN) {
    return {
      success: false,
      queued: 0,
      message: `Select up to ${MAX_COMPANIES_PER_RUN} companies at a time.`,
    };
  }

  const companies = await readCompanies({ client, recordIds: uniqueIds });
  const ids = companies.map(({ id }) => id);

  if (ids.length === 0) {
    return { success: false, queued: 0, message: 'The selected companies could not be found.' };
  }

  await setCompaniesStatus({ client, recordIds: ids, status: 'RESEARCHING' });

  try {
    await enqueue(ids);
  } catch (error) {
    await setCompaniesStatus({ client, recordIds: ids, status: 'FAILED' }).catch(
      () => undefined,
    );
    throw error;
  }

  return {
    success: true,
    queued: ids.length,
    message: `TinyFish is researching ${ids.length} ${plural(ids.length)} on the live web. Rows update as each one finishes.`,
  };
};

// Step 2 (one background job per company): research on the live web and write
// the results back to the record.
export const researchOneCompany = async ({
  companyId,
  client,
  tinyfish,
  now = () => new Date(),
  company: preloaded,
}: {
  companyId: string;
  client: CoreApiClient;
  tinyfish: TinyFishClient;
  now?: () => Date;
  company?: CompanyNode;
}): Promise<CompanyOutcome> => {
  const company =
    preloaded ?? (await readCompanies({ client, recordIds: [companyId] }))[0];

  if (!company) {
    return {
      recordId: companyId,
      name: '',
      status: 'FAILED',
      updatedFields: [],
      errors: ['Company not found'],
    };
  }

  const name = company.name?.trim() || 'Unnamed company';
  const live = createLiveUpdates({ client, recordId: company.id });

  try {
    const research = await researchCompany({
      company: {
        id: company.id,
        name,
        domain: company.domainName?.primaryLinkUrl ?? null,
      },
      tinyfish,
      agentHooks: live.hooks,
    });

    await live.settle();

    const data = buildCompanyUpdate({
      company,
      research,
      researchedAt: now().toISOString(),
    });

    await updateCompany({ client, recordId: company.id, data });

    return {
      recordId: company.id,
      name,
      status: getResearchStatus(research),
      updatedFields: Object.keys(data),
      errors: research.errors,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    await live.settle();
    await updateCompany({
      client,
      recordId: company.id,
      data: {
        tinyfishStatus: 'FAILED',
        tinyfishNotes: message,
        tinyfishLiveView: EMPTY_LINKS,
        tinyfishActivity: null,
      },
    }).catch(() => undefined);

    return {
      recordId: company.id,
      name,
      status: 'FAILED',
      updatedFields: [],
      errors: [message],
    };
  }
};
