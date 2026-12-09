import type { ReactNode } from 'react';
import { ActionIcon, Box, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconBookmark,
  IconBookmarkFilled,
  IconExternalLink,
  IconEyeOff,
  IconSchool,
  IconShare,
  IconVolume,
} from '@tabler/icons-react';
import type { FeedCard } from '../../types';
import { alpha, motion, onPhotoVars, radii, textStyles, tokens } from '../../theme';

export interface CardActions {
  readonly onSave?: () => void;
  readonly onListen?: () => void;
  readonly onOpen?: () => void;
  readonly onLearn?: () => void;
  readonly onShare?: () => void;
  readonly onNotInterested?: () => void;
}

interface FeedCardFrameProps extends CardActions {
  readonly card: FeedCard;
  readonly index: number;
  readonly isSaved: boolean;
  readonly label: string;
  readonly titleId: string;
  readonly openLabel?: string;
  /** The card body fills the card with a photo (news, topic, daily cards):
      the label and phone action row switch to white-on-photo styling. */
  readonly photo?: boolean;
  readonly children: ReactNode;
}

// One full-screen snap page of the For You feed: the card body plus the
// action rail. Actions render only when their handler is given.
export function FeedCardFrame(props: FeedCardFrameProps) {
  const { card, index, label, titleId, photo = false, children } = props;
  const isDesktop = useMediaQuery('(min-width: 768px)');
  return (
    <Box
      component="article"
      data-card-id={card.id}
      data-card-kind={card.kind}
      data-index={index}
      aria-posinset={index + 1}
      aria-setsize={-1}
      aria-labelledby={titleId}
      style={{
        height: '100%',
        scrollSnapAlign: 'start',
        scrollSnapStop: 'always',
        display: 'flex',
        justifyContent: 'center',
        padding: isDesktop ? '16px 72px 16px 16px' : 12,
        boxSizing: 'border-box',
      }}
    >
      <Box style={{ position: 'relative', width: '100%', maxWidth: 480, height: '100%', display: 'flex' }}>
        <Box
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: radii.sheet,
            overflow: 'hidden',
            // Photo bodies draw their image and scrim at zIndex -1.
            position: 'relative',
            isolation: 'isolate',
            backgroundColor: tokens.surfaceContainerLow,
            border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
          }}
        >
          <Box style={{ padding: '16px 20px 0', ...(photo ? onPhotoVars : undefined) }}>
            <Text
              component="span"
              style={{
                ...textStyles.caption,
                display: 'inline-block',
                padding: '5px 12px',
                borderRadius: radii.pill,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: tokens.primary,
                // Over a photo the top of the card has no scrim, so the pill
                // brings its own dark frosted backing to read on light images.
                backgroundColor: photo ? alpha(tokens.scrim, 40) : tokens.surfaceContainerHigh,
                backdropFilter: photo ? 'blur(12px)' : undefined,
                WebkitBackdropFilter: photo ? 'blur(12px)' : undefined,
              }}
            >
              {label}
            </Text>
          </Box>
          {children}
          {/* Phones: actions sit in a row under the content, so they never
              cover text. Desktop: a rail beside the card. */}
          {!isDesktop && <ActionRail {...props} isDesktop={false} photo={photo} />}
        </Box>
        {isDesktop && <ActionRail {...props} isDesktop />}
      </Box>
    </Box>
  );
}

interface RailProps extends CardActions {
  readonly isSaved: boolean;
  readonly isDesktop: boolean;
  readonly openLabel?: string;
  readonly photo?: boolean;
}

function ActionRail({ isSaved, isDesktop, openLabel, photo = false, ...actions }: RailProps) {
  // The desktop rail sits beside the card, not over its photo.
  const onPhoto = photo && !isDesktop;
  return (
    <Box
      role="toolbar"
      aria-label="Card actions"
      style={
        isDesktop
          ? { position: 'absolute', bottom: 0, right: -60, display: 'flex', flexDirection: 'column', gap: 8 }
          : {
              display: 'flex',
              justifyContent: 'space-around',
              gap: 4,
              padding: '8px 12px 12px',
              borderTop: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
              flexShrink: 0,
              ...(onPhoto ? onPhotoVars : undefined),
            }
      }
    >
      <RailButton label={isSaved ? 'Remove from saved' : 'Save'} onClick={actions.onSave} active={isSaved} onPhoto={onPhoto}>
        {isSaved ? <IconBookmarkFilled size={20} /> : <IconBookmark size={20} />}
      </RailButton>
      <RailButton label="Listen" onClick={actions.onListen} onPhoto={onPhoto}>
        <IconVolume size={20} />
      </RailButton>
      <RailButton label={openLabel ?? 'Open'} onClick={actions.onOpen} onPhoto={onPhoto}>
        <IconExternalLink size={20} />
      </RailButton>
      <RailButton label="Learn: turn this article into a lesson" onClick={actions.onLearn} onPhoto={onPhoto}>
        <IconSchool size={20} />
      </RailButton>
      <RailButton label="Share" onClick={actions.onShare} onPhoto={onPhoto}>
        <IconShare size={20} />
      </RailButton>
      <RailButton label="Not interested in this topic" onClick={actions.onNotInterested} onPhoto={onPhoto}>
        <IconEyeOff size={20} />
      </RailButton>
    </Box>
  );
}

interface RailButtonProps {
  readonly label: string;
  readonly onClick?: () => void;
  readonly active?: boolean;
  /** Over a photo: frosted backing. Elsewhere there is nothing to blur. */
  readonly onPhoto?: boolean;
  readonly children: ReactNode;
}

function RailButton({ label, onClick, active = false, onPhoto = false, children }: RailButtonProps) {
  if (!onClick) return null;
  return (
    <ActionIcon
      size={44}
      radius="xl"
      variant="filled"
      aria-label={label}
      aria-pressed={active ? true : undefined}
      onClick={onClick}
      style={{
        backgroundColor: active ? tokens.primary : tokens.surfaceContainerHigh,
        color: active ? tokens.onPrimary : tokens.onSurface,
        border: `1px solid ${active ? tokens.primary : alpha(tokens.outlineVariant, 60)}`,
        backdropFilter: onPhoto ? 'blur(12px)' : undefined,
        WebkitBackdropFilter: onPhoto ? 'blur(12px)' : undefined,
        transition: `background-color ${motion.fast} ${motion.ease}, color ${motion.fast} ${motion.ease}`,
      }}
    >
      {children}
    </ActionIcon>
  );
}
