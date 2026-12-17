import {
  defineCommandMenuItem,
  isSelectAll,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIERS,
  FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS,
} from 'src/constants/universal-identifiers';

// The one-click entry point: select companies (or open one) and press the
// pinned "TinyFish" button, or pick "Research with TinyFish" in Cmd+K.
export default defineCommandMenuItem({
  universalIdentifier: COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIERS.researchCompanies,
  label: 'Research with TinyFish',
  shortLabel: 'TinyFish',
  isPinned: true,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  frontComponentUniversalIdentifier:
    FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS.researchCompanies,
  conditionalAvailabilityExpression: !isSelectAll,
});
