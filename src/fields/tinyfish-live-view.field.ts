import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { FIELD_UNIVERSAL_IDENTIFIERS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: FIELD_UNIVERSAL_IDENTIFIERS.tinyfishLiveView,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.LINKS,
  name: 'tinyfishLiveView',
  label: 'Watch live',
  description:
    "Link to the TinyFish web agent's live browser while it researches this company. Cleared when the run ends.",
  icon: 'IconPlayerPlay',
  isNullable: true,
});
