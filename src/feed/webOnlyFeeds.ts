// Sources that cannot be read as a feed, so the app links to their web page
// instead of fetching them:
// - Reddit answers anonymous .rss requests with 429/403/an empty "Not Found"
//   feed, and sends X-Frame-Options: SAMEORIGIN, so it cannot show in the
//   in-app viewer either.
// - LCS Issue search (known D365 issues and hotfixes) needs a Lifecycle
//   Services sign-in and has no feed.
// - The Dynamics 365 Community forums have no feed.
// The last two are the issue-monitoring tools the MB-500 course points to.

export interface WebOnlyPage {
  /** The page to open. */
  readonly url: string;
  /** Who runs it, e.g. "Reddit". */
  readonly site: string;
  /** Short name for the button, e.g. "r/csharp". */
  readonly label: string;
  /** One sentence on why it opens on the web. */
  readonly reason: string;
}

const REDDIT_HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com']);
const SUBREDDIT_FEED_PATH = /^\/r\/([A-Za-z0-9_]{2,21})(?:\/(new|hot|top|rising))?\/?\.rss$/;

// The web page to open for a web-only source, or null for a normal feed.
export function webPageForFeed(feedUrl: string): WebOnlyPage | null {
  let url: URL;
  try {
    url = new URL(feedUrl);
  } catch {
    // Not a valid URL: treat it as a normal feed and let fetching report it.
    return null;
  }
  if (REDDIT_HOSTS.has(url.hostname)) return redditPage(url);
  if (url.hostname === 'fix.lcs.dynamics.com') {
    return {
      url: 'https://fix.lcs.dynamics.com/Issue/Search',
      site: 'Lifecycle Services',
      label: 'Issue search',
      reason: 'Search known issues, hotfixes and workarounds. It needs your Lifecycle Services sign-in and has no feed.',
    };
  }
  if (url.hostname === 'community.dynamics.com') {
    return {
      url: feedUrl,
      site: 'Dynamics 365 Community',
      label: 'Dynamics 365 Community',
      reason: 'Forums and blogs from Dynamics 365 experts and peers. The community has no feed.',
    };
  }
  return null;
}

function redditPage(url: URL): WebOnlyPage | null {
  const match = SUBREDDIT_FEED_PATH.exec(url.pathname);
  if (!match) return null;
  return {
    url: `https://www.reddit.com/r/${match[1]}/${match[2] ?? ''}`,
    site: 'Reddit',
    label: `r/${match[1]}`,
    reason: 'Reddit does not allow its posts to be read inside other apps.',
  };
}
