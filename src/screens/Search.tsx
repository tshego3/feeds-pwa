import { useState, useEffect, useMemo, useCallback } from 'react';
import { ActionIcon, Box, Button, Text, UnstyledButton } from '@mantine/core';
import { IconSearch, IconX } from '@tabler/icons-react';
import type { FeedItem } from '../types';
import { getAllArticles } from '../db';
import { LoadingSkeleton, EmptyState } from '../components/StateViews';
import { alpha, radii, textStyles, tokens } from '../theme';
import { useResolvedImage } from '../hooks/useResolvedImage';
import { ArticleImage, sourceLabel } from '../components/ArticleImage';
import { ScreenHeader } from '../components/ScreenHeader';
import { relativeDate } from '../components/dateLabels';
import { pressableProps } from '../components/pressable';

const MAX_RECENT = 10;
const STORAGE_KEY = 'feeds-recent-searches';

interface SearchScreenProps {
  readonly onSelectArticle: (article: FeedItem) => void;
}

export function SearchScreen({ onSelectArticle }: SearchScreenProps) {
  const [articles, setArticles] = useState<FeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) as string[] : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    getAllArticles()
      .then(setArticles)
      .finally(() => setIsLoading(false));
  }, []);

  const filteredArticles = useMemo(() => {
    if (!searchText.trim()) return [];
    const query = searchText.toLowerCase();
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(query) ||
        a.description.toLowerCase().includes(query),
    );
  }, [articles, searchText]);

  const commitSearch = useCallback((term: string) => {
    if (!term.trim()) return;
    setRecentSearches((prev) => {
      const next = [term, ...prev.filter((s) => s !== term)].slice(0, MAX_RECENT);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && searchText.trim()) {
      commitSearch(searchText.trim());
    }
  }

  function removeRecent(term: string) {
    setRecentSearches((prev) => {
      const next = prev.filter((s) => s !== term);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  function clearAllRecent() {
    setRecentSearches([]);
    localStorage.removeItem(STORAGE_KEY);
  }

  function selectRecent(term: string) {
    setSearchText(term);
  }

  if (isLoading) return <LoadingSkeleton />;

  return (
    <Box style={{ maxWidth: 760, margin: '0 auto', paddingBottom: 80 }}>
      <ScreenHeader title="Search" />

      <Box style={{ padding: `0 ${GUTTER}` }}>
        <SearchField value={searchText} onChange={setSearchText} onKeyDown={handleKeyDown} />
      </Box>

      {!searchText && recentSearches.length > 0 && (
        <Box style={{ padding: `32px ${GUTTER} 0` }}>
          <Box style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <Text component="h2" style={{ ...textStyles.title, fontSize: 20, margin: 0, color: tokens.primary, flex: 1 }}>
              Recent
            </Text>
            <Button variant="subtle" size="sm" onClick={clearAllRecent} style={{ color: tokens.onSurfaceVariant }}>
              Clear all
            </Button>
          </Box>
          <Box style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {recentSearches.map((term) => (
              <RecentChip key={term} term={term} onSelect={() => selectRecent(term)} onRemove={() => removeRecent(term)} />
            ))}
          </Box>
        </Box>
      )}

      {searchText && (
        <Box style={{ padding: `28px ${GUTTER} 0` }}>
          <Text style={{ ...textStyles.subhead, color: tokens.onSurfaceVariant, marginBottom: 12 }}>
            {filteredArticles.length} article{filteredArticles.length !== 1 ? 's' : ''}
          </Text>

          {filteredArticles.length === 0 ? (
            <EmptyState message="No articles match your search." />
          ) : (
            <Box style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredArticles.map((article) => (
                <SearchResultRow key={article.id} article={article} onSelect={onSelectArticle} />
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

const GUTTER = 'clamp(16px, 3vw, 24px)';

interface SearchFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onKeyDown: (e: React.KeyboardEvent) => void;
}

// Large rounded search field, as in Apple News and Spotify.
function SearchField({ value, onChange, onKeyDown }: SearchFieldProps) {
  return (
    <Box
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        height: 56,
        padding: '0 8px 0 20px',
        borderRadius: radii.pill,
        backgroundColor: tokens.surfaceContainerHigh,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <IconSearch size={20} stroke={2} color={tokens.onSurfaceVariant} aria-hidden />
      <input
        type="text"
        aria-label="Search articles"
        placeholder="Articles, sources or topics"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        style={{
          ...textStyles.body,
          fontSize: 17,
          flex: 1,
          minWidth: 0,
          background: 'none',
          border: 'none',
          outline: 'none',
          color: tokens.primary,
          fontFamily: 'inherit',
        }}
      />
      {value && (
        <ActionIcon variant="subtle" size={40} aria-label="Clear search" onClick={() => onChange('')} style={{ color: tokens.onSurfaceVariant }}>
          <IconX size={18} />
        </ActionIcon>
      )}
    </Box>
  );
}

interface RecentChipProps {
  readonly term: string;
  readonly onSelect: () => void;
  readonly onRemove: () => void;
}

function RecentChip({ term, onSelect, onRemove }: RecentChipProps) {
  return (
    <Box
      className="fd-pressable"
      {...pressableProps(onSelect)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        height: 44,
        padding: '0 0 0 16px',
        borderRadius: radii.pill,
        border: `1px solid ${tokens.outlineVariant}`,
        cursor: 'pointer',
      }}
    >
      <Text style={{ ...textStyles.subhead, color: tokens.onSurface }}>{term}</Text>
      <UnstyledButton
        aria-label={`Remove ${term}`}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: radii.pill, color: tokens.onSurfaceVariant }}
      >
        <IconX size={14} />
      </UnstyledButton>
    </Box>
  );
}

interface SearchResultRowProps {
  readonly article: FeedItem;
  readonly onSelect: (article: FeedItem) => void;
}

function SearchResultRow({ article, onSelect }: SearchResultRowProps) {
  const imageUrl = useResolvedImage(article);
  const label = sourceLabel(article.link);

  return (
    <Box
      component="article"
      className="fd-card"
      aria-label={article.title}
      {...pressableProps(() => onSelect(article))}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: 14,
        cursor: 'pointer',
        borderRadius: radii.card - 4,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <Box style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 4 }}>
        <Text lineClamp={1} style={{ ...textStyles.caption, color: tokens.onSurfaceVariant }}>
          <Box component="span" style={{ color: tokens.primary }}>{label}</Box>
          {article.pubDate && ` · ${relativeDate(article.pubDate)}`}
        </Text>
        <Text component="h3" lineClamp={2} style={{ ...textStyles.headline, fontSize: 16, margin: 0, color: tokens.primary }}>
          {article.title}
        </Text>
        {article.description && (
          <Text lineClamp={1} style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant }}>
            {article.description}
          </Text>
        )}
      </Box>
      <Box style={{ width: 88, height: 88, borderRadius: radii.control + 2, overflow: 'hidden', flexShrink: 0 }}>
        <ArticleImage src={imageUrl} label={label} compact grayscale />
      </Box>
    </Box>
  );
}
