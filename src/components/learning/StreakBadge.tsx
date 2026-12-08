import { Box, Skeleton, Text } from '@mantine/core';
import { IconCheck, IconFlame } from '@tabler/icons-react';
import type { StreakSummary } from '../../types';
import { alpha, radii, textStyles, tokens } from '../../theme';

interface StreakBadgeProps {
  readonly streak: StreakSummary;
  readonly isLoading: boolean;
}

export function StreakBadge({ streak, isLoading }: StreakBadgeProps) {
  if (isLoading) return <Skeleton height={104} radius={radii.card} />;

  const dayLabel = streak.current === 1 ? 'day streak' : 'days streak';
  return (
    <Box
      component="section"
      aria-label="Learning streak"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: 20,
        borderRadius: radii.card,
        backgroundColor: tokens.surfaceContainerLow,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <Box
        aria-hidden
        style={{
          width: 56,
          height: 56,
          flexShrink: 0,
          borderRadius: radii.control + 4,
          display: 'grid',
          placeItems: 'center',
          backgroundColor: streak.activeToday ? tokens.primary : tokens.surfaceContainerHigh,
          color: streak.activeToday ? tokens.onPrimary : tokens.onSurfaceVariant,
        }}
      >
        <IconFlame size={28} stroke={1.75} />
      </Box>
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ display: 'flex', alignItems: 'baseline', gap: 8, color: tokens.primary }}>
          <Box component="span" style={{ ...textStyles.display, fontSize: 32 }}>{streak.current}</Box>
          <Box component="span" style={{ ...textStyles.subhead, color: tokens.onSurfaceVariant }}>{dayLabel}</Box>
        </Text>
        <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, marginTop: 2 }}>
          Best: {streak.longest}
        </Text>
      </Box>
      <TodayStatus activeToday={streak.activeToday} />
    </Box>
  );
}

function TodayStatus({ activeToday }: { readonly activeToday: boolean }) {
  if (!activeToday) {
    return (
      <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, maxWidth: 150, textAlign: 'right' }}>
        Complete a lesson to keep your streak
      </Text>
    );
  }
  return (
    <Box
      style={{
        ...textStyles.caption,
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        flexShrink: 0,
        padding: '6px 12px',
        borderRadius: radii.pill,
        color: tokens.primary,
        backgroundColor: tokens.surfaceContainerHigh,
      }}
    >
      <IconCheck size={14} stroke={2.5} aria-hidden />
      Done today
    </Box>
  );
}
