import { useState } from 'react';
import { Box, SegmentedControl, Stack, Text, UnstyledButton, ActionIcon } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import type { FeedItem, Lesson, LessonRequest, SavedIdea } from '../types';
import { alpha, radii, textStyles, tokens } from '../theme';
import { useSavedIdeas } from '../hooks/useSavedIdeas';
import { useLibraryBooks } from '../hooks/useLibraryBooks';
import { ErrorState, EmptyState, LoadingSkeleton } from '../components/StateViews';
import { LessonListItem } from '../components/learning/LessonListItem';
import { LessonsPanel, SectionHeading } from './LessonsPanel';
import { ScreenHeader } from '../components/ScreenHeader';
import { relativeDate } from '../components/dateLabels';
import { BookmarksScreen } from './Bookmarks';

interface LibraryProps {
  readonly refreshKey: number;
  readonly onOpenLesson: (request: LessonRequest) => void;
  readonly onSelectArticle: (article: FeedItem) => void;
}

type LibraryTab = 'ideas' | 'books' | 'lessons' | 'bookmarks';

const LIBRARY_TABS: readonly { readonly value: LibraryTab; readonly label: string }[] = [
  { value: 'ideas', label: 'Ideas' },
  { value: 'books', label: 'Books' },
  { value: 'lessons', label: 'Lessons' },
  { value: 'bookmarks', label: 'Bookmarks' },
];

const GUTTER = 'clamp(16px, 3vw, 24px)';

export function LibraryScreen({ refreshKey, onOpenLesson, onSelectArticle }: LibraryProps) {
  const [tab, setTab] = useState<LibraryTab>('ideas');
  return (
    <Box style={{ maxWidth: 760, margin: '0 auto', paddingBottom: 80 }}>
      <ScreenHeader title="Library" subtitle="Your ideas, books, lessons and bookmarks" />
      <Box style={{ padding: `0 ${GUTTER}` }}>
        <SegmentedControl
          fullWidth
          size="md"
          value={tab}
          onChange={(value) => setTab(value as LibraryTab)}
          data={LIBRARY_TABS.map((t) => ({ value: t.value, label: t.label }))}
          aria-label="Library section"
          styles={{
            root: { padding: 4, backgroundColor: tokens.surfaceContainerLow, border: `1px solid ${alpha(tokens.outlineVariant, 60)}` },
            label: { ...textStyles.subhead, fontWeight: 600 },
          }}
        />
        {/* Only the open panel is mounted, as with the previous tabs. */}
        <Box style={{ paddingTop: 24 }}>
          {tab === 'ideas' && <IdeasPanel refreshKey={refreshKey} />}
          {tab === 'books' && <BooksPanel refreshKey={refreshKey} onOpenLesson={onOpenLesson} />}
          {tab === 'lessons' && <LessonsPanel refreshKey={refreshKey} onOpenLesson={onOpenLesson} />}
          {tab === 'bookmarks' && <BookmarksScreen onSelectArticle={onSelectArticle} />}
        </Box>
      </Box>
    </Box>
  );
}

function IdeasPanel({ refreshKey }: { readonly refreshKey: number }) {
  const { ideas, isLoading, errorMessage, remove, reload } = useSavedIdeas(refreshKey);
  if (isLoading) return <LoadingSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} onRetry={reload} />;
  if (ideas.length > 0) {
    return (
      <Stack gap="sm">
        {ideas.map((idea) => (
          <IdeaRow key={idea.id} idea={idea} onRemove={() => void remove(idea.id).catch(() => undefined)} />
        ))}
      </Stack>
    );
  }
  return <EmptyState title="No saved ideas yet." message="Tap the bookmark on any card in For You to keep it here." />;
}

function IdeaRow({ idea, onRemove }: { readonly idea: SavedIdea; readonly onRemove: () => void }) {
  return (
    <Box
      style={{
        display: 'flex',
        gap: 8,
        padding: '18px 12px 18px 20px',
        borderRadius: radii.card,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <UnstyledButton component="a" href={idea.sourceLink} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: 0 }}>
        {/* Pull-quote rule marks the saved passage. */}
        <Text
          lineClamp={4}
          style={{ ...textStyles.callout, lineHeight: 1.6, color: tokens.primary, paddingLeft: 14, borderLeft: `2px solid ${tokens.primary}` }}
        >
          {idea.text}
        </Text>
        <Text lineClamp={1} style={{ ...textStyles.caption, color: tokens.onSurfaceVariant, marginTop: 12 }}>
          <Box component="span" style={{ color: tokens.primary }}>{idea.sourceTitle}</Box>
          {` · ${relativeDate(new Date(idea.savedAt).toISOString())}`}
        </Text>
      </UnstyledButton>
      <ActionIcon variant="subtle" size={44} aria-label="Remove saved idea" onClick={onRemove} style={{ color: tokens.onSurfaceVariant }}>
        <IconTrash size={18} />
      </ActionIcon>
    </Box>
  );
}

function BooksPanel({ refreshKey, onOpenLesson }: { readonly refreshKey: number; readonly onOpenLesson: (request: LessonRequest) => void }) {
  const { books, isLoading, errorMessage, reload } = useLibraryBooks(refreshKey);
  if (isLoading) return <LoadingSkeleton />;
  if (errorMessage) return <ErrorState message={errorMessage} onRetry={reload} />;
  if (books.length > 0) {
    const inProgress = books.filter((b) => b.completedAt === undefined);
    const finished = books.filter((b) => b.completedAt !== undefined);
    return (
      <Stack gap="xl">
        <BookSection title="In progress" books={inProgress} onOpenLesson={onOpenLesson} />
        <BookSection title="Finished" books={finished} onOpenLesson={onOpenLesson} />
      </Stack>
    );
  }
  return <EmptyState title="No book summaries yet." message="Open a book in Explore, or keep scrolling For You." />;
}

function BookSection({ title, books, onOpenLesson }: { readonly title: string; readonly books: readonly Lesson[]; readonly onOpenLesson: (request: LessonRequest) => void }) {
  if (books.length === 0) return null;
  return (
    <Box component="section">
      <SectionHeading>{title}</SectionHeading>
      {books.map((lesson) => (
        <LessonListItem
          key={lesson.link}
          title={lesson.title}
          feedTitle={lesson.author ?? lesson.feedTitle}
          imageUrl={lesson.imageUrl}
          readMinutes={lesson.readMinutes}
          isComplete={lesson.completedAt !== undefined}
          onOpen={() => onOpenLesson({ link: lesson.link, feedId: 0, title: lesson.title, feedTitle: lesson.feedTitle, description: '', imageUrl: lesson.imageUrl })}
        />
      ))}
    </Box>
  );
}
