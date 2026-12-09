import { useState, type ReactNode } from 'react';
import { Box, Button, Text, UnstyledButton } from '@mantine/core';
import { IconCheck, IconX } from '@tabler/icons-react';
import type { BookRef, FeedItem, LessonCard, QuizQuestion, SavedIdea, StreakSummary, TopicSummary } from '../../types';
import { alpha, onPhotoVars, radii, textStyles, tokens } from '../../theme';
import { splitSentences } from '../../learning/text';
import { mirrorTextUrls } from '../../learning/sources';
import { SourceAttribution } from './SourceAttribution';
import { DailyGoalRing } from './DailyGoalRing';
import { ArticleImage } from '../ArticleImage';
import { useResolvedImage } from '../../hooks/useResolvedImage';
import { relativeDate } from '../dateLabels';
import { PhotoScrim, TEXT_SCRIM_FADE_PX, textScrimStyle } from '../PhotoScrim';

// Card bodies for the For You feed. Each renders from props only and sits
// inside FeedCardFrame. All text renders as React text nodes.

const WIKIPEDIA_LICENSE = 'CC BY-SA 4.0';

interface TitledProps {
  readonly titleId: string;
}

export function ArticleInsightCard({ article, feedTitle, titleId }: TitledProps & { readonly article: FeedItem; readonly feedTitle: string }) {
  const teaser = splitSentences(article.description).slice(0, 2).join(' ');
  // Feed image first, then the article page's og:image (same as the Dashboard).
  const imageUrl = useResolvedImage(article);
  return (
    <PhotoBody photo={<ArticleImage src={imageUrl} label={feedTitle} grayscale backdrop />}>
      <MetaRow source={feedTitle} date={relativeDate(article.pubDate)} />
      <CardTitle id={titleId} size={28} lines={3}>{article.title}</CardTitle>
      {teaser !== '' && <Body lines={3}>{teaser}</Body>}
    </PhotoBody>
  );
}

export function BookIdeaCard({ book, idea, total, coverUrl, titleId }: TitledProps & { readonly book: BookRef; readonly idea: LessonCard; readonly total: number; readonly coverUrl: string }) {
  return (
    <>
      <CardBody>
        <Box style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Box style={{ width: 64, height: 96, borderRadius: radii.control - 2, overflow: 'hidden', flexShrink: 0, border: `1px solid ${alpha(tokens.outlineVariant, 60)}` }}>
            <ArticleImage src={coverUrl} label={book.title} compact />
          </Box>
          <Box style={{ minWidth: 0 }}>
            <CardTitle id={titleId} size={17}>{book.title}</CardTitle>
            <Muted>{book.author} · Idea {idea.index + 1} of {total}</Muted>
          </Box>
        </Box>
        <Text style={{ fontSize: 21, fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.55, color: tokens.primary }}>{idea.text}</Text>
      </CardBody>
      <SourceAttribution label="Public domain text" href={bookTextHref(book)} />
    </>
  );
}

export function QuoteCard({ text, book, titleId }: TitledProps & { readonly text: string; readonly book: BookRef }) {
  return (
    <>
      <CardBody center>
        <Text aria-hidden style={{ fontSize: 64, lineHeight: 0.6, fontWeight: 700, color: tokens.outline }}>“</Text>
        <Text id={titleId} component="blockquote" style={{ margin: 0, fontSize: 'clamp(22px, 2.4vw, 26px)', lineHeight: 1.45, fontWeight: 600, letterSpacing: '-0.02em', color: tokens.primary }}>
          {`“${text}”`}
        </Text>
        <Muted>{book.author}, {book.title}</Muted>
      </CardBody>
      <SourceAttribution label="Public domain text" href={bookTextHref(book)} />
    </>
  );
}

export function TopicCard({ topic, titleId, label }: TitledProps & { readonly topic: TopicSummary; readonly label?: string }) {
  return (
    <PhotoBody photo={<ArticleImage src={topic.thumbnailUrl} label={topic.title} grayscale backdrop />}>
      {label && <MetaRow source={label} />}
      <CardTitle id={titleId} size={28} lines={3}>{topic.title}</CardTitle>
      <Body lines={5}>{topic.extract}</Body>
      <SourceAttribution label="Wikipedia" href={topic.pageUrl} license={WIKIPEDIA_LICENSE} inline />
    </PhotoBody>
  );
}

