import { useState } from 'react';
import { Box, Button, Text, UnstyledButton } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import type { InterestId, InterestSource } from '../../types';
import { alpha, motion, radii, textStyles, tokens } from '../../theme';

const MIN_INTERESTS = 3;

interface InterestPickerProps {
  readonly interests: readonly InterestSource[];
  readonly selected: readonly InterestId[];
  readonly onSave: (ids: InterestId[]) => void;
  readonly saveLabel?: string;
}

export function InterestPicker({ interests, selected, onSave, saveLabel = 'Start learning' }: InterestPickerProps) {
  const [chosen, setChosen] = useState<string[]>([...selected]);
  const ready = chosen.length >= MIN_INTERESTS;
  const toggle = (id: string) =>
    setChosen((current) => (current.includes(id) ? current.filter((c) => c !== id) : [...current, id]));
  return (
    <Box style={{ maxWidth: 560, margin: '0 auto', padding: 'clamp(24px, 6vw, 56px) clamp(16px, 4vw, 24px)', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Text component="h1" style={{ ...textStyles.display, margin: 0, color: tokens.primary }}>
        What do you want to learn?
      </Text>
      <Text id="interest-hint" style={{ ...textStyles.body, color: tokens.textSecondary }}>
        Pick {MIN_INTERESTS} or more topics. You can change them later in Settings.
      </Text>
      <Box role="group" aria-describedby="interest-hint" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '8px 0' }}>
        {interests.map((interest) => (
          <InterestChip key={interest.id} title={interest.title} checked={chosen.includes(interest.id)} onToggle={() => toggle(interest.id)} />
        ))}
      </Box>
      <Button
        size="lg"
        fullWidth
        disabled={!ready}
        onClick={() => onSave(interests.map((i) => i.id).filter((id) => chosen.includes(id)))}
        style={
          ready
            ? { backgroundColor: tokens.primary, color: tokens.onPrimary }
            : { backgroundColor: tokens.surfaceContainerHigh, color: tokens.textSecondary, opacity: 1 }
        }
      >
        {ready ? saveLabel : `Pick ${MIN_INTERESTS - chosen.length} more`}
      </Button>
    </Box>
  );
}

// Material 3 filter chip: outlined when off, filled with a check when on.
function InterestChip({ title, checked, onToggle }: { readonly title: string; readonly checked: boolean; readonly onToggle: () => void }) {
  return (
    <UnstyledButton
      className="fd-pressable"
      aria-pressed={checked}
      onClick={onToggle}
      style={{
        ...textStyles.callout,
        fontWeight: 500,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 44,
        padding: checked ? '0 18px 0 14px' : '0 18px',
        borderRadius: radii.pill,
        border: `1px solid ${checked ? tokens.primary : alpha(tokens.outlineVariant, 80)}`,
        backgroundColor: checked ? tokens.primary : 'transparent',
        color: checked ? tokens.onPrimary : tokens.onSurface,
        transition: `background-color ${motion.fast} ${motion.ease}, color ${motion.fast} ${motion.ease}, border-color ${motion.fast} ${motion.ease}`,
      }}
    >
      {checked && <IconCheck size={16} stroke={2.5} aria-hidden />}
      {title}
    </UnstyledButton>
  );
}
