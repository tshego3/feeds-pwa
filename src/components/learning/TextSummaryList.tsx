import { Box, Text } from '@mantine/core';
import type { SummarySource } from '../../types';
import { radii, textStyles, tokens } from '../../theme';

interface TextSummaryListProps {
  readonly summary: readonly string[];
  readonly source: SummarySource;
}

const SOURCE_LABELS: Readonly<Record<SummarySource, string>> = {
  extractive: 'Key sentences',
  'on-device': 'On-device AI',
};

export function TextSummaryList({ summary, source }: TextSummaryListProps) {
  return (
    <Box>
      <Text
        style={{
          ...textStyles.caption,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: tokens.onSurfaceVariant,
          marginBottom: 16,
        }}
      >
        {SOURCE_LABELS[source]}
      </Text>
      <Box component="ol" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {summary.map((sentence, i) => (
          <Box component="li" key={i} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <Box
              aria-hidden
              style={{
                ...textStyles.caption,
                width: 26,
                height: 26,
                flexShrink: 0,
                marginTop: 1,
                borderRadius: radii.pill,
                display: 'grid',
                placeItems: 'center',
                color: tokens.primary,
                backgroundColor: tokens.surfaceContainerHigh,
              }}
            >
              {i + 1}
            </Box>
            <Text style={{ ...textStyles.body, lineHeight: 1.65, color: tokens.onSurface }}>{sentence}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
