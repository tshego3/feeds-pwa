import { describe, it, expect } from 'vitest';
import { webPageForFeed } from './webOnlyFeeds';

describe('webPageForFeed', () => {
  it('maps subreddit feed URLs to the subreddit page', () => {
    expect(webPageForFeed('https://www.reddit.com/r/csharp.rss')).toMatchObject({ url: 'https://www.reddit.com/r/csharp/', label: 'r/csharp', site: 'Reddit' });
    expect(webPageForFeed('https://reddit.com/r/dotnet/.rss')?.url).toBe('https://www.reddit.com/r/dotnet/');
    expect(webPageForFeed('https://old.reddit.com/r/ufc/new/.rss')?.url).toBe('https://www.reddit.com/r/ufc/new');
  });

  it('links D365 issue tools that have no feed', () => {
    expect(webPageForFeed('https://fix.lcs.dynamics.com/Issue/Search')).toMatchObject({ site: 'Lifecycle Services', label: 'Issue search' });
    expect(webPageForFeed('https://community.dynamics.com/forums/thread/')).toMatchObject({ url: 'https://community.dynamics.com/forums/thread/', site: 'Dynamics 365 Community' });
  });

  it('leaves every other feed alone', () => {
    expect(webPageForFeed('https://hnrss.org/frontpage')).toBeNull();
    expect(webPageForFeed('https://www.reddit.com/r/csharp/comments/1/x/')).toBeNull();
    expect(webPageForFeed('not a url')).toBeNull();
  });
});
