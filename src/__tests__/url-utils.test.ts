import { describe, expect, it } from 'vitest';

import {
  findSocialLinks,
  normalizeWebsiteUrl,
  pickOfficialWebsite,
} from 'src/logic-functions/lib/url-utils';

const result = (url: string) => ({
  position: 1,
  site_name: '',
  title: '',
  snippet: '',
  url,
});

describe('normalizeWebsiteUrl', () => {
  it.each([
    ['linear.app', 'https://linear.app'],
    ['https://www.Linear.app/about', 'https://www.linear.app'],
    ['http://linear.app', 'https://linear.app'],
    ['  ', null],
    [null, null],
    ['not a domain', null],
  ])('%s → %s', (input, expected) => {
    expect(normalizeWebsiteUrl(input)).toBe(expected);
  });
});

describe('pickOfficialWebsite', () => {
  it('skips directories and social sites', () => {
    expect(
      pickOfficialWebsite([
        result('https://www.linkedin.com/company/linear'),
        result('https://en.wikipedia.org/wiki/Linear'),
        result('https://www.crunchbase.com/organization/linear'),
        result('https://linear.app/'),
      ]),
    ).toBe('https://linear.app');
  });

  it('returns null when every result is a directory', () => {
    expect(pickOfficialWebsite([result('https://x.com/linear')])).toBeNull();
  });
});

describe('findSocialLinks', () => {
  it('finds the company LinkedIn page and X profile, ignoring share links', () => {
    expect(
      findSocialLinks([
        'https://twitter.com/intent/tweet?text=hi',
        'https://www.linkedin.com/shareArticle?url=x',
        'https://www.linkedin.com/company/linear-app/?trk=footer',
        'https://twitter.com/linear',
      ]),
    ).toEqual({
      linkedinUrl: 'https://www.linkedin.com/company/linear-app/',
      xUrl: 'https://x.com/linear',
    });
  });

  it('returns nulls when there are no social links', () => {
    expect(findSocialLinks(['https://linear.app/pricing'])).toEqual({
      linkedinUrl: null,
      xUrl: null,
    });
  });
});