export function QuizCard({ quiz, titleId, onAnswered }: TitledProps & { readonly quiz: QuizQuestion; readonly onAnswered: (correct: boolean) => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  function answer(option: string) {
    if (choice !== null) return;
    setChoice(option);
    onAnswered(option === quiz.correct);
  }
  return (
    <>
      <CardBody>
        <Muted>Quiz · {quiz.categoryName} · {quiz.difficulty}</Muted>
        <CardTitle id={titleId} size={20}>{quiz.question}</CardTitle>
        <Box style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {quiz.options.map((option) => (
            <QuizOption key={option} option={option} choice={choice} correct={quiz.correct} onPick={answer} />
          ))}
        </Box>
        <Text aria-live="polite" style={{ ...textStyles.subhead, color: tokens.textSecondary, minHeight: 20 }}>
          {choice === null ? '' : choice === quiz.correct ? 'Correct.' : `Not quite. The answer is ${quiz.correct}.`}
        </Text>
      </CardBody>
      <SourceAttribution label="Open Trivia DB" href="https://opentdb.com/" license="CC BY-SA 4.0" />
    </>
  );
}

function QuizOption({ option, choice, correct, onPick }: { readonly option: string; readonly choice: string | null; readonly correct: string; readonly onPick: (o: string) => void }) {
  const revealed = choice !== null;
  const isRight = revealed && option === correct;
  const isWrongPick = revealed && option === choice && option !== correct;
  return (
    <UnstyledButton
      className={revealed ? undefined : 'fd-pressable'}
      onClick={() => onPick(option)}
      disabled={revealed}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, minHeight: 48, padding: '12px 16px', borderRadius: radii.control + 2,
        border: `1px solid ${isRight ? tokens.primary : isWrongPick ? tokens.error : alpha(tokens.outlineVariant, 60)}`,
        backgroundColor: isRight ? tokens.primary : tokens.surfaceContainerHigh,
        color: isRight ? tokens.onPrimary : isWrongPick ? tokens.error : tokens.onSurface,
      }}
    >
      <Text style={{ ...textStyles.callout, fontWeight: 500, flex: 1, color: 'inherit' }}>{option}</Text>
      {isRight && <IconCheck size={18} aria-label="Correct answer" />}
      {isWrongPick && <IconX size={18} aria-label="Your answer" />}
    </UnstyledButton>
  );
}

export function ReviewCard({ idea, titleId, onAnswer }: TitledProps & { readonly idea: SavedIdea; readonly onAnswer: (remembered: boolean) => void }) {
  const [answered, setAnswered] = useState(false);
  function answer(remembered: boolean) {
    setAnswered(true);
    onAnswer(remembered);
  }
  return (
    <CardBody center>
      <CardTitle id={titleId} size={18}>Remember this?</CardTitle>
      <Text style={{ fontSize: 21, fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.55, color: tokens.primary }}>{idea.text}</Text>
      <Muted>{idea.sourceTitle}</Muted>
      {answered ? (
        <Muted>Got it. We will bring it back later.</Muted>
      ) : (
        <Box style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <PrimaryButton onClick={() => answer(true)}>I remember</PrimaryButton>
          <SecondaryButton onClick={() => answer(false)}>Show again</SecondaryButton>
        </Box>
      )}
    </CardBody>
  );
}

export function GoalCard({ ideasViewed, goal, streak, titleId, onKeepGoing, onDone }: TitledProps & { readonly ideasViewed: number; readonly goal: number; readonly streak: StreakSummary; readonly onKeepGoing: () => void; readonly onDone: () => void }) {
  const days = streak.current === 1 ? 'day' : 'days';
  return (
    <CardBody center>
      <DailyGoalRing value={ideasViewed} goal={goal} size={120} />
      <CardTitle id={titleId}>Daily goal reached</CardTitle>
      <Body>{`${ideasViewed} ideas today. Your streak is ${streak.current} ${days}.`}</Body>
      <Box style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <PrimaryButton onClick={onDone}>Done for today</PrimaryButton>
        <SecondaryButton onClick={onKeepGoing}>Keep scrolling</SecondaryButton>
      </Box>
    </CardBody>
  );
}

