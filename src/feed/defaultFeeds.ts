import type { RssFeedModel } from '../types';
import { addSubscription, getAllSubscriptions, isDbEmpty, removeSubscription, seedSubscriptions } from '../db';
import { applyTopFeedAdditions, getRetiredRevision, getSeedMaxId, setRetiredRevision, setSeedMaxId } from '../preferences';
import { fetchWithTimeout } from './proxy';

// Startup waits on this fetch before showing the feed list, so a slow
// network must not hold it up for long.
const SEED_FETCH_TIMEOUT_MS = 5000;

// Default feeds that died (gone, retired, or now serving a web page instead
// of a feed), removed from public/feeds.json. One list per revision: an
// install drops only the feeds of revisions it has not run yet, so a feed the
// user re-adds after its revision ran is left alone. Add a new list (do not
// extend an old one) whenever more feeds retire.
const RETIRED_BY_REVISION: readonly (readonly string[])[] = [
  // Revision 1 (2026-12-09).
  [
    'https://www.wrc.com/templates/generated/1/raw/en.xml',
    'https://rss.iol.io/gq/all-content-feed',
    'https://freshmenmag.co.za/feed/',
    'https://feeds.24.com/articles/news24/TopStories/rss',
    'https://mdntvlive.com/category/mdn-news/feed/',
    'https://www.codeproject.com/WebServices/ArticleRSS.aspx',
    'https://www.c-sharpcorner.com/rss/latestcontentall.aspx',
    'https://www.c-sharpcorner.com/rss/news.aspx',
    'https://www.runtastic.com/blog/en/category/cardio/feed/',
    'https://www.runtastic.com/blog/en/category/strength/feed/',
    'https://www.runtastic.com/blog/en/category/nutrition/feed/',
    'https://www.runtastic.com/blog/en/category/daily-habits/feed/',
  ],
  // Revision 2: Hacker News refuses requests from Cloudflare (HTTP 419), so
  // the default moved to hnrss.org (seed id 47).
  ['https://news.ycombinator.com/rss'],
  // Revision 3 (2026-12-14): redundant or stale feeds, Hacker News dropped in
  // favour of The Hackers News, and DEV's all-posts feed (hundreds a day)
  // replaced by its top posts of the week (seed id 48).
  [
    'https://hnrss.org/frontpage',
    'https://www.stationx.net/blog/feed/',
    'https://www.syncfusion.com/blogs/category/c-sharp/feed',
    'https://9iceentertainment.com/category/news/feed/',
    'https://sitepoint.com/sitepoint.rss',
    'https://www.sabcnews.com/sabcnews/category/south-africa/feed/',
    'https://dev.to/feed',
  ],
];
export const RETIRED_DEFAULT_FEEDS: readonly string[] = RETIRED_BY_REVISION.flat();
const RETIRED_REVISION = RETIRED_BY_REVISION.length;

// Retired default feeds whose replacement has a new seed id. An install that
// saw the old feed (old id <= its known max id) gets the replacement only if
// it still subscribes to the old URL, so a user who deleted the old feed does
// not get it back under a new id.
export interface MovedDefaultFeed {
  readonly oldId: number;
  readonly oldUrl: string;
  readonly newUrl: string;
}
export const MOVED_DEFAULT_FEEDS: readonly MovedDefaultFeed[] = [
  { oldId: 25, oldUrl: 'https://dev.to/feed', newUrl: 'https://dev.to/api/articles?top=7&per_page=15' },
];

// The default feed list (public/feeds.json) seeds an empty install. Feeds
// added to it later reach existing installs once: each install remembers the
// highest default-feed id it has seen and adds only newer ones, so a default
// feed the user deleted never comes back.
export async function syncDefaultFeeds(): Promise<void> {
  // One tab at a time: two tabs starting together would both see a new
  // default feed as missing and add it twice.
  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request('feeds-default-feeds-sync', runSync);
  } else {
    await runSync();
  }
}

async function runSync(): Promise<void> {
  applyTopFeedAdditions();
  const seed = await loadSeed();
  if (seed.length === 0) return;
  if (await isDbEmpty()) {
    await seedSubscriptions(seed);
  } else {
    const subscribed = new Set((await getAllSubscriptions()).map((f) => f.url));
    for (const feed of newDefaultFeeds(seed, subscribed, getSeedMaxId())) {
      // New ids come from the store: seed ids may already belong to feeds
      // the user added by hand.
      await addSubscription({
        title: feed.title,
        url: feed.url,
        groupId: feed.groupId,
        groupTitle: feed.groupTitle,
        sortOrder: feed.sortOrder,
        suppressHeroImage: feed.suppressHeroImage,
      });
    }
  }
  // Never lower the mark: a stale or rolled-back feeds.json would otherwise
  // make a default feed the user deleted come back later.
  const seedIds = seed.map((f) => f.id).filter((id) => Number.isInteger(id));
  setSeedMaxId(Math.max(getSeedMaxId(), ...seedIds));
  await removeRetiredFeeds(seed);
}

async function removeRetiredFeeds(seed: readonly RssFeedModel[]): Promise<void> {
  const ranRevision = getRetiredRevision();
  if (ranRevision >= RETIRED_REVISION) return;
  // A moved feed's old URL goes only once the seed carries its replacement
  // (offered above). A stale feeds.json would otherwise drop the old feed
  // with nothing in its place, and the replacement would never be offered.
  const seedUrls = new Set(seed.map((f) => f.url));
  if (MOVED_DEFAULT_FEEDS.some((m) => !seedUrls.has(m.newUrl))) return;
  const retiredUrls = RETIRED_BY_REVISION.slice(Math.max(ranRevision, 0)).flat();
  for (const feed of retiredSubscriptions(await getAllSubscriptions(), retiredUrls)) {
    await removeSubscription(feed.id);
  }
  setRetiredRevision(RETIRED_REVISION);
}

export function retiredSubscriptions(
  subscriptions: readonly RssFeedModel[],
  retiredUrls: readonly string[],
): RssFeedModel[] {
  const retired = new Set(retiredUrls);
  return subscriptions.filter((f) => retired.has(f.url));
}

export function newDefaultFeeds(
  seed: readonly RssFeedModel[],
  subscribedUrls: ReadonlySet<string>,
  knownMaxId: number,
  moved: readonly MovedDefaultFeed[] = MOVED_DEFAULT_FEEDS,
): RssFeedModel[] {
  return seed.filter((f) => {
    if (f.id <= knownMaxId || subscribedUrls.has(f.url)) return false;
    const replaced = moved.find((m) => m.newUrl === f.url && m.oldId <= knownMaxId);
    return !replaced || subscribedUrls.has(replaced.oldUrl);
  });
}

async function loadSeed(): Promise<RssFeedModel[]> {
  try {
    const res = await fetchWithTimeout(`${import.meta.env.BASE_URL}feeds.json`, SEED_FETCH_TIMEOUT_MS);
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as RssFeedModel[]) : [];
  } catch {
    // Seed file unavailable (offline first launch): try again next start.
    return [];
  }
}
