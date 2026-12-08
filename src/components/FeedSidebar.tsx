import { Box, Text, UnstyledButton, Collapse } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconChevronRight } from '@tabler/icons-react';
import type { FeedMenuItem, RssFeedModel } from '../types';
import { motion, radii, textStyles, tokens } from '../theme';
import { monogram } from './imageLabels';

interface FeedSidebarProps {
  readonly menuItems: readonly FeedMenuItem[];
  readonly selectedFeedId: number | null;
  readonly onSelectFeed: (feed: RssFeedModel) => void;
}

export function FeedSidebar({ menuItems, selectedFeedId, onSelectFeed }: FeedSidebarProps) {
  return (
    <Box component="nav" aria-label="Feeds" style={{ padding: '8px 0' }}>
      {/* FEEDS section label */}
      <Text
        style={{
          ...textStyles.caption,
          letterSpacing: '0.06em',
          color: tokens.outline,
          padding: '12px 24px 8px',
          textTransform: 'uppercase',
        }}
      >
        Feeds
      </Text>

      {menuItems.map((item) =>
        item.type === 'single' ? (
          <FeedRow
            key={item.feed.id}
            feed={item.feed}
            isSelected={selectedFeedId === item.feed.id}
            onSelect={onSelectFeed}
          />
        ) : (
          <FeedGroup
            key={item.id}
            id={item.id}
            title={item.title}
            feeds={item.feeds}
            selectedFeedId={selectedFeedId}
            onSelectFeed={onSelectFeed}
          />
        ),
      )}
    </Box>
  );
}

interface FeedRowProps {
  readonly feed: RssFeedModel;
  readonly isSelected: boolean;
  readonly onSelect: (feed: RssFeedModel) => void;
  readonly indented?: boolean;
}

function FeedRow({ feed, isSelected, onSelect, indented }: FeedRowProps) {
  return (
    <UnstyledButton
      className={isSelected ? undefined : 'fd-pressable'}
      onClick={() => onSelect(feed)}
      aria-current={isSelected ? 'true' : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: indented ? 'calc(100% - 36px)' : 'calc(100% - 24px)',
        minHeight: 40,
        margin: indented ? '1px 12px 1px 24px' : '1px 12px',
        padding: '6px 10px',
        borderRadius: radii.control,
        backgroundColor: isSelected ? tokens.surfaceContainerHigh : 'transparent',
        color: isSelected ? tokens.primary : tokens.onSurfaceVariant,
      }}
    >
      {/* Monogram avatar, like a source icon in a news app. */}
      <Box
        aria-hidden
        style={{
          width: 28,
          height: 28,
          flexShrink: 0,
          borderRadius: 8,
          display: 'grid',
          placeItems: 'center',
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          color: isSelected ? tokens.onPrimary : tokens.primary,
          backgroundColor: isSelected ? tokens.primary : tokens.surfaceContainerHigh,
        }}
      >
        {monogram(feed.title)}
      </Box>
      <Text lineClamp={1} style={{ ...textStyles.subhead, fontWeight: isSelected ? 600 : 500, color: 'inherit' }}>
        {feed.title}
      </Text>
    </UnstyledButton>
  );
}

interface FeedGroupProps {
  readonly id: string;
  readonly title: string;
  readonly feeds: readonly RssFeedModel[];
  readonly selectedFeedId: number | null;
  readonly onSelectFeed: (feed: RssFeedModel) => void;
}

function FeedGroup({ title, feeds, selectedFeedId, onSelectFeed }: FeedGroupProps) {
  const [opened, { toggle }] = useDisclosure(false);

  return (
    <Box>
      <UnstyledButton
        className="fd-pressable"
        onClick={toggle}
        aria-expanded={opened}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: 'calc(100% - 24px)',
          minHeight: 40,
          margin: '1px 12px',
          padding: '6px 10px',
          borderRadius: radii.control,
          color: tokens.onSurfaceVariant,
        }}
      >
        <Box style={{ width: 28, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <IconChevronRight
            size={14}
            stroke={2.25}
            style={{ transform: opened ? 'rotate(90deg)' : undefined, transition: `transform ${motion.base} ${motion.ease}` }}
          />
        </Box>
        <Text style={{ ...textStyles.subhead, color: 'inherit', flex: 1 }}>
          {title}
        </Text>
        <Text
          style={{
            ...textStyles.caption,
            minWidth: 24,
            padding: '2px 8px',
            borderRadius: radii.pill,
            textAlign: 'center',
            color: tokens.onSurfaceVariant,
            backgroundColor: tokens.surfaceContainerHigh,
          }}
        >
          {feeds.length}
        </Text>
      </UnstyledButton>
      <Collapse expanded={opened}>
        {feeds.map((feed) => (
          <FeedRow
            key={feed.id}
            feed={feed}
            isSelected={selectedFeedId === feed.id}
            onSelect={onSelectFeed}
            indented
          />
        ))}
      </Collapse>
    </Box>
  );
}
