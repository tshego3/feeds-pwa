import { useState } from 'react';
import { Box, Button, Chip, Group, ScrollArea, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconArrowUpRight } from '@tabler/icons-react';
import type { BookRef, InterestId, Lesson, LessonRequest, TopicSummary } from '../types';
import { alpha, radii, textStyles, tokens } from '../theme';
import { bookLink, coverUrl, INTEREST_SOURCES } from '../learning';
import { getInterests } from '../preferences';
import { useDiscovery } from '../hooks/useDiscovery';
import { ErrorState, EmptyState, LoadingSkeleton } from '../components/StateViews';
import { SourceAttribution } from '../components/feed/SourceAttribution';
import { ArticleImage } from '../components/ArticleImage';
import { ScreenHeader } from '../components/ScreenHeader';
import { filterChipStyles } from '../components/filterChip';

interface ExploreProps {
  readonly onOpenLesson: (request: LessonRequest) => void;
}

export function ExploreScreen({ onOpenLesson }: ExploreProps) {
  const [interest, setInterest] = useState<InterestId>(() => getInterests()[0] ?? 'philosophy');
  const discovery = useDiscovery(interest);

  function body() {
    if (discovery.isLoading) return <LoadingSkeleton />;
    if (discovery.errorMessage) return <ErrorState message={discovery.errorMessage} onRetry={discovery.reload} />;
    if (discovery.books.length > 0 || discovery.topics.length > 0) {
      return (
        <Stack gap={40}>
          <BookGrid books={discovery.books} built={discovery.builtBooks} onOpenLesson={onOpenLesson} onLoadMore={discovery.loadMore} catalogDate={discovery.catalogDate} />
          <TopicList topics={discovery.topics} />
        </Stack>
      );
    }
    return <EmptyState title="Nothing to explore yet." message="Connect to the internet to load topics for this interest." />;
  }

  return (
    <Box style={{ maxWidth: 1080, margin: '0 auto', paddingBottom: 80 }}>
      <ScreenHeader title="Explore" subtitle="Books and topics for your interests" />
      <ScrollArea type="never" mb="lg">
        <Chip.Group value={interest} onChange={(value) => setInterest(value as InterestId)}>
          <Group gap={8} wrap="nowrap" style={{ padding: `0 ${PAGE_GUTTER}` }}>
            {INTEREST_SOURCES.map((source) => (
              <Chip key={source.id} value={source.id} size="md" styles={filterChipStyles(interest === source.id)}>
                {source.title}
              </Chip>
            ))}
          </Group>
        </Chip.Group>
      </ScrollArea>
      <Box style={{ padding: `0 ${PAGE_GUTTER}` }}>{body()}</Box>
    </Box>
  );
}

const PAGE_GUTTER = 'clamp(16px, 3vw, 24px)';

interface BookGridProps {
  readonly books: readonly BookRef[];
  readonly built: readonly Lesson[];
  readonly catalogDate: string;
  readonly onOpenLesson: (request: LessonRequest) => void;
  readonly onLoadMore: () => void;
}

function BookGrid({ books, built, catalogDate, onOpenLesson, onLoadMore }: BookGridProps) {
  const ready = new Set(built.map((lesson) => lesson.link));
  return (
    <Box component="section">
      <SectionHeading>Books</SectionHeading>
      <SimpleGrid cols={{ base: 2, sm: 3, md: 4, lg: 5 }} spacing={{ base: 16, sm: 20 }} verticalSpacing={28}>
        {books.map((book) => (
          <BookTile key={book.gutenbergId} book={book} isReady={ready.has(bookLink(book.gutenbergId))} onOpen={() => onOpenLesson(bookRequest(book))} />
        ))}
      </SimpleGrid>
      <Group justify="space-between" mt="xl">
        <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant }}>{catalogDate ? `Catalog updated ${catalogDate}` : ''}</Text>
        <Button variant="outline" size="md" onClick={onLoadMore} style={{ color: tokens.primary, borderColor: tokens.outlineVariant }}>
          Load more
        </Button>
      </Group>
    </Box>
  );
}

function BookTile({ book, isReady, onOpen }: { readonly book: BookRef; readonly isReady: boolean; readonly onOpen: () => void }) {
  return (
    <UnstyledButton className="fd-card" onClick={onOpen} style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 44 }}>
      <Box
        style={{
          position: 'relative',
          aspectRatio: '2 / 3',
          marginBottom: 6,
          borderRadius: 14,
          overflow: 'hidden',
          backgroundColor: tokens.surfaceContainerHigh,
          border: `1px solid ${alpha(tokens.outlineVariant, 50)}`,
        }}
      >
        <ArticleImage src={coverUrl(book.gutenbergId)} label={book.title} />
        {isReady && <ReadyBadge />}
      </Box>
      <Text lineClamp={2} style={{ ...textStyles.headline, fontSize: 15, color: tokens.primary }}>{book.title}</Text>
      <Text lineClamp={1} style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant }}>{book.author}</Text>
      {!isReady && <Text style={{ ...textStyles.caption, fontWeight: 500, color: tokens.outline }}>Tap to summarize</Text>}
    </UnstyledButton>
  );
}

function ReadyBadge() {
  return (
    <Box
      style={{
        ...textStyles.caption,
        position: 'absolute',
        top: 8,
        left: 8,
        padding: '4px 10px',
        borderRadius: radii.pill,
        color: tokens.onPrimary,
        backgroundColor: tokens.primary,
      }}
    >
      Ready
    </Box>
  );
}

function TopicList({ topics }: { readonly topics: readonly TopicSummary[] }) {
  if (topics.length === 0) return null;
  return (
    <Box component="section">
      <SectionHeading>Topics</SectionHeading>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={16}>
        {topics.map((topic) => (
          <TopicCard key={topic.title} topic={topic} />
        ))}
      </SimpleGrid>
      <Box mt="md">
        <SourceAttribution label="Wikipedia" href="https://en.wikipedia.org/" license="CC BY-SA 4.0" />
      </Box>
    </Box>
  );
}

function TopicCard({ topic }: { readonly topic: TopicSummary }) {
  return (
    <UnstyledButton
      className="fd-card"
      component="a"
      href={topic.pageUrl}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 20,
        borderRadius: radii.card,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <Box style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <Text style={{ ...textStyles.headline, flex: 1, color: tokens.primary }}>{topic.title}</Text>
        <IconArrowUpRight size={18} stroke={1.75} aria-hidden style={{ color: tokens.onSurfaceVariant, flexShrink: 0 }} />
      </Box>
      <Text lineClamp={3} style={{ ...textStyles.footnote, fontSize: 14, lineHeight: 1.55, color: tokens.onSurfaceVariant }}>
        {topic.extract}
      </Text>
    </UnstyledButton>
  );
}

function SectionHeading({ children }: { readonly children: string }) {
  return (
    <Text component="h2" style={{ ...textStyles.title, fontSize: 20, color: tokens.primary, margin: '0 0 16px' }}>
      {children}
    </Text>
  );
}

export function bookRequest(book: BookRef): LessonRequest {
  return {
    link: bookLink(book.gutenbergId),
    feedId: 0,
    title: book.title,
    feedTitle: book.author,
    description: '',
    imageUrl: coverUrl(book.gutenbergId),
    book,
  };
}
