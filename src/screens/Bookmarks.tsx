import { useState, useEffect, useMemo } from 'react';
import { ActionIcon, Box, Chip, Group, ScrollArea, Text } from '@mantine/core';
import { IconBookmarkOff, IconBookmark } from '@tabler/icons-react';
import type { FeedItem, SavedArticle } from '../types';
import { getAllBookmarks, removeBookmark } from '../db';
import { EmptyState, LoadingSkeleton } from '../components/StateViews';
import { alpha, radii, textStyles, tokens } from '../theme';
import { ArticleImage } from '../components/ArticleImage';
import { relativeDate } from '../components/dateLabels';
import { filterChipStyles } from '../components/filterChip';
import { CardTitle } from '../components/CardTitle';

interface BookmarksScreenProps {
  readonly onSelectArticle: (article: FeedItem) => void;
}

export function BookmarksScreen({ onSelectArticle }: BookmarksScreenProps) {
  const [bookmarks, setBookmarks] = useState<SavedArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState<string>('#all');

  useEffect(() => {
    getAllBookmarks()
      .then((items) => items.sort((a, b) => b.savedAt - a.savedAt))
      .then(setBookmarks)
      .finally(() => setIsLoading(false));
  }, []);

  const tags = useMemo(() => {
    const sources = new Set(bookmarks.map((b) => b.feedTitle));
    return ['#all', ...sources];
  }, [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    if (selectedTag === '#all') return bookmarks;
    return bookmarks.filter((b) => b.feedTitle === selectedTag);
  }, [bookmarks, selectedTag]);

  async function handleRemove(link: string) {
    await removeBookmark(link);
    setBookmarks((prev) => prev.filter((b) => b.link !== link));
  }

  if (isLoading) return <LoadingSkeleton />;

  return (
    <Box style={{ paddingBottom: 24 }}>
      {tags.length > 1 && (
        <ScrollArea type="never" mb="md">
          <Chip.Group value={selectedTag} onChange={(value) => setSelectedTag(value as string)}>
            <Group gap={8} wrap="nowrap">
              {tags.map((tag) => (
                <Chip key={tag} value={tag} size="md" styles={filterChipStyles(selectedTag === tag)}>
                  {tag === '#all' ? 'All' : tag}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </ScrollArea>
      )}

      {filteredBookmarks.length === 0 ? (
        <EmptyState icon={IconBookmark} title="No saved articles yet." message="Bookmark articles from your feeds to read them later." />
      ) : (
        <Box style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredBookmarks.map((bookmark) => (
            <SavedArticleCard key={bookmark.link} bookmark={bookmark} onSelect={onSelectArticle} onRemove={handleRemove} />
          ))}
        </Box>
      )}
    </Box>
  );
}

interface SavedArticleCardProps {
  readonly bookmark: SavedArticle;
  readonly onSelect: (article: FeedItem) => void;
  readonly onRemove: (link: string) => void;
}

function SavedArticleCard({ bookmark, onSelect, onRemove }: SavedArticleCardProps) {
  function handleClick() {
    onSelect({
      id: bookmark.link,
      feedId: 0,
      title: bookmark.title,
      link: bookmark.link,
      description: bookmark.description,
      pubDate: new Date(bookmark.savedAt).toISOString(),
      imageUrls: bookmark.imageUrl ? [bookmark.imageUrl] : [],
    });
  }

  return (
    <Box
      component="article"
      className="fd-card"
      onClick={handleClick}
      style={{
        display: 'flex',
        gap: 16,
        padding: 14,
        cursor: 'pointer',
        borderRadius: radii.card - 4,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <Box style={{ width: 96, height: 96, flexShrink: 0, borderRadius: radii.control + 2, overflow: 'hidden' }}>
        <ArticleImage src={bookmark.imageUrl} label={bookmark.feedTitle} compact grayscale />
      </Box>
      <Box style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Text lineClamp={1} style={{ ...textStyles.caption, color: tokens.onSurfaceVariant }}>
          <Box component="span" style={{ color: tokens.primary }}>{bookmark.feedTitle}</Box>
          {` · Saved ${relativeDate(new Date(bookmark.savedAt).toISOString())}`}
        </Text>
        <CardTitle as="h3" lines={2} style={{ ...textStyles.headline, fontSize: 16, color: tokens.primary }}>
          {bookmark.title}
        </CardTitle>
        {bookmark.description && (
          <Text lineClamp={2} style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant }}>
            {bookmark.description}
          </Text>
        )}
      </Box>
      <ActionIcon
        variant="subtle"
        size={44}
        aria-label="Remove bookmark"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(bookmark.link);
        }}
        style={{ color: tokens.onSurfaceVariant, alignSelf: 'flex-start', marginTop: -6, marginRight: -6 }}
      >
        <IconBookmarkOff size={18} />
      </ActionIcon>
    </Box>
  );
}
