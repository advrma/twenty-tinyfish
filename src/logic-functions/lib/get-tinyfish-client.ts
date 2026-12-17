import {
  createTinyFishClient,
  type TinyFishClient,
} from 'src/logic-functions/lib/tinyfish-client';

export const MISSING_API_KEY_MESSAGE =
  'TINYFISH_API_KEY is not set. Add your TinyFish API key (agent.tinyfish.ai/api-keys) in Settings → Applications → TinyFish.';

export const getTinyFishClient = (): TinyFishClient | null => {
  const apiKey = process.env.TINYFISH_API_KEY?.trim();

  return apiKey ? createTinyFishClient({ apiKey }) : null;
};
