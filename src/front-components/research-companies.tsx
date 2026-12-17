import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  enqueueSnackbar,
  type EnqueueSnackbarParams,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';

import {
  FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS,
  LOGIC_FUNCTIONS,
} from 'src/constants/universal-identifiers';
import { type StartResearchResult } from 'src/logic-functions/lib/research-companies-core';

export const buildStartSnackbar = (
  result: StartResearchResult,
): EnqueueSnackbarParams =>
  result.success
    ? { message: result.message, variant: 'success' }
    : { message: result.message, variant: 'error' };

// One click: queue TinyFish research for the selected companies. The rows
// switch to "Researching" right away and fill in as each job finishes.
const ResearchCompanies = () => {
  const recordIds = useSelectedRecordIds();

  const execute = async () => {
    try {
      const result = await new RestApiClient().post<StartResearchResult>(
        `/s${LOGIC_FUNCTIONS.researchCompanies.path}`,
        { recordIds },
      );

      await enqueueSnackbar(buildStartSnackbar(result));
    } catch {
      await enqueueSnackbar({
        message: 'Could not start TinyFish research. Try again in a moment.',
        variant: 'error',
      });
    }
  };

  return <Command execute={execute} />;
};

export default defineFrontComponent({
  universalIdentifier: FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS.researchCompanies,
  name: 'research-companies',
  description: 'Starts TinyFish research on the selected companies',
  component: ResearchCompanies,
  isHeadless: true,
});
