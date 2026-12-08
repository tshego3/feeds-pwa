import { Box, Text, UnstyledButton, VisuallyHidden } from '@mantine/core';
import { IconCheck, IconChevronRight } from '@tabler/icons-react';
import { radii, textStyles, tokens } from '../../theme';
import { ArticleImage } from '../ArticleImage';

interface LessonListItemProps {
  readonly title: string;
  readonly feedTitle: string;
  readonly imageUrl?: string;
  readonly readMinutes?: number;
  readonly isComplete: boolean;
  readonly onOpen: () => void;
}

export function LessonListItem({ title, feedTitle, imageUrl, readMinutes, isComplete, onOpen }: LessonListItemProps) {
  const meta = readMinutes === undefined ? feedTitle : `${feedTitle} · ${readMinutes} min`;

  return (
    <UnstyledButton
      className="fd-pressable"
      onClick={onOpen}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        width: '100%',
        minHeight: 44,
        padding: 10,
        borderRadius: radii.card - 4,
      }}
    >
      <Thumbnail imageUrl={imageUrl} label={feedTitle} />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text lineClamp={2} style={{ ...textStyles.headline, fontSize: 15, color: tokens.primary }}>
          {title}
        </Text>
        <Text lineClamp={1} style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, marginTop: 4 }}>{meta}</Text>
      </Box>
      {isComplete ? (
        <Box
          style={{
            width: 28,
            height: 28,
            flexShrink: 0,
            borderRadius: radii.pill,
            display: 'grid',
            placeItems: 'center',
            backgroundColor: tokens.primary,
            color: tokens.onPrimary,
          }}
        >
          <IconCheck size={16} stroke={2.5} aria-hidden />
          <VisuallyHidden>Completed</VisuallyHidden>
        </Box>
      ) : (
        <IconChevronRight size={18} stroke={1.75} aria-hidden style={{ color: tokens.outline, flexShrink: 0 }} />
      )}
    </UnstyledButton>
  );
}

function Thumbnail({ imageUrl, label }: { readonly imageUrl?: string; readonly label: string }) {
  return (
    <Box style={{ width: 64, height: 64, flexShrink: 0, borderRadius: radii.control, overflow: 'hidden' }}>
      <ArticleImage src={imageUrl} label={label} compact />
    </Box>
  );
}
