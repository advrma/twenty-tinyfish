import { type CoreApiClient } from 'twenty-client-sdk/core';

import { toLinks, updateCompany } from 'src/logic-functions/lib/company-records';
import { type TinyFishAgentStreamHooks } from 'src/logic-functions/lib/tinyfish-client';

const MAX_ACTIVITY_LENGTH = 140;

// Writes the web agent's live browser link and its current step onto the
// company while the run is going, so a rep can watch it work from the table.
// Writes go out one at a time (never racing the final result) and step
// updates are throttled so a chatty run doesn't flood the API.
export const createLiveUpdates = ({
  client,
  recordId,
  minIntervalMs = 2_500,
  now = () => Date.now(),
}: {
  client: CoreApiClient;
  recordId: string;
  minIntervalMs?: number;
  now?: () => number;
}): { hooks: TinyFishAgentStreamHooks; settle: () => Promise<void> } => {
  let queue: Promise<void> = Promise.resolve();
  let lastActivityAt = Number.NEGATIVE_INFINITY;
  let closed = false;

  const write = (data: Record<string, unknown>) => {
    queue = queue
      .then(() => (closed ? undefined : updateCompany({ client, recordId, data })))
      .catch(() => undefined);

    return queue;
  };

  return {
    hooks: {
      onWaiting: () =>
        write({ tinyfishActivity: 'Waiting for a free TinyFish browser' }),
      onStreamingUrl: (streamingUrl) => {
        lastActivityAt = now();

        return write({
          tinyfishLiveView: toLinks(streamingUrl, 'Watch live'),
          tinyfishActivity: 'Opening the website',
        });
      },
      onProgress: (purpose) => {
        const text = purpose.trim();

        if (!text || now() - lastActivityAt < minIntervalMs) {
          return;
        }

        lastActivityAt = now();

        return write({
          tinyfishActivity:
            text.length > MAX_ACTIVITY_LENGTH
              ? `${text.slice(0, MAX_ACTIVITY_LENGTH - 1)}…`
              : text,
        });
      },
    },
    // Waits for pending live writes and stops new ones, so the final result
    // is always the last thing written to the record.
    settle: async () => {
      await queue;
      closed = true;
    },
  };
};
