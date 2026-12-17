import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { FIELD_UNIVERSAL_IDENTIFIERS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: FIELD_UNIVERSAL_IDENTIFIERS.tinyfishStatus,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'tinyfishStatus',
  label: 'TinyFish',
  description: 'Status of the latest TinyFish research run for this company.',
  icon: 'IconWorldSearch',
  isNullable: true,
  options: [
    {
      value: 'RESEARCHING',
      label: 'Researching',
      color: 'blue',
      position: 0,
      description: 'TinyFish is on the live web researching this company.',
    },
    {
      value: 'DONE',
      label: 'Done',
      color: 'green',
      position: 1,
      description: 'Search, Fetch and the web agent all finished.',
    },
    {
      value: 'PARTIAL',
      label: 'Partial',
      color: 'amber',
      position: 2,
      description: 'Some steps finished. The rest could not be read.',
    },
    {
      value: 'FAILED',
      label: 'Failed',
      color: 'red',
      position: 3,
      description: 'TinyFish could not research this company.',
    },
  ],
});
