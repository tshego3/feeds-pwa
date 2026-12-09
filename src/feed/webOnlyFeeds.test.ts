import { describe, it, expect } from 'vitest';
import { webPageForFeed } from './webOnlyFeeds';

describe('webPageForFeed', () => {
  it('maps subreddit feed URLs to the subreddit page', () => {
    expect(webPageForFeed('https://www.reddit.com/r/csharp.rss')).toBe('https://www.reddit.com/r/csharp/');
    expect(webPageForFeed('https://reddit.com/r/dotnet/.rss')).toBe('https://www.reddit.com/r/dotnet/');
    expect(webPageForFeed('https://old.reddit.com/r/ufc/new/.rss')).toBe('https://www.reddit.com/r/ufc/new');
  });

  it('leaves every other feed alone', () => {
    expect(webPageForFeed('https://hnrss.org/frontpage')).toBeNull();
    expect(webPageForFeed('https://www.reddit.com/r/csharp/comments/1/x/')).toBeNull();
    expect(webPageForFeed('not a url')).toBeNull();
  });
});
