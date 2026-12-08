import { useEffect, useState } from 'react';
import { ActionIcon, Box, Text } from '@mantine/core';
import { IconNews, IconX } from '@tabler/icons-react';
import { SAFE_TOP, alpha, radii, textStyles, tokens } from '../theme';

interface NewArticlesBannerProps {
  readonly count: number;
  readonly onDismiss: () => void;
}

export function NewArticlesBanner({ count, onDismiss }: NewArticlesBannerProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDismiss();
    }, 5000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  if (!visible || count === 0) return null;

  return (
    <Box
      style={{
        position: 'fixed',
        top: `calc(8px + ${SAFE_TOP})`,
        left: 16,
        right: 16,
        zIndex: 300,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <Box
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          minHeight: 44,
          padding: '0 0 0 18px',
          backgroundColor: alpha(tokens.primary, 95),
          borderRadius: radii.pill,
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      >
        <IconNews size={18} color={tokens.onPrimary} />
        <Text style={{ ...textStyles.subhead, fontWeight: 600, color: tokens.onPrimary }}>
          New articles available
        </Text>
        <Box style={{ flex: 1 }} />
        <ActionIcon
          variant="transparent"
          size={44}
          aria-label="Dismiss"
          onClick={onDismiss}
          style={{ color: tokens.onPrimary }}
        >
          <IconX size={16} />
        </ActionIcon>
      </Box>
    </Box>
  );
}
