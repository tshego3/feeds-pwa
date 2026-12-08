import { ActionIcon, Box, Button, Loader, Text, UnstyledButton } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconArrowLeft, IconArticle, IconBookmark, IconBookmarkFilled, IconCheck, IconExternalLink, IconSchool, IconShare, IconTextSize, IconX } from '@tabler/icons-react';
import { useState, useEffect, useRef, useCallback } from 'react';
import type { FeedItem, LessonRequest } from '../types';
import { SAFE_TOP, alpha, radii, textStyles, tokens } from '../theme';
import { pressableProps } from '../components/pressable';
import { isBookmarked, addBookmark, removeBookmark } from '../db';
import { useResolvedImage } from '../hooks/useResolvedImage';
import { toParagraphs } from '../feed/htmlText';

interface ArticleReadingProps {
  readonly article: FeedItem;
  readonly feedTitle: string;
  readonly onBack: () => void;
  readonly onStartLesson: (request: LessonRequest) => void;
}

const FONT_SCALES = [1.0, 1.2, 1.4] as const;

// Sites that refuse framing usually do so instantly, but a slow origin should
// not be reported as blocked before it has had a fair chance to answer.
const FRAME_TIMEOUT_MS = 8000;

type FrameStatus = 'loading' | 'ready' | 'blocked';

