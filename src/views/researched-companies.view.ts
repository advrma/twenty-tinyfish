import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  ViewType,
} from 'twenty-sdk/define';

import {
  FIELD_UNIVERSAL_IDENTIFIERS,
  VIEW_FIELD_UNIVERSAL_IDENTIFIERS,
  VIEW_UNIVERSAL_IDENTIFIERS,
} from 'src/constants/universal-identifiers';

const COMPANY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company;

// A companies table with the TinyFish columns up front, so a rep can select
// rows, hit "Research with TinyFish" and watch the columns fill in.
export default defineView({
  universalIdentifier: VIEW_UNIVERSAL_IDENTIFIERS.researchedCompanies,
  name: 'TinyFish research',
  icon: 'IconWorldSearch',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  type: ViewType.TABLE,
  fields: [
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.name,
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.domainName,
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishStatus,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishStatus,
      position: 2,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishActivity,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishActivity,
      position: 3,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishLiveView,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishLiveView,
      position: 4,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishSummary,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishSummary,
      position: 5,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishPricing,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishPricing,
      position: 6,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishOpenRoles,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishOpenRoles,
      position: 7,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishLatestNews,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishLatestNews,
      position: 8,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.linkedinLink,
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.linkedinLink.universalIdentifier,
      position: 9,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishSources,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishSources,
      position: 10,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishResearchedAt,
      fieldMetadataUniversalIdentifier:
        FIELD_UNIVERSAL_IDENTIFIERS.tinyfishResearchedAt,
      position: 11,
      isVisible: true,
    },
    {
      universalIdentifier: VIEW_FIELD_UNIVERSAL_IDENTIFIERS.tinyfishNotes,
      fieldMetadataUniversalIdentifier: FIELD_UNIVERSAL_IDENTIFIERS.tinyfishNotes,
      position: 12,
      isVisible: true,
    },
  ],
});