export function EndCard({ titleId, onCheckNew }: TitledProps & { readonly onCheckNew: () => void }) {
  return (
    <CardBody center>
      <CardTitle id={titleId}>You are all caught up</CardTitle>
      <Body>You have seen everything new from your feeds and interests. New articles, topics, and book ideas arrive as your feeds update.</Body>
      <Box>
        <PrimaryButton onClick={onCheckNew}>Check for new</PrimaryButton>
      </Box>
    </CardBody>
  );
}

function bookTextHref(book: BookRef): string {
  return mirrorTextUrls(book.gutenbergId)[0] ?? '';
}

// Text-only cards (book idea, quote, quiz, review, goal, end).
function CardBody({ center = false, children }: { readonly center?: boolean; readonly children: ReactNode }) {
  return (
    <Box style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', justifyContent: center ? 'center' : 'flex-start', gap: 12, padding: '18px 22px' }}>
      {children}
    </Box>
  );
}

// Matches the Feeds hero card: the photo fills the card, and the text sits at
// the bottom over a blur-and-scrim that fades out towards the top.
function PhotoBody({ photo, children }: { readonly photo: ReactNode; readonly children: ReactNode }) {
  return (
    <>
      <Box aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1 }}>
        {photo}
      </Box>
      <PhotoScrim height="72%" />
      <Box style={{ flex: 1, minHeight: 24 }} />
      <Box
        style={{
          ...onPhotoVars,
          ...textScrimStyle,
          maxHeight: '72%',
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          padding: `${18 + TEXT_SCRIM_FADE_PX}px 22px 18px`,
        }}
      >
        {children}
      </Box>
    </>
  );
}

// Source pill and date, as on the Feeds hero card. Either may be empty.
function MetaRow({ source, date }: { readonly source: string; readonly date?: string }) {
  if (!source && !date) return null;
  return (
    <Box style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {source && <Text
        component="span"
        style={{
          ...textStyles.caption,
          padding: '5px 10px',
          borderRadius: radii.pill,
          color: tokens.primary,
          backgroundColor: alpha(tokens.scrim, 40),
        }}
      >
        {source}
      </Text>}
      {date && <Text component="span" style={{ ...textStyles.caption, fontWeight: 500, color: tokens.textSecondary }}>{date}</Text>}
    </Box>
  );
}

function CardTitle({ id, size = 24, lines, children }: { readonly id: string; readonly size?: number; readonly lines?: number; readonly children: ReactNode }) {
  return (
    <Text id={id} component="h2" lineClamp={lines} style={{ ...textStyles.title, margin: 0, fontSize: size, lineHeight: 1.18, color: tokens.primary }}>
      {children}
    </Text>
  );
}

function Muted({ children }: { readonly children: ReactNode }) {
  return <Text style={{ ...textStyles.footnote, fontWeight: 500, color: tokens.textSecondary }}>{children}</Text>;
}

function Body({ lines, children }: { readonly lines?: number; readonly children: ReactNode }) {
  return <Text lineClamp={lines} style={{ ...textStyles.body, lineHeight: 1.6, color: tokens.onSurface }}>{children}</Text>;
}

function PrimaryButton({ onClick, children }: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <Button size="md" onClick={onClick} style={{ backgroundColor: tokens.primary, color: tokens.onPrimary }}>
      {children}
    </Button>
  );
}

function SecondaryButton({ onClick, children }: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <Button
      size="md"
      variant="default"
      onClick={onClick}
      style={{ backgroundColor: tokens.surfaceContainerHigh, color: tokens.primary, border: `1px solid ${alpha(tokens.outlineVariant, 60)}` }}
    >
      {children}
    </Button>
  );
}
