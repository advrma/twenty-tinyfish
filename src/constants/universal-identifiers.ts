export const APP_DISPLAY_NAME = 'TinyFish';
export const APP_DESCRIPTION =
  'Research companies on the live web with TinyFish. One click searches the web, reads the company site, and sends a web agent to click through its pricing and careers pages, then writes what it found back to the record.';

export const APPLICATION_UNIVERSAL_IDENTIFIER =
  'cc10b95e-04a4-4eb1-88e1-0f7ec79463c8';
export const DEFAULT_ROLE_UNIVERSAL_IDENTIFIER =
  '1e9f940a-06ba-4707-8ff1-18b6746f5485';
export const HEALTH_CHECK_UNIVERSAL_IDENTIFIER =
  'cf64a0e2-d811-404e-a38d-1f5c20c82288';

export const LOGIC_FUNCTIONS = {
  researchCompanies: {
    universalIdentifier: '3ced5354-5fd6-4288-974e-ea7f1fdc8091',
    path: '/tinyfish/research-companies',
  },
  researchCompanyJob: {
    universalIdentifier: '031e10cd-2fc1-466c-bb0f-13f09efb7a0c',
  },
  researchCompanyTool: {
    universalIdentifier: '9f259cda-4439-4685-ae69-8ab5577707c5',
  },
} as const;

export const FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS = {
  researchCompanies: '3057e80e-2891-4cf4-b547-d81c17db0f32',
} as const;

export const COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIERS = {
  researchCompanies: 'b3ed47fc-9ed6-4e52-916f-e396fde75dd0',
} as const;

export const FIELD_UNIVERSAL_IDENTIFIERS = {
  tinyfishStatus: 'e3da900b-78da-4b37-b035-cc0cc9d5f1b5',
  tinyfishSummary: '93e9cc42-5253-4e37-9ea2-a0fe1c814da7',
  tinyfishPricing: '3fae1bb7-d395-49ec-88eb-5614d43bd632',
  tinyfishOpenRoles: 'a83a0513-60a3-4ca7-9d04-36d27a715490',
  tinyfishLatestNews: '9914e5a2-3f67-41ae-87b1-7e6924bcfa6a',
  tinyfishSources: '067d15d9-6424-43ca-87c7-ab70d5003d8b',
  tinyfishResearchedAt: 'b87fcbb7-f2b1-4a5d-9327-14229a6aa4c1',
  tinyfishNotes: 'c32b210f-7baf-4b27-a709-b81bc97d9544',
  tinyfishLiveView: '8fcbf492-6b49-4f64-8b5f-08ce3b420315',
  tinyfishActivity: '9e3babc6-57f3-4347-ad67-d97bfdc88803',
} as const;

export const VIEW_UNIVERSAL_IDENTIFIERS = {
  researchedCompanies: 'a4958720-26ab-4645-b10b-008ee918af3b',
} as const;

export const VIEW_FIELD_UNIVERSAL_IDENTIFIERS = {
  name: '64ce034e-374d-4668-ba44-c182c53d1671',
  domainName: 'c476beae-0c1f-46cd-b638-10b12e16b8e4',
  tinyfishStatus: '9df58e94-e211-43df-ad75-488d4d930549',
  tinyfishSummary: '7e0f840e-4e9e-484b-9c9b-2b93ab6ec735',
  tinyfishPricing: '572f3ad6-72cc-4b9e-9883-8805c7083372',
  tinyfishOpenRoles: '6551dbb7-85e3-4b67-97b1-d8f7bf03a5e7',
  tinyfishLatestNews: '1d6db863-aa46-4a23-9cd2-fde8f37162ef',
  linkedinLink: '12962c8e-82d0-47e7-a7de-37660c819b88',
  tinyfishSources: 'df6ad773-6cf3-44bd-9d51-adf9aac0483c',
  tinyfishResearchedAt: 'c91081c4-fef3-4ca9-b561-edbcc3282a63',
  tinyfishNotes: 'eb73eae0-4cff-4deb-a10a-e0b1e9fbc1ca',
  tinyfishLiveView: '6bfb3439-d718-487b-8610-f2aa0d408f54',
  tinyfishActivity: '10e35314-c700-4348-938e-0486ab98c7c9',
} as const;

export const NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIERS = {
  researchedCompanies: '73563c79-0c83-4930-997d-238dbe344721',
} as const;
