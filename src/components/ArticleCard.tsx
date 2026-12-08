import { ActionIcon, Box, Text } from '@mantine/core';
import { IconBookmark, IconBookmarkFilled } from '@tabler/icons-react';
import type { FeedItem } from '../types';
import { alpha, radii, textStyles, tokens } from '../theme';
import { useResolvedImage } from '../hooks/useResolvedImage';
import { ArticleImage, sourceLabel } from './ArticleImage';
import { relativeDate } from './dateLabels';
import { pressableProps } from './pressable';
import { CardTitle } from './CardTitle';

interface ArticleCardProps {
  readonly article: FeedItem;
  readonly onSelect: (article: FeedItem) => void;
  readonly suppressHeroImage?: boolean;
  /** Feed name for the image placeholder when the article has no image. */
  readonly sourceTitle?: string;
  readonly isBookmarked?: boolean;
  readonly onToggleBookmark?: (article: FeedItem) => void;
}

const cardStyle = {
  cursor: 'pointer',
  overflow: 'hidden',
  backgroundColor: tokens.surfaceContainerLow,
  border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
} as const;

export function ArticleCard({
  article,
  onSelect,
  suppressHeroImage,
  sourceTitle,
  isBookmarked,
  onToggleBookmark,
}: ArticleCardProps) {
  const imageUrl = useResolvedImage(article, suppressHeroImage);
  const label = sourceLabel(article.link, sourceTitle);

  return (
    <Box
      component="article"
      className="fd-card"
      onClick={() => onSelect(article)}
      style={{ ...cardStyle, borderRadius: radii.card, display: 'flex', flexDirection: 'column' }}
    >
      {/* The image slot stays even without an image, so grid cards keep one
          shape; it goes only when images are switched off. */}
      {!suppressHeroImage && (
        <Box style={{ aspectRatio: '16 / 9', overflow: 'hidden', backgroundColor: tokens.surfaceContainerHigh }}>
          <ArticleImage src={imageUrl} label={label} grayscale />
        </Box>
      )}
      <Box style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <MetaLine label={label} date={relativeDate(article.pubDate)} />
        <CardTitle as="h3" lines={3} style={{ ...textStyles.headline, fontSize: 18, color: tokens.primary }}>
          {article.title}
        </CardTitle>
        {article.description && (
          <Text lineClamp={2} style={{ ...textStyles.footnote, fontSize: 14, color: tokens.onSurfaceVariant }}>
            {article.description}
          </Text>
        )}
        {onToggleBookmark && (
          <Box style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
            <ActionIcon
              size={40}
              variant="subtle"
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark(article);
              }}
              style={{ color: isBookmarked ? tokens.primary : tokens.onSurfaceVariant }}
            >
              {isBookmarked ? <IconBookmarkFilled size={18} /> : <IconBookmark size={18} />}
            </ActionIcon>
          </Box>
        )}
      </Box>
    </Box>
  );
}

interface CompactArticleRowProps {
  readonly article: FeedItem;
  readonly onSelect: (article: FeedItem) => void;
  readonly suppressHeroImage?: boolean;
  /** Feed name for the image placeholder when the article has no image. */
  readonly sourceTitle?: string;
}

export function CompactArticleRow({
  article,
  onSelect,
  suppressHeroImage,
  sourceTitle,
}: CompactArticleRowProps) {
  const imageUrl = useResolvedImage(article, suppressHeroImage);
  const label = sourceLabel(article.link, sourceTitle);

  return (
    <Box
      component="article"
      className="fd-card"
      aria-label={article.title}
      {...pressableProps(() => onSelect(article))}
      style={{ ...cardStyle, borderRadius: radii.card - 4, padding: 14, display: 'flex', gap: 16, alignItems: 'center' }}
    >
      <Box style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 4 }}>
        <MetaLine label={label} date={relativeDate(article.pubDate)} />
        <Text component="h3" lineClamp={2} style={{ ...textStyles.headline, fontSize: 16, margin: 0, color: tokens.primary }}>
          {article.title}
        </Text>
        {article.description && (
          <Text lineClamp={1} style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant }}>
            {article.description}
          </Text>
        )}
      </Box>
      {!suppressHeroImage && (
        <Box style={{ width: 96, height: 96, borderRadius: radii.control + 2, overflow: 'hidden', flexShrink: 0 }}>
          <ArticleImage src={imageUrl} label={label} compact grayscale opacity={0.7} />
        </Box>
      )}
    </Box>
  );
}

// "HBX · 3h ago"
function MetaLine({ label, date }: { readonly label: string; readonly date: string }) {
  return (
    <Text lineClamp={1} style={{ ...textStyles.caption, color: tokens.onSurfaceVariant }}>
      <Box component="span" style={{ color: tokens.primary }}>{label}</Box>
      {date && ` · ${date}`}
    </Text>
  );
}
