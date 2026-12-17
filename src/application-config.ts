import { defineApplication } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  category: 'Enrichment',
  logo: 'public/logo.svg',
  websiteUrl: 'https://www.tinyfish.ai',
  // Logic functions may only call TinyFish (plus Twenty itself).
  allowedOutboundHosts: [
    'api.search.tinyfish.ai',
    'api.fetch.tinyfish.ai',
    'agent.tinyfish.ai',
  ],
  billing: {
    description:
      'TinyFish Search and Fetch are free within daily allowances. Each web agent run (pricing and careers pages) is billed to your TinyFish wallet.',
  },
  serverVariables: {
    TINYFISH_API_KEY: {
      description:
        'Your TinyFish API key from agent.tinyfish.ai/api-keys. Used for Search, Fetch and the web agent.',
      isSecret: true,
      isRequired: true,
    },
  },
});
