import { Anchor, Text } from '@mantine/core';
import { textStyles, tokens } from '../../theme';

interface SourceAttributionProps {
  readonly label: string;
  readonly href: string;
  readonly license?: string;
  /** Inside a card body that already has padding. */
  readonly inline?: boolean;
}

// Credit line required by CC BY-SA sources (Wikipedia, Open Trivia DB) and
// shown for public-domain books too.
export function SourceAttribution({ label, href, license, inline = false }: SourceAttributionProps) {
  return (
    <Text style={{ ...textStyles.caption, fontWeight: 500, color: tokens.textSecondary, padding: inline ? 0 : '0 20px 16px' }}>
      <Anchor
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: tokens.textSecondary, textDecoration: 'underline' }}
      >
        {label}
      </Anchor>
      {license ? `, ${license}` : ''}
    </Text>
  );
}
