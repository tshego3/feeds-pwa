import type { RssFeedModel } from '../types';
import { addSubscription, getAllSubscriptions, isDbEmpty, removeSubscription, seedSubscriptions } from '../db';
import { getRetiredRevision, getSeedMaxId, setRetiredRevision, setSeedMaxId } from '../preferences';
import { fetchWithTimeout } from './proxy';

// Startup waits on this fetch before showing the feed list, so a slow
// network must not hold it up for long.
const SEED_FETCH_TIMEOUT_MS = 5000;

// Default feeds that died (gone, retired, or now serving a web page instead
// of a feed), removed from public/feeds.json on 2026-12-09. Installs that
// still subscribe to them drop them once; bump RETIRED_REVISION whenever this
// list grows. A feed the user re-adds afterwards is left alone.
export const RETIRED_DEFAULT_FEEDS: readonly string[] = [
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
];
const RETIRED_REVISION = 1;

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
  await removeRetiredFeeds();
}

async function removeRetiredFeeds(): Promise<void> {
  if (getRetiredRevision() >= RETIRED_REVISION) return;
  for (const feed of retiredSubscriptions(await getAllSubscriptions(), RETIRED_DEFAULT_FEEDS)) {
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
): RssFeedModel[] {
  return seed.filter((f) => f.id > knownMaxId && !subscribedUrls.has(f.url));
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
