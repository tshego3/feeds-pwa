import { ActionIcon, Box, Text } from '@mantine/core';
import { IconArrowUpRight, IconBookmark, IconBookmarkFilled, IconExternalLink } from '@tabler/icons-react';
import type { FeedItem } from '../types';
import { alpha, radii, textStyles, tokens } from '../theme';
import { useResolvedImage } from '../hooks/useResolvedImage';
import { ArticleImage, sourceLabel } from './ArticleImage';
import { relativeDate } from './dateLabels';
import { CardTitle } from './CardTitle';
import { PhotoScrim, TEXT_SCRIM_FADE_PX, textScrimStyle } from './PhotoScrim';

interface FeaturedArticleCardProps {
  readonly article: FeedItem;
  readonly onSelect: (article: FeedItem) => void;
  readonly isBookmarked?: boolean;
  readonly onToggleBookmark?: (article: FeedItem) => void;
  readonly suppressHeroImage?: boolean;
  /** Feed name for the image placeholder when the article has no image. */
  readonly sourceTitle?: string;
}

// Hero card: full-bleed photo with a dark scrim, so the white text reads in
// both color schemes. Without a photo it falls back to a tonal surface.
export function FeaturedArticleCard({
  article,
  onSelect,
  isBookmarked,
  onToggleBookmark,
  suppressHeroImage,
  sourceTitle,
}: FeaturedArticleCardProps) {
  const imageUrl = useResolvedImage(article, suppressHeroImage);
  const onPhoto = !suppressHeroImage;
  const ink = onPhoto ? tokens.onScrim : tokens.primary;
  const label = sourceLabel(article.link, sourceTitle);

  return (
    <Box
      component="article"
      className="fd-card"
      onClick={() => onSelect(article)}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        overflow: 'hidden',
        borderRadius: radii.card,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
        minHeight: onPhoto ? 'clamp(380px, 56vh, 540px)' : 240,
        backgroundColor: tokens.surfaceContainerLow,
        cursor: 'pointer',
        isolation: 'isolate',
      }}
    >
      {onPhoto && (
        <>
          <Box style={{ position: 'absolute', inset: 0, zIndex: -1 }}>
            <ArticleImage src={imageUrl} label={label} grayscale backdrop />
          </Box>
          <PhotoScrim />
        </>
      )}

      <Box
        style={{
          ...(onPhoto ? textScrimStyle : undefined),
          padding: 'clamp(20px, 3vw, 32px)',
          paddingTop: onPhoto ? `calc(clamp(20px, 3vw, 32px) + ${TEXT_SCRIM_FADE_PX}px)` : undefined,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <MetaRow label={label} date={relativeDate(article.pubDate)} onPhoto={onPhoto} />
        <CardTitle
          as="h2"
          lines={3}
          style={{
            ...textStyles.display,
            fontSize: 'clamp(24px, 3.2vw, 38px)',
            lineHeight: 1.12,
            color: ink,
            maxWidth: 860,
          }}
        >
          {article.title}
        </CardTitle>
        {article.description && (
          <Text
            lineClamp={2}
            style={{ ...textStyles.callout, color: onPhoto ? alpha(tokens.onScrim, 80) : tokens.onSurfaceVariant, maxWidth: 720 }}
          >
            {article.description}
          </Text>
        )}
        <Box style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <Box
            aria-hidden
            style={{
              ...textStyles.subhead,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '10px 18px',
              borderRadius: radii.pill,
              backgroundColor: ink,
              color: onPhoto ? tokens.scrim : tokens.onPrimary,
            }}
          >
            Read article
            <IconArrowUpRight size={16} stroke={2} />
          </Box>
          <Box style={{ flex: 1 }} />
          {onToggleBookmark && (
            <RoundAction
              label={isBookmarked ? 'Remove bookmark' : 'Bookmark'}
              onPhoto={onPhoto}
              onPress={() => onToggleBookmark(article)}
            >
              {isBookmarked ? <IconBookmarkFilled size={18} /> : <IconBookmark size={18} />}
            </RoundAction>
          )}
          <RoundAction
            label="Open in browser"
            onPhoto={onPhoto}
            onPress={() => window.open(article.link, '_blank', 'noopener,noreferrer')}
          >
            <IconExternalLink size={18} />
          </RoundAction>
        </Box>
      </Box>
    </Box>
  );
}

function MetaRow({ label, date, onPhoto }: { readonly label: string; readonly date: string; readonly onPhoto: boolean }) {
  return (
    <Box style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Box
        style={{
          ...textStyles.caption,
          padding: '5px 10px',
          borderRadius: radii.pill,
          color: onPhoto ? tokens.onScrim : tokens.primary,
          backgroundColor: onPhoto ? alpha(tokens.onScrim, 18) : tokens.surfaceContainerHigh,
          backdropFilter: onPhoto ? 'blur(12px)' : undefined,
          WebkitBackdropFilter: onPhoto ? 'blur(12px)' : undefined,
        }}
      >
        {label}
      </Box>
      {date && (
        <Text style={{ ...textStyles.caption, fontWeight: 500, color: onPhoto ? alpha(tokens.onScrim, 75) : tokens.onSurfaceVariant }}>
          {date}
        </Text>
      )}
    </Box>
  );
}

interface RoundActionProps {
  readonly label: string;
  readonly onPhoto: boolean;
  readonly onPress: () => void;
  readonly children: React.ReactNode;
}

function RoundAction({ label, onPhoto, onPress, children }: RoundActionProps) {
  return (
    <ActionIcon
      size={44}
      variant="subtle"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      style={{
        color: onPhoto ? tokens.onScrim : tokens.primary,
        backgroundColor: onPhoto ? alpha(tokens.onScrim, 15) : tokens.surfaceContainerHigh,
        backdropFilter: onPhoto ? 'blur(12px)' : undefined,
        WebkitBackdropFilter: onPhoto ? 'blur(12px)' : undefined,
      }}
    >
      {children}
    </ActionIcon>
  );
}
