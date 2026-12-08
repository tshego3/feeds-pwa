import type { ReactNode } from 'react';
import { Box, Text } from '@mantine/core';
import { textStyles, tokens } from '../theme';

interface ScreenHeaderProps {
  readonly title: string;
  /** Small line under the title, e.g. "18 articles". */
  readonly subtitle?: string;
  /** Controls aligned to the right of the title. */
  readonly actions?: ReactNode;
}

// The one page header every top-level screen uses: large bold title, an
// optional muted subtitle, optional actions on the right.
export function ScreenHeader({ title, subtitle, actions }: ScreenHeaderProps) {
  return (
    <Box
      component="header"
      style={{ display: 'flex', alignItems: 'flex-end', gap: 16, padding: 'clamp(20px, 4vw, 40px) clamp(16px, 3vw, 24px) 20px' }}
    >
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text component="h1" style={{ ...textStyles.display, margin: 0, color: tokens.primary }}>
          {title}
        </Text>
        {subtitle && (
          <Text style={{ ...textStyles.subhead, color: tokens.onSurfaceVariant, marginTop: 6 }}>{subtitle}</Text>
        )}
      </Box>
      {actions}
    </Box>
  );
}
