import { type TinyFishSearchResult } from 'src/logic-functions/lib/tinyfish-client';

// Sites that show up for "<company> official website" but are never the
// company's own homepage.
const NOT_OFFICIAL_HOSTS = [
  'linkedin.com',
  'wikipedia.org',
  'crunchbase.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'instagram.com',
  'youtube.com',
  'github.com',
  'glassdoor.com',
  'indeed.com',
  'bloomberg.com',
  'pitchbook.com',
  'ycombinator.com',
  'producthunt.com',
  'g2.com',
  'capterra.com',
  'zoominfo.com',
  'apollo.io',
  'tracxn.com',
  'cbinsights.com',
];

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
};

const isHostOrSubdomain = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

// Turns whatever the CRM stores ("linear.app", "https://www.linear.app/",
// "http://linear.app/about") into a clean https homepage URL.
export const normalizeWebsiteUrl = (
  value: string | null | undefined,
): string | null => {
  const trimmed = value?.trim();

  if (!trimmed) {
    return null;
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(withProtocol);

    if (!url.hostname.includes('.')) {
      return null;
    }

    return `https://${url.hostname.toLowerCase()}`;
  } catch {
    return null;
  }
};

export const pickOfficialWebsite = (
  results: TinyFishSearchResult[],
): string | null => {
  for (const result of results) {
    const host = hostOf(result.url);

    if (!host) {
      continue;
    }

    const isDirectory = NOT_OFFICIAL_HOSTS.some((domain) =>
      isHostOrSubdomain(host, domain),
    );

    if (!isDirectory) {
      return normalizeWebsiteUrl(result.url);
    }
  }

  return null;
};

export const findSocialLinks = (
  links: string[],
): { linkedinUrl: string | null; xUrl: string | null } => {
  let linkedinUrl: string | null = null;
  let xUrl: string | null = null;

  for (const link of links) {
    const host = hostOf(link);

    if (!host) {
      continue;
    }

    if (
      !linkedinUrl &&
      isHostOrSubdomain(host, 'linkedin.com') &&
      /\/company\/[^/?#]+/i.test(link)
    ) {
      linkedinUrl = link.split(/[?#]/)[0];
    }

    if (
      !xUrl &&
      (isHostOrSubdomain(host, 'x.com') ||
        isHostOrSubdomain(host, 'twitter.com'))
    ) {
      const path = new URL(link).pathname.split('/').filter(Boolean);
      const handle = path[0];
      const isProfile =
        path.length === 1 &&
        handle !== undefined &&
        !['intent', 'share', 'home', 'i', 'search'].includes(
          handle.toLowerCase(),
        );

      if (isProfile) {
        xUrl = `https://x.com/${handle}`;
      }
    }

    if (linkedinUrl && xUrl) {
      break;
    }
  }

  return { linkedinUrl, xUrl };
};
