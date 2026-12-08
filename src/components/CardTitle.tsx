import type { CSSProperties, ReactNode } from 'react';
import { Box, Text, UnstyledButton } from '@mantine/core';

interface CardTitleProps {
  readonly as: 'h2' | 'h3';
  readonly lines: number;
  readonly style: CSSProperties;
  readonly children: ReactNode;
}

// The accessible control of a clickable card that also holds other buttons
// (bookmark, remove). The card itself keeps a mouse onClick but no button
// role, since a role="button" container hides the controls inside it from
// screen readers. Keyboard users focus this title button; its click bubbles
// to the card's onClick, so there is no handler here.
export function CardTitle({ as, lines, style, children }: CardTitleProps) {
  return (
    <Box component={as} style={{ margin: 0 }}>
      <UnstyledButton type="button" style={{ display: 'block', width: '100%', textAlign: 'left', color: 'inherit' }}>
        <Text component="span" lineClamp={lines} style={style}>
          {children}
        </Text>
      </UnstyledButton>
    </Box>
  );
}
