import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActionIcon, Box, Skeleton, Stack, Tabs, Text, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconExternalLink } from '@tabler/icons-react';
import type { Lesson, LessonRequest } from '../types';
import { SAFE_TOP, alpha, motion, radii, textStyles, tokens } from '../theme';
import { SPEECH_RATES } from '../preferences';
import { useLesson } from '../hooks/useLesson';
import { useSpeech } from '../hooks/useSpeech';
import { ErrorState, EmptyState } from '../components/StateViews';
import { LessonCardCarousel } from '../components/learning/LessonCardCarousel';
import { TextSummaryList } from '../components/learning/TextSummaryList';
import { AudioSummaryPlayer } from '../components/learning/AudioSummaryPlayer';

interface LessonViewProps {
  readonly request: LessonRequest;
  readonly onClose: () => void;
  readonly onCompleted: () => void;
}

// Full-screen overlay. zIndex 450 sits above ArticleReading (400), which can
// open a lesson for the article on screen.
export function LessonView({ request, onClose, onCompleted }: LessonViewProps) {
  const { lesson, isLoading, errorMessage, retry, markComplete } = useLesson(request);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const complete = useCallback(() => {
    markComplete()
      .then(onCompleted)
      .catch(() => {
        // Progress is best effort; the lesson itself stays readable.
      });
  }, [markComplete, onCompleted]);

  return (
    <Box
      role="dialog"
      aria-modal="true"
      aria-label={`Lesson: ${request.title}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 450,
        display: 'flex',
        flexDirection: 'column',
        paddingTop: SAFE_TOP,
        backgroundColor: tokens.background,
      }}
    >
      <LessonHeader title={request.title} onClose={onClose} />
      <Box style={{ flex: 1, overflow: 'auto', overscrollBehavior: 'contain' }}>
        <Box style={{ maxWidth: 720, margin: '0 auto', padding: 'clamp(20px, 4vw, 32px) clamp(16px, 4vw, 24px) 96px' }}>
          {isLoading ? (
            <LessonSkeleton isBook={request.book !== undefined} />
          ) : errorMessage ? (
            <ErrorState message={errorMessage} onRetry={retry} />
          ) : lesson ? (
            <LessonBody lesson={lesson} onComplete={complete} />
          ) : (
            <EmptyState title="No lesson yet." message="No lesson content yet." />
          )}
        </Box>
      </Box>
    </Box>
  );
}

function LessonHeader({ title, onClose }: { readonly title: string; readonly onClose: () => void }) {
  return (
    <Box
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 8px',
        borderBottom: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
        backgroundColor: alpha(tokens.surface, 78),
        backdropFilter: 'saturate(180%) blur(24px)',
        WebkitBackdropFilter: 'saturate(180%) blur(24px)',
      }}
    >
      <ActionIcon variant="subtle" size={44} aria-label="Close lesson" onClick={onClose} style={{ color: tokens.primary }}>
        <IconArrowLeft size={20} stroke={1.75} />
      </ActionIcon>
      <Text lineClamp={1} style={{ ...textStyles.callout, flex: 1, fontWeight: 600, color: tokens.primary, paddingRight: 44, textAlign: 'center' }}>
        {title}
      </Text>
    </Box>
  );
}

function LessonSkeleton({ isBook }: { readonly isBook: boolean }) {
  return (
    <Stack gap="md">
      {isBook && (
        <Text aria-live="polite" style={{ ...textStyles.subhead, color: tokens.textSecondary }}>
          Summarizing this book. This can take up to a minute the first time.
        </Text>
      )}
      <Skeleton height={200} radius={radii.card} />
      <Skeleton height={48} radius={radii.pill} />
      <Skeleton height={280} radius={radii.card} />
    </Stack>
  );
}

function LessonBody({ lesson, onComplete }: { readonly lesson: Lesson; readonly onComplete: () => void }) {
  const isComplete = lesson.completedAt !== undefined;
  if (lesson.kind === 'book') return <BookLessonBody lesson={lesson} onComplete={onComplete} />;
  return (
    <Stack gap="lg">
      {lesson.imageUrl && (
        <Box style={{ aspectRatio: '16 / 9', borderRadius: radii.card, overflow: 'hidden', backgroundColor: tokens.surfaceContainerHigh }}>
          <img src={lesson.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </Box>
      )}
      <Box>
        <Text component="h1" style={{ ...textStyles.title, fontSize: 'clamp(24px, 4vw, 30px)', lineHeight: 1.15, color: tokens.primary, margin: 0 }}>
          {lesson.title}
        </Text>
        <Text style={{ ...textStyles.footnote, fontWeight: 500, color: tokens.textSecondary, marginTop: 8 }}>
          {lesson.feedTitle} · {lesson.readMinutes} min read
        </Text>
      </Box>
      <PillTabs
        tabs={[
          {
            value: 'cards',
            label: 'Cards',
            panel: <LessonCardCarousel cards={lesson.cards} title={lesson.title} isComplete={isComplete} onComplete={onComplete} />,
          },
          { value: 'summary', label: 'Summary', panel: <TextSummaryList summary={lesson.summary} source={lesson.summarySource} /> },
          { value: 'listen', label: 'Listen', panel: <ListenPanel summary={lesson.summary} onComplete={onComplete} /> },
        ]}
      />
      <SourceLink href={lesson.link} label="Read the original" />
    </Stack>
  );
}

// Book summaries: cover beside the title, "Idea N" cards, and the quotes.
function BookLessonBody({ lesson, onComplete }: { readonly lesson: Lesson; readonly onComplete: () => void }) {
  const isComplete = lesson.completedAt !== undefined;
  const quotes = lesson.quotes ?? [];
  // Stable reference: useSpeech cancels playback whenever its segments change.
  const ideaTexts = useMemo(() => lesson.cards.map((card) => card.text), [lesson.cards]);
  return (
    <Stack gap="lg">
      <Box style={{ display: 'flex', gap: 20, alignItems: 'flex-end' }}>
        {lesson.imageUrl && (
          <img
            src={lesson.imageUrl}
            alt=""
            style={{
              width: 104,
              height: 156,
              objectFit: 'cover',
              borderRadius: radii.control + 2,
              border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
              flexShrink: 0,
            }}
          />
        )}
        <Box style={{ minWidth: 0 }}>
          <Text component="h1" style={{ ...textStyles.title, fontSize: 'clamp(24px, 4vw, 30px)', lineHeight: 1.15, color: tokens.primary, margin: 0 }}>
            {lesson.title}
          </Text>
          <Text style={{ ...textStyles.footnote, fontWeight: 500, color: tokens.textSecondary, marginTop: 8 }}>
            {lesson.author ?? lesson.feedTitle} · {lesson.cards.length} ideas · {lesson.readMinutes} min
          </Text>
        </Box>
      </Box>
      <PillTabs
        tabs={[
          {
            value: 'cards',
            label: 'Ideas',
            panel: (
              <LessonCardCarousel cards={lesson.cards} title={lesson.title} isComplete={isComplete} onComplete={onComplete} cardLabel="Idea" />
            ),
          },
          {
            value: 'summary',
            label: 'Summary',
            panel: (
              <Stack gap="xl">
                <TextSummaryList summary={lesson.summary} source={lesson.summarySource} />
                {quotes.length > 0 && <QuoteList quotes={quotes} />}
              </Stack>
            ),
          },
          { value: 'listen', label: 'Listen', panel: <ListenPanel summary={ideaTexts} onComplete={onComplete} /> },
        ]}
      />
      <SourceLink href={lesson.link} label="Public domain text" />
    </Stack>
  );
}

function QuoteList({ quotes }: { readonly quotes: readonly string[] }) {
  return (
    <Box component="section">
      <Text component="h2" style={{ ...textStyles.caption, letterSpacing: '0.06em', textTransform: 'uppercase', color: tokens.textSecondary, margin: '0 0 12px' }}>
        Quotes
      </Text>
      <Stack gap="md">
        {quotes.map((quote) => (
          <Text
            key={quote}
            component="blockquote"
            style={{
              ...textStyles.body,
              fontSize: 17,
              fontStyle: 'italic',
              margin: 0,
              padding: '14px 18px',
              borderRadius: radii.control,
              borderLeft: `3px solid ${tokens.primary}`,
              backgroundColor: tokens.surfaceContainerLow,
              color: tokens.onSurface,
            }}
          >
            {quote}
          </Text>
        ))}
      </Stack>
    </Box>
  );
}

function ListenPanel({ summary, onComplete }: { readonly summary: readonly string[]; readonly onComplete: () => void }) {
  const speech = useSpeech(summary, onComplete);
  return (
    <AudioSummaryPlayer
      segments={summary}
      status={speech.status}
      currentIndex={speech.currentIndex}
      rate={speech.rate}
      rates={SPEECH_RATES}
      voices={speech.voices}
      voiceUri={speech.voiceUri}
      onPlay={speech.play}
      onPause={speech.pause}
      onStop={speech.stop}
      onRateChange={speech.setRate}
      onVoiceChange={speech.setVoiceUri}
    />
  );
}

interface PillTab {
  readonly value: string;
  readonly label: string;
  readonly panel: ReactNode;
}

// Segmented pill tabs. keepMounted={false} unmounts the Listen panel on tab
// change, which stops speech.
function PillTabs({ tabs }: { readonly tabs: readonly PillTab[] }) {
  const [value, setValue] = useState(tabs[0]?.value ?? '');
  return (
    <Tabs value={value} onChange={(next) => next && setValue(next)} keepMounted={false} variant="unstyled">
      <Tabs.List
        grow
        style={{
          padding: 4,
          gap: 4,
          borderRadius: radii.pill,
          backgroundColor: tokens.surfaceContainerLow,
          border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
        }}
      >
        {tabs.map((tab) => {
          const active = tab.value === value;
          return (
            <Tabs.Tab
              key={tab.value}
              value={tab.value}
              style={{
                ...textStyles.subhead,
                fontWeight: 600,
                minHeight: 40,
                borderRadius: radii.pill,
                color: active ? tokens.onPrimary : tokens.onSurfaceVariant,
                backgroundColor: active ? tokens.primary : 'transparent',
                transition: `background-color ${motion.base} ${motion.ease}, color ${motion.base} ${motion.ease}`,
              }}
            >
              {tab.label}
            </Tabs.Tab>
          );
        })}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Panel key={tab.value} value={tab.value} pt="lg">
          {tab.panel}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}

function SourceLink({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <UnstyledButton
      component="a"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="fd-pressable"
      style={{
        ...textStyles.subhead,
        fontWeight: 600,
        alignSelf: 'flex-start',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        minHeight: 44,
        padding: '0 18px',
        borderRadius: radii.pill,
        border: `1px solid ${tokens.outlineVariant}`,
        color: tokens.primary,
      }}
    >
      {label} <IconExternalLink size={16} aria-hidden />
    </UnstyledButton>
  );
}
