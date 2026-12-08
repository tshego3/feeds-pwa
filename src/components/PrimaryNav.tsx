import { Box, Text, UnstyledButton } from '@mantine/core';
import { IconSparkles, IconRss, IconCompass, IconBooks, IconSettings } from '@tabler/icons-react';
import type { AppScreen } from '../types';
import { radii, textStyles, tokens } from '../theme';

export interface NavTab {
  readonly id: AppScreen;
  readonly icon: typeof IconSparkles;
  readonly label: string;
}

// Single source of truth for the top-level destinations, shared by the
// desktop/tablet sidebar and the mobile bottom tab bar.
export const navTabs: readonly NavTab[] = [
  { id: 'for-you', icon: IconSparkles, label: 'For You' },
  { id: 'feeds', icon: IconRss, label: 'Feeds' },
  { id: 'explore', icon: IconCompass, label: 'Explore' },
  { id: 'library', icon: IconBooks, label: 'Library' },
  { id: 'settings', icon: IconSettings, label: 'Settings' },
];

interface PrimaryNavProps {
  readonly current: AppScreen;
  readonly onNavigate: (screen: AppScreen) => void;
}

export function PrimaryNav({ current, onNavigate }: PrimaryNavProps) {
  return (
    <Box component="nav" aria-label="Main" style={{ padding: '8px 0' }}>
      {navTabs.map((tab) => (
        <NavRow
          key={tab.id}
          tab={tab}
          isActive={current === tab.id}
          onSelect={() => onNavigate(tab.id)}
        />
      ))}
    </Box>
  );
}

interface NavRowProps {
  readonly tab: NavTab;
  readonly isActive: boolean;
  readonly onSelect: () => void;
}

function NavRow({ tab, isActive, onSelect }: NavRowProps) {
  return (
    <UnstyledButton
      className={isActive ? undefined : 'fd-pressable'}
      onClick={onSelect}
      aria-current={isActive ? 'page' : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: 'calc(100% - 24px)',
        minHeight: 44,
        margin: '2px 12px',
        padding: '10px 12px',
        borderRadius: radii.control,
        backgroundColor: isActive ? tokens.surfaceContainerHigh : 'transparent',
        color: isActive ? tokens.primary : tokens.onSurfaceVariant,
      }}
    >
      <tab.icon size={20} stroke={isActive ? 2 : 1.6} />
      <Text style={{ ...textStyles.callout, color: 'inherit', fontWeight: isActive ? 600 : 500 }}>
        {tab.label}
      </Text>
    </UnstyledButton>
  );
}