export function ArticleReading({ article, feedTitle, onBack, onStartLesson }: ArticleReadingProps) {
  const [bookmarked, setBookmarked] = useState(false);
  const [fontScaleIndex, setFontScaleIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [frameStatus, setFrameStatus] = useState<FrameStatus>('loading');
  const fontScale = FONT_SCALES[fontScaleIndex] ?? 1.0;
  const scrollRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const rafId = useRef(0);
  const copiedTimer = useRef(0);
  const frameTimer = useRef(0);
  const imageUrl = useResolvedImage(article);
  const showLabels = useMediaQuery('(min-width: 768px)');
  const articleUrl = toWebUrl(article.link);

  useEffect(() => {
    isBookmarked(article.link).then(setBookmarked);
  }, [article.link]);

  // The feed list stays mounted behind this overlay. Freezing the page scroll
  // keeps touch gestures from reaching it; the position itself is untouched,
  // so closing the article lands the reader exactly where they left off.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Scroll fires many times per second — write the progress straight to the
  // bar's transform (composited, no layout) at most once per frame instead of
  // re-rendering the whole article on every event.
  const onScroll = useCallback(() => {
    if (rafId.current) return;
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0;
      const el = scrollRef.current;
      const bar = progressRef.current;
      if (!el || !bar) return;
      const max = el.scrollHeight - el.clientHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      bar.style.transform = `scaleX(${progress})`;
    });
  }, []);

  useEffect(() => () => cancelAnimationFrame(rafId.current), []);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  useEffect(() => () => window.clearTimeout(frameTimer.current), []);

  function openReader() {
    setFrameStatus('loading');
    window.clearTimeout(frameTimer.current);
    frameTimer.current = window.setTimeout(() => setFrameStatus('blocked'), FRAME_TIMEOUT_MS);
    setReaderOpen(true);
  }

  function closeReader() {
    window.clearTimeout(frameTimer.current);
    setReaderOpen(false);
  }

  // A frame refused by X-Frame-Options or a frame-ancestors policy still fires
  // load, but it stays on about:blank, which we can read because it is not
  // cross-origin. A page that actually rendered throws on the same read, so the
  // SecurityError is the success signal here.
  function onFrameLoad() {
    window.clearTimeout(frameTimer.current);
    try {
      if (frameRef.current?.contentWindow?.location.href === 'about:blank') {
        setFrameStatus('blocked');
        return;
      }
    } catch {
      // Cross-origin document loaded. Fall through to ready.
    }
    setFrameStatus('ready');
  }

  // Native share sheet where the platform offers one; copying the link is the
  // desktop fallback, confirmed by a brief check mark on the button.
  async function shareArticle() {
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, url: article.link });
      } catch {
        // Dismissing the share sheet rejects with AbortError. Nothing to report.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(article.link);
    } catch {
      // Clipboard access can be blocked; leave the button unchanged rather than
      // claiming a copy that did not happen.
      return;
    }
    setLinkCopied(true);
    copiedTimer.current = window.setTimeout(() => setLinkCopied(false), 2000);
  }

  async function toggleBookmark() {
    if (bookmarked) {
      await removeBookmark(article.link);
      setBookmarked(false);
    } else {
      await addBookmark({
        link: article.link,
        title: article.title,
        description: article.description,
        imageUrl,
        feedTitle,
        savedAt: Date.now(),
      });
      setBookmarked(true);
    }
  }

  function startLesson() {
    onStartLesson({
      link: article.link,
      feedId: article.feedId,
      title: article.title,
      feedTitle,
      description: article.description,
      imageUrl,
    });
  }

  function cycleFontSize() {
    setFontScaleIndex((prev) => (prev + 1) % FONT_SCALES.length);
  }

  const formattedDate = formatDate(article.pubDate);
  const readingMinutes = estimateMinutes(article.description);

  return (
    <Box
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 400,
        display: 'flex',
        flexDirection: 'column',
        paddingTop: SAFE_TOP,
        backgroundColor: tokens.background,
      }}
    >
      {/* Frosted top bar, with the reading progress along its bottom edge */}
      <Box
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '6px clamp(8px, 2vw, 16px)',
          backgroundColor: alpha(tokens.surface, 78),
          backdropFilter: 'saturate(180%) blur(24px)',
          WebkitBackdropFilter: 'saturate(180%) blur(24px)',
          borderBottom: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
          zIndex: 1,
        }}
      >
        <UnstyledButton
          className="fd-pressable"
          onClick={onBack}
          style={{
            ...textStyles.subhead,
            fontWeight: 600,
            minHeight: 44,
            padding: '0 14px 0 10px',
            borderRadius: radii.pill,
            color: tokens.primary,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <IconArrowLeft size={20} stroke={1.75} />
          {showLabels ? 'Back to feed' : 'Back'}
        </UnstyledButton>

        <Box style={{ flex: 1 }} />

        <BarIcon
          label={bookmarked ? 'Remove bookmark' : 'Bookmark'}
          active={bookmarked}
          onClick={toggleBookmark}
        >
          {bookmarked ? <IconBookmarkFilled size={20} /> : <IconBookmark size={20} stroke={1.75} />}
        </BarIcon>
        <BarIcon label={linkCopied ? 'Link copied' : 'Share article'} active={linkCopied} onClick={shareArticle}>
          {linkCopied ? <IconCheck size={20} /> : <IconShare size={20} stroke={1.75} />}
        </BarIcon>
        <BarIcon label="Change text size" active={fontScale !== 1.0} onClick={cycleFontSize}>
          <IconTextSize size={20} stroke={1.75} />
        </BarIcon>

        {articleUrl && (
          <>
            <Box style={{ width: 1, height: 20, margin: '0 6px', backgroundColor: alpha(tokens.outlineVariant, 80) }} />
            <BarIcon label="Learn: turn this article into a lesson" onClick={startLesson} active>
              <IconSchool size={20} stroke={1.75} />
            </BarIcon>
            <UnstyledButton
              onClick={openReader}
              aria-label="Read full article"
              className="fd-pressable"
              style={{
                ...textStyles.subhead,
                fontWeight: 600,
                minHeight: 44,
                minWidth: 44,
                marginLeft: 4,
                padding: showLabels ? '0 16px' : 0,
                borderRadius: radii.pill,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                whiteSpace: 'nowrap',
                color: tokens.onPrimary,
                backgroundColor: tokens.primary,
              }}
            >
              <IconArticle size={18} stroke={1.75} />
              {showLabels && 'Read full article'}
            </UnstyledButton>
          </>
        )}

        {/* Reading progress bar */}
        <Box style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2 }}>
          <Box
            ref={progressRef}
            style={{
              height: '100%',
              backgroundColor: tokens.primary,
              transform: 'scaleX(0)',
              transformOrigin: 'left',
            }}
          />
        </Box>
      </Box>

      {/* Scrollable content */}
      <Box
        ref={scrollRef}
        onScroll={onScroll}
        style={{ flex: 1, overflow: 'auto', overscrollBehavior: 'contain', padding: '0 0 96px' }}
      >
        <Box component="article" style={{ maxWidth: 880, margin: '0 auto', paddingTop: 'clamp(28px, 5vw, 56px)' }}>
          <Box style={{ maxWidth: '68ch', margin: '0 auto', padding: '0 clamp(20px, 4vw, 24px)' }}>
            {/* Kicker: source, date, reading time */}
            <Box style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <Box
                style={{
                  ...textStyles.caption,
                  color: tokens.onPrimary,
                  backgroundColor: tokens.primary,
                  padding: '5px 12px',
                  borderRadius: radii.pill,
                }}
              >
                {feedTitle}
              </Box>
              <Text style={{ ...textStyles.footnote, fontWeight: 500, color: tokens.onSurfaceVariant }}>
                {[formattedDate, readingMinutes].filter(Boolean).join(' · ')}
              </Text>
            </Box>

            {/* Headline */}
            <Text
              component="h1"
              style={{
                ...textStyles.display,
                fontSize: 'clamp(30px, 5vw, 46px)',
                lineHeight: 1.1,
                margin: '0 0 clamp(24px, 4vw, 36px)',
                color: tokens.primary,
              }}
            >
              {article.title}
            </Text>
          </Box>

          {/* Hero image (full color; tap to open viewer) */}
          {imageUrl && (
            <Box style={{ padding: '0 clamp(12px, 3vw, 24px) clamp(28px, 4vw, 40px)' }}>
              <Box
                component="figure"
                className="fd-card"
                aria-label="Open image full screen"
                {...pressableProps(() => setViewerOpen(true))}
                style={{
                  margin: 0,
                  aspectRatio: '16 / 9',
                  borderRadius: radii.card,
                  overflow: 'hidden',
                  border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
                  backgroundColor: tokens.surfaceContainerHigh,
                  cursor: 'zoom-in',
                }}
              >
                <img
                  src={imageUrl}
                  alt={article.title}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </Box>
            </Box>
          )}

          {/* Article body */}
          <Box style={{ maxWidth: '68ch', margin: '0 auto', padding: '0 clamp(20px, 4vw, 24px)' }}>
            {toParagraphs(article.description ?? '').map((paragraph, i) => (
              <Text
                key={i}
                component="p"
                style={{
                  fontSize: 18 * fontScale,
                  lineHeight: 1.75,
                  letterSpacing: '-0.003em',
                  whiteSpace: 'pre-line',
                  margin: '0 0 1.1em',
                  color: tokens.onSurface,
                }}
              >
                {paragraph}
              </Text>
            ))}

            {articleUrl && (
              <ContinueReading hostname={articleUrl.hostname} onRead={openReader} onLearn={startLesson} />
            )}
          </Box>
        </Box>
      </Box>

      {/* In-app article viewer */}
      {readerOpen && articleUrl && (
        <Box
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 500,
            display: 'flex',
            flexDirection: 'column',
            paddingTop: SAFE_TOP,
            backgroundColor: tokens.background,
          }}
        >
          <Box
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 8px',
              backgroundColor: alpha(tokens.surface, 78),
              backdropFilter: 'saturate(180%) blur(24px)',
              WebkitBackdropFilter: 'saturate(180%) blur(24px)',
              borderBottom: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
            }}
          >
            <BarIcon label="Close full article" onClick={closeReader}>
              <IconX size={20} stroke={1.75} />
            </BarIcon>

            <Box style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center' }}>
              <Text
                style={{
                  ...textStyles.footnote,
                  fontWeight: 600,
                  color: tokens.onSurfaceVariant,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  padding: '6px 14px',
                  borderRadius: radii.pill,
                  backgroundColor: tokens.surfaceContainerHigh,
                  maxWidth: '100%',
                }}
              >
                {articleUrl.hostname}
              </Text>
            </Box>

            <ActionIcon
              component="a"
              href={articleUrl.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open in browser"
              variant="subtle"
              size={44}
              style={{ color: tokens.primary }}
            >
              <IconExternalLink size={20} stroke={1.75} />
            </ActionIcon>
          </Box>

          <Box style={{ flex: 1, position: 'relative' }}>
            <iframe
              ref={frameRef}
              src={articleUrl.href}
              title={article.title}
              onLoad={onFrameLoad}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              style={{ width: '100%', height: '100%', border: 'none' }}
            />

            {frameStatus !== 'ready' && (
              <Box
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 16,
                  padding: 24,
                  textAlign: 'center',
                  backgroundColor: tokens.background,
                }}
              >
                {frameStatus === 'loading' && <Loader color="gray" size="sm" />}
                <Text style={{ ...textStyles.callout, color: tokens.onSurfaceVariant, maxWidth: 360 }}>
                  {frameStatus === 'loading'
                    ? 'Loading article...'
                    : 'This site does not allow reading inside the app.'}
                </Text>

                {frameStatus === 'blocked' && (
                  <UnstyledButton
                    component="a"
                    href={articleUrl.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fd-pressable"
                    style={{
                      ...textStyles.callout,
                      fontWeight: 600,
                      minHeight: 44,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      color: tokens.onPrimary,
                      backgroundColor: tokens.primary,
                      padding: '10px 22px',
                      borderRadius: radii.pill,
                    }}
                  >
                    Open in browser
                    <IconExternalLink size={16} />
                  </UnstyledButton>
                )}
              </Box>
            )}
          </Box>
        </Box>
      )}

      {/* Fullscreen image viewer */}
      {viewerOpen && imageUrl && (
        <Box
          onClick={() => setViewerOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: alpha(tokens.scrim, 94),
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            cursor: 'zoom-out',
          }}
        >
          <img
            src={imageUrl}
            alt={article.title}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
            }}
          />
          <ActionIcon
            onClick={() => setViewerOpen(false)}
            aria-label="Close image viewer"
            size={44}
            variant="subtle"
            style={{
              position: 'absolute',
              top: `calc(16px + ${SAFE_TOP})`,
              right: 16,
              backgroundColor: alpha(tokens.onScrim, 15),
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              color: tokens.onScrim,
            }}
          >
            <IconX size={20} />
          </ActionIcon>
        </Box>
      )}
    </Box>
  );
}

