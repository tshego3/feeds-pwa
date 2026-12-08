import { Paper, Text } from '@mantine/core';
import type { LessonCard } from '../../types';
import { alpha, radii, textStyles, tokens } from '../../theme';

interface LessonCardViewProps {
  readonly card: LessonCard;
  readonly label?: string;
}

export function LessonCardView({ card, label = 'Key idea' }: LessonCardViewProps) {
  return (
    <Paper
      radius={radii.card}
      style={{
        minHeight: 280,
        height: '100%',
        padding: 'clamp(22px, 4vw, 32px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <Text
        style={{
          ...textStyles.caption,
          alignSelf: 'flex-start',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          padding: '5px 12px',
          borderRadius: radii.pill,
          color: tokens.primary,
          backgroundColor: tokens.surfaceContainerHigh,
        }}
      >
        {label} {card.index + 1}
      </Text>
      <Text style={{ fontSize: 'clamp(19px, 2.6vw, 23px)', fontWeight: 500, lineHeight: 1.5, letterSpacing: '-0.01em', color: tokens.primary }}>
        {card.text}
      </Text>
    </Paper>
  );
}
