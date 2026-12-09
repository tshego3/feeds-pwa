import { useCallback } from 'react';
import { Box, SimpleGrid } from '@mantine/core';
import type { FeedItem } from '../types';
import { FeaturedArticleCard } from '../components/FeaturedArticleCard';
import { ArticleCard, CompactArticleRow } from '../components/ArticleCard';
import { ErrorState, EmptyState, LoadingSkeleton } from '../components/StateViews';
import { ScreenHeader } from '../components/ScreenHeader';
import { IconExternalLink, IconWorldWww } from '@tabler/icons-react';

// The article column fills the space the sidebar leaves. The cap only engages
// on very wide monitors, where full-bleed compact rows would stretch a single
// line of text across the whole screen.
const CONTENT_MAX_WIDTH = 1440;

interface DashboardProps {
  readonly items: readonly FeedItem[];
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly suppressHeroImage: boolean;
  readonly feedTitle: string;
  /** Set for web-only feeds (Reddit): link out instead of listing articles. */
  readonly webPageUrl?: string | null;
  readonly onSelectArticle: (article: FeedItem) => void;
  readonly onRetry: () => void;
}

export function Dashboard({
  items,
  isLoading,
  errorMessage,
  suppressHeroImage,
  feedTitle,
  webPageUrl,
  onSelectArticle,
  onRetry,
}: DashboardProps) {
  const handleSelect = useCallback(
    (article: FeedItem) => onSelectArticle(article),
    [onSelectArticle],
  );

  if (webPageUrl) {
    return <WebOnlyFeed title={feedTitle} url={webPageUrl} />;
  }

  // 4-branch rendering
  if (isLoading) {
    return <LoadingSkeleton />;
  }

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={onRetry} />;
  }

  if (items.length === 0) {
    return <EmptyState message="No articles found. Select a feed to get started." />;
  }

  const featured = suppressHeroImage ? undefined : items[0];
  const gridStart = featured ? 1 : 0;
  const gridItems = items.slice(gridStart, gridStart + 6);
  const compactItems = items.slice(gridStart + 6);

  return (
    <Box style={{ maxWidth: CONTENT_MAX_WIDTH, margin: '0 auto', paddingBottom: 80 }}>
      <ScreenHeader title={feedTitle} subtitle={`${items.length} article${items.length !== 1 ? 's' : ''}`} />

      {/* Featured article */}
      {featured && (
        <Box style={{ padding: '0 clamp(16px, 3vw, 24px)', marginBottom: 20 }}>
          <FeaturedArticleCard
            sourceTitle={feedTitle}
            article={featured}
            onSelect={handleSelect}
            suppressHeroImage={suppressHeroImage}
          />
        </Box>
      )}

      {/* Secondary grid: 2 columns from tablet. The third column only comes in
          at xl, where there is enough width that each card still grows rather
          than shrinking to make room for it. */}
      {gridItems.length > 0 && (
        <Box style={{ padding: '0 clamp(16px, 3vw, 24px)', marginBottom: 20 }}>
          <SimpleGrid cols={{ base: 1, sm: 2, xl: 3 }} spacing={20} verticalSpacing={20}>
            {gridItems.map((article) => (
              <ArticleCard
            sourceTitle={feedTitle}
                key={article.id}
                article={article}
                onSelect={handleSelect}
                suppressHeroImage={suppressHeroImage}
              />
            ))}
          </SimpleGrid>
        </Box>
      )}

      {/* Compact rows */}
      {compactItems.length > 0 && (
        <Box style={{ padding: '0 clamp(16px, 3vw, 24px)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {compactItems.map((article) => (
            <CompactArticleRow
            sourceTitle={feedTitle}
              key={article.id}
              article={article}
              onSelect={handleSelect}
              suppressHeroImage={suppressHeroImage}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

// Reddit refuses feed readers and in-app frames, so its feeds open on the
// web (or in the Reddit app on phones) instead.
function WebOnlyFeed({ title, url }: { readonly title: string; readonly url: string }) {
  const label = new URL(url).pathname.replace(/\/$/, '').slice(1);
  return (
    <Box style={{ maxWidth: CONTENT_MAX_WIDTH, margin: '0 auto', paddingBottom: 80 }}>
      <ScreenHeader title={title} subtitle="Reddit" />
      <EmptyState
        icon={IconWorldWww}
        title="Opens on Reddit"
        message="Reddit does not allow its posts to be read inside other apps. Open this subreddit in your browser or the Reddit app."
        primary={{
          label: `Open ${label}`,
          icon: <IconExternalLink size={16} />,
          onClick: () => window.open(url, '_blank', 'noopener,noreferrer'),
        }}
      />
    </Box>
  );
}