interface BarIconProps {
  readonly label: string;
  readonly onClick: () => void;
  readonly active?: boolean;
  readonly children: React.ReactNode;
}

// 44px icon button for the frosted top bars.
function BarIcon({ label, onClick, active = false, children }: BarIconProps) {
  return (
    <ActionIcon
      variant="subtle"
      size={44}
      aria-label={label}
      onClick={onClick}
      style={{ color: active ? tokens.primary : tokens.onSurfaceVariant }}
    >
      {children}
    </ActionIcon>
  );
}

interface ContinueReadingProps {
  readonly hostname: string;
  readonly onRead: () => void;
  readonly onLearn: () => void;
}

// End-of-summary card: the feed only carries a summary, so the natural next
// step is the full article (or a lesson built from it).
function ContinueReading({ hostname, onRead, onLearn }: ContinueReadingProps) {
  return (
    <Box
      style={{
        marginTop: 40,
        padding: 20,
        borderRadius: radii.card,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <Box>
        <Text style={{ ...textStyles.headline, color: tokens.primary }}>Continue reading</Text>
        <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, marginTop: 4 }}>
          The full story is on {hostname}
        </Text>
      </Box>
      <Box style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button
          size="md"
          onClick={onRead}
          leftSection={<IconArticle size={18} />}
          style={{ backgroundColor: tokens.primary, color: tokens.onPrimary }}
        >
          Read full article
        </Button>
        <Button
          size="md"
          variant="default"
          onClick={onLearn}
          leftSection={<IconSchool size={18} />}
          style={{ backgroundColor: 'transparent', color: tokens.primary, borderColor: tokens.outlineVariant }}
        >
          Learn from it
        </Button>
      </Box>
    </Box>
  );
}

// "4 min read", from the summary text at ~230 words a minute. Empty for very
// short summaries, where a reading time adds nothing.
function estimateMinutes(text: string | undefined): string {
  const words = text?.trim().split(/\s+/).length ?? 0;
  if (words < 120) return '';
  return `${Math.max(1, Math.round(words / 230))} min read`;
}

// Feed links are untrusted input, and an iframe src accepts scheme handlers a
// plain link would not. Only http(s) targets reach the viewer.
function toWebUrl(link: string): URL | null {
  try {
    const url = new URL(link);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    // Relative or malformed links cannot be opened. Hide the control instead.
    return null;
  }
}

function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr.substring(0, 16);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return dateStr.substring(0, 16);
  }
}
