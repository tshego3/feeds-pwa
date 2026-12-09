// Feeds whose site refuses both feed readers and embedding. Reddit answers
// anonymous .rss requests with 429/403/an empty "Not Found" feed, and sends
// X-Frame-Options: SAMEORIGIN, so it cannot show in the in-app viewer either.
// The app links to the web page instead of fetching these.

const REDDIT_HOSTS = new Set(['reddit.com', 'www.reddit.com', 'old.reddit.com']);
const SUBREDDIT_FEED_PATH = /^\/r\/([A-Za-z0-9_]{2,21})(?:\/(new|hot|top|rising))?\/?\.rss$/;

// The web page to open for a web-only feed, or null for a normal feed.
export function webPageForFeed(feedUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(feedUrl);
  } catch {
    // Not a valid URL: treat it as a normal feed and let fetching report it.
    return null;
  }
  if (!REDDIT_HOSTS.has(url.hostname)) return null;
  const match = SUBREDDIT_FEED_PATH.exec(url.pathname);
  return match ? `https://www.reddit.com/r/${match[1]}/${match[2] ?? ''}` : null;
}
