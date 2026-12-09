import { describe, it, expect } from 'vitest';
import type { RssFeedModel } from '../types';
import { newDefaultFeeds, retiredSubscriptions, RETIRED_DEFAULT_FEEDS } from './defaultFeeds';

const feed = (id: number, url: string): RssFeedModel => ({ id, title: url, url, sortOrder: id, suppressHeroImage: false });
const seed = [feed(1, 'https://a/rss'), feed(45, 'https://b/rss'), feed(46, 'https://news.ycombinator.com/rss')];

describe('newDefaultFeeds', () => {
  it('adds default feeds newer than the install has seen', () => {
    expect(newDefaultFeeds(seed, new Set(['https://a/rss']), 45).map((f) => f.id)).toEqual([46]);
  });

  it('never re-adds an older default feed the user deleted', () => {
    expect(newDefaultFeeds(seed, new Set(), 46)).toEqual([]);
  });

  it('skips a new default feed the user already subscribed to by hand', () => {
    expect(newDefaultFeeds(seed, new Set(['https://news.ycombinator.com/rss']), 45)).toEqual([]);
  });
});

describe('retiredSubscriptions', () => {
  it('picks only subscriptions whose URL is retired', () => {
    const subs = [feed(1, 'https://a/rss'), feed(50, 'https://rss.iol.io/gq/all-content-feed')];
    expect(retiredSubscriptions(subs, RETIRED_DEFAULT_FEEDS).map((f) => f.id)).toEqual([50]);
  });
});

describe('newDefaultFeeds with a moved default feed', () => {
  const moved = [{ oldId: 46, oldUrl: 'https://news.ycombinator.com/rss', newUrl: 'https://hnrss.org/frontpage' }];
  const movedSeed = [feed(1, 'https://a/rss'), feed(47, 'https://hnrss.org/frontpage')];

  it('replaces the old feed for an install that still subscribes to it', () => {
    const subscribed = new Set(['https://news.ycombinator.com/rss']);
    expect(newDefaultFeeds(movedSeed, subscribed, 46, moved).map((f) => f.id)).toEqual([47]);
  });

  it('does not bring back a feed the user deleted under its old URL', () => {
    expect(newDefaultFeeds(movedSeed, new Set(), 46, moved)).toEqual([]);
  });

  it('adds the replacement to an install that never saw the old feed', () => {
    expect(newDefaultFeeds(movedSeed, new Set(), 45, moved).map((f) => f.id)).toEqual([47]);
  });
});
