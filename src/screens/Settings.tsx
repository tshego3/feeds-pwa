import { useState, useEffect } from 'react';
import { ActionIcon, Box, Text, UnstyledButton, Switch, TextInput, Button, Modal, SegmentedControl, MultiSelect } from '@mantine/core';
import {
  IconTrash,
  IconPlus,
  IconPhoto,
  IconPhotoOff,
  IconAntenna,
  IconFileExport,
  IconBrandTelegram,
  IconExternalLink,
  IconArrowLeft,
  IconBell,
  IconChevronRight,
  IconEraser,
  IconRefresh,
  IconSparkles,
  IconStar,
  IconTarget,
  IconBooks,
  type Icon,
} from '@tabler/icons-react';
import type { RssFeedModel, TelegramLinkStatus } from '../types';
import { getAllSubscriptions, addSubscription, removeSubscription, updateSuppressHeroImage, clearArticles, clearLessons, clearIdeas } from '../db';
// Not the '../learning' barrel: Settings is in the main bundle, and the barrel
// would pull the whole learning layer in with it.
import { INTEREST_SOURCES } from '../learning/sources';
import { DAILY_GOALS, getDailyGoal, getInterests, getTopFeedUrls, setDailyGoal, setInterests, setTopFeedUrls } from '../preferences';
import { InterestPicker } from '../components/feed/InterestPicker';
import { alpha, radii, textStyles, tokens } from '../theme';
import { ScreenHeader } from '../components/ScreenHeader';
import { monogram } from '../components/imageLabels';
import {
  isNotificationSupported,
  getNotificationPreference,
  setNotificationPreference,
  requestNotificationPermission,
} from '../notifications';
import { subscribeToPush, unsubscribeFromPush } from '../notifications/push';
import { disableTelegram, enableTelegram, isTelegramEnabled, syncTelegram } from '../notifications/telegram';

type SettingsView = 'main' | 'manage-feeds' | 'add-feed';

interface SettingsScreenProps {
  readonly autoRefreshEnabled: boolean;
  readonly onToggleAutoRefresh: (enabled: boolean) => void;
  readonly showImages: boolean;
  readonly onToggleShowImages: (enabled: boolean) => void;
}

export function SettingsScreen({
  autoRefreshEnabled,
  onToggleAutoRefresh,
  showImages,
  onToggleShowImages,
}: SettingsScreenProps) {
  const [view, setView] = useState<SettingsView>('main');
  // Each sub-view starts at the top, like a pushed screen on iOS.
  function openView(next: SettingsView) {
    setView(next);
    window.scrollTo(0, 0);
  }
  const [feeds, setFeeds] = useState<RssFeedModel[]>([]);
  const [feedsLoaded, setFeedsLoaded] = useState(false);
  // The toggle reflects the effective state: preference AND granted browser
  // permission. With the preference defaulting to on, showing it enabled
  // before permission is granted would be misleading.
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    () =>
      isNotificationSupported() &&
      getNotificationPreference() &&
      Notification.permission === 'granted',
  );
  const notificationsSupported = isNotificationSupported();

  useEffect(() => {
    getAllSubscriptions().then((loaded) => {
      setFeeds(loaded);
      setFeedsLoaded(true);
    });
  }, []);

  if (view === 'manage-feeds') {
    return (
      <ManageFeedsView
        feeds={feeds}
        setFeeds={setFeeds}
        onBack={() => openView('main')}
        onAdd={() => openView('add-feed')}
      />
    );
  }

  if (view === 'add-feed') {
    return (
      <AddFeedView
        feedCount={feeds.length}
        onAdded={(feed) => {
          setFeeds((prev) => [...prev, feed]);
          openView('manage-feeds');
        }}
        onCancel={() => openView('manage-feeds')}
      />
    );
  }

  return (
    <Box style={{ maxWidth: 720, margin: '0 auto', paddingBottom: 96 }}>
      <ScreenHeader title="Settings" />

      <SettingsSection title="Preferences">
        <GlassPanel>
          <ToggleRow
            icon={IconRefresh}
            title="Auto-Refresh Feeds"
            subtitle="Refresh every 15 minutes"
            value={autoRefreshEnabled}
            onChange={onToggleAutoRefresh}
          />
          <Divider />
          <ToggleRow
            icon={IconPhoto}
            title="Show Preview Images"
            subtitle="Display article thumbnails"
            value={showImages}
            onChange={onToggleShowImages}
          />
          {notificationsSupported && (
            <>
              <Divider />
              <ToggleRow
                icon={IconBell}
                title="New Article Notifications"
                subtitle={Notification.permission === 'denied' ? 'Blocked by browser' : 'Notify when new articles arrive'}
                value={notificationsEnabled}
                onChange={async (enabled) => {
                  if (enabled) {
                    const granted = await requestNotificationPermission();
                    setNotificationsEnabled(granted);
                    setNotificationPreference(granted);
                    if (granted) {
                      // Push subscription lets notifications fire while the
                      // app is closed or the device is locked
                      await subscribeToPush(feeds.map((f) => f.url));
                    }
                  } else {
                    setNotificationsEnabled(false);
                    setNotificationPreference(false);
                    await unsubscribeFromPush();
                  }
                }}
              />
            </>
          )}
        </GlassPanel>
      </SettingsSection>

      <TelegramSettings feeds={feedsLoaded ? feeds : null} />

      <LearningSettings feeds={feeds} />

      <SettingsSection title="Feed Management">
        <GlassPanel>
          <SettingsRow
            icon={IconAntenna}
            title="Manage Feeds"
            subtitle={`${feeds.length} subscription${feeds.length !== 1 ? 's' : ''}`}
            onPress={() => openView('manage-feeds')}
            trailing={<IconChevronRight size={18} color={tokens.outline} />}
          />
        </GlassPanel>
      </SettingsSection>

      <SettingsSection title="Data">
        <GlassPanel>
          <SettingsRow
            icon={IconFileExport}
            title="Export Subscriptions"
            subtitle="Download your feed list as JSON"
            onPress={() => exportSubscriptions(feeds)}
            trailing={<IconChevronRight size={18} color={tokens.outline} />}
          />
          <Divider />
          <SettingsRow
            icon={IconEraser}
            title="Clear Article Cache"
            subtitle="Remove all cached articles (subscriptions preserved)"
            destructive
            onPress={async () => {
              await clearArticles();
            }}
          />
          <Divider />
          <SettingsRow
            icon={IconBooks}
            title="Clear Lessons"
            subtitle="Remove saved lessons (streak preserved)"
            destructive
            onPress={async () => {
              await clearLessons();
            }}
          />
        </GlassPanel>
      </SettingsSection>

      {/* Footer */}
      <Text style={{ ...textStyles.caption, fontWeight: 500, textAlign: 'center', color: tokens.outline, padding: '8px 24px 0' }}>
        feeds v0.1.0
      </Text>
    </Box>
  );
}

// --- Manage Feeds View ---

interface ManageFeedsViewProps {
  readonly feeds: RssFeedModel[];
  readonly setFeeds: React.Dispatch<React.SetStateAction<RssFeedModel[]>>;
  readonly onBack: () => void;
  readonly onAdd: () => void;
}

function ManageFeedsView({ feeds, setFeeds, onBack, onAdd }: ManageFeedsViewProps) {
  async function handleRemove(id: number) {
    await removeSubscription(id);
    setFeeds((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleToggleHero(id: number, value: boolean) {
    await updateSuppressHeroImage(id, value);
    setFeeds((prev) => prev.map((f) => (f.id === id ? { ...f, suppressHeroImage: value } : f)));
  }

  // Group feeds
  const grouped = new Map<string, RssFeedModel[]>();
  const general: RssFeedModel[] = [];
  for (const feed of feeds) {
    if (feed.groupTitle) {
      const existing = grouped.get(feed.groupTitle) ?? [];
      existing.push(feed);
      grouped.set(feed.groupTitle, existing);
    } else {
      general.push(feed);
    }
  }

  return (
    <Box style={{ maxWidth: 720, margin: '0 auto', paddingBottom: 96 }}>
      <BackButton label="Settings" onClick={onBack} />
      <ScreenHeader
        title="Manage Feeds"
        subtitle={`${feeds.length} subscription${feeds.length !== 1 ? 's' : ''}`}
        actions={
          <Button
            size="md"
            onClick={onAdd}
            leftSection={<IconPlus size={18} />}
            style={{ backgroundColor: tokens.primary, color: tokens.onPrimary }}
          >
            Add Feed
          </Button>
        }
      />

      {/* General feeds */}
      {general.length > 0 && (
        <FeedGroupSection title="General" feeds={general} onRemove={handleRemove} onToggleHero={handleToggleHero} />
      )}

      {/* Grouped feeds */}
      {[...grouped.entries()].map(([groupTitle, groupFeeds]) => (
        <FeedGroupSection
          key={groupTitle}
          title={groupTitle}
          feeds={groupFeeds}
          onRemove={handleRemove}
          onToggleHero={handleToggleHero}
        />
      ))}
    </Box>
  );
}

interface FeedGroupSectionProps {
  readonly title: string;
  readonly feeds: RssFeedModel[];
  readonly onRemove: (id: number) => void;
  readonly onToggleHero: (id: number, value: boolean) => void;
}

function FeedGroupSection({ title, feeds, onRemove, onToggleHero }: FeedGroupSectionProps) {
  return (
    <SettingsSection title={title}>
      <GlassPanel>
        {feeds.map((feed, i) => (
          <Box key={feed.id}>
            {i > 0 && <Divider />}
            <Box style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 64, padding: '10px 8px 10px 16px' }}>
              <Box
                aria-hidden
                style={{
                  ...iconTileStyle,
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: tokens.primary,
                }}
              >
                {monogram(feed.title)}
              </Box>
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text lineClamp={1} style={{ ...rowTitleStyle, color: tokens.primary }}>
                  {feed.title}
                </Text>
                <Text lineClamp={1} style={{ ...rowSubtitleStyle, marginTop: 2 }}>
                  {feed.url}
                </Text>
              </Box>
              <ActionIcon
                variant="subtle"
                size={44}
                aria-label={feed.suppressHeroImage ? `Show images for ${feed.title}` : `Hide images for ${feed.title}`}
                onClick={() => onToggleHero(feed.id, !feed.suppressHeroImage)}
                style={{ color: feed.suppressHeroImage ? tokens.primary : tokens.onSurfaceVariant }}
              >
                {feed.suppressHeroImage ? <IconPhotoOff size={20} stroke={1.75} /> : <IconPhoto size={20} stroke={1.75} />}
              </ActionIcon>
              <ActionIcon
                variant="subtle"
                size={44}
                aria-label={`Remove ${feed.title}`}
                onClick={() => onRemove(feed.id)}
                style={{ color: tokens.error }}
              >
                <IconTrash size={18} stroke={1.75} />
              </ActionIcon>
            </Box>
          </Box>
        ))}
      </GlassPanel>
    </SettingsSection>
  );
}

// --- Add Feed View ---

interface AddFeedViewProps {
  readonly feedCount: number;
  readonly onAdded: (feed: RssFeedModel) => void;
  readonly onCancel: () => void;
}

function AddFeedView({ feedCount, onAdded, onCancel }: AddFeedViewProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [group, setGroup] = useState('');
  const [suppressHero, setSuppressHero] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function validateUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }

  async function handleSubmit() {
    if (!title.trim() || !url.trim()) return;
    if (!validateUrl(url.trim())) {
      setError('Please enter a valid URL starting with https:// or http://');
      return;
    }
    setError(null);
    const id = await addSubscription({
      title: title.trim(),
      url: url.trim(),
      sortOrder: feedCount,
      suppressHeroImage: suppressHero,
      groupId: group.trim() || undefined,
      groupTitle: group.trim() || undefined,
    });
    onAdded({
      id,
      title: title.trim(),
      url: url.trim(),
      sortOrder: feedCount,
      suppressHeroImage: suppressHero,
      groupId: group.trim() || undefined,
      groupTitle: group.trim() || undefined,
    });
  }

  const canSubmit = title.trim().length > 0 && url.trim().length > 0;

  const inputStyles = {
    label: { ...textStyles.caption, letterSpacing: '0.06em', textTransform: 'uppercase' as const, color: tokens.onSurfaceVariant, marginBottom: 8 },
    input: { backgroundColor: tokens.surfaceContainerLow, borderColor: tokens.outlineVariant, color: tokens.primary, minHeight: 48, fontSize: 16 },
    error: { ...textStyles.footnote, color: tokens.error, marginTop: 8 },
  };

  return (
    <Box style={{ maxWidth: 720, margin: '0 auto', paddingBottom: 96 }}>
      {/* Navigation bar: Cancel / title / Add */}
      <Box style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 'clamp(12px, 3vw, 24px) clamp(12px, 3vw, 20px)' }}>
        <Button variant="subtle" size="md" onClick={onCancel} style={{ color: tokens.onSurfaceVariant }}>
          Cancel
        </Button>
        <Text component="h1" style={{ ...textStyles.headline, flex: 1, textAlign: 'center', margin: 0, color: tokens.primary }}>
          Add Feed
        </Text>
        <Button
          size="md"
          onClick={handleSubmit}
          disabled={!canSubmit}
          style={
            canSubmit
              ? { backgroundColor: tokens.primary, color: tokens.onPrimary }
              : { backgroundColor: tokens.surfaceContainerHigh, color: tokens.outline }
          }
        >
          Add
        </Button>
      </Box>

      <Box style={{ padding: '12px clamp(16px, 3vw, 24px)', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <TextInput
          label="Feed Name"
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          placeholder="My Feed"
          styles={inputStyles}
        />

        <TextInput
          label="Feed URL"
          value={url}
          onChange={(e) => { setUrl(e.currentTarget.value); setError(null); }}
          placeholder="https://example.com/feed.xml"
          inputMode="url"
          error={error}
          styles={{ ...inputStyles, input: { ...inputStyles.input, borderColor: error ? tokens.error : tokens.outlineVariant } }}
        />

        <TextInput
          label="Group (Optional)"
          value={group}
          onChange={(e) => setGroup(e.currentTarget.value)}
          placeholder="News, Tech, Sports..."
          styles={inputStyles}
        />

        <GlassPanel>
          <ToggleRow
            icon={IconPhotoOff}
            title="Suppress Hero Image"
            subtitle="Hide article preview images"
            value={suppressHero}
            onChange={setSuppressHero}
          />
        </GlassPanel>
      </Box>
    </Box>
  );
}

// --- Telegram notifications ---

type TelegramState = 'off' | 'loading' | 'ready' | 'unavailable';

// feeds is null until the subscription list has loaded, so an empty list
// always means the user has no feeds.
function TelegramSettings({ feeds }: { readonly feeds: readonly RssFeedModel[] | null }) {
  const [state, setState] = useState<TelegramState>(() => (isTelegramEnabled() ? 'loading' : 'off'));
  const [status, setStatus] = useState<TelegramLinkStatus | null>(null);

  async function applySync(sync: Promise<TelegramLinkStatus | null>) {
    const result = await sync;
    // The user may have turned Telegram off while this request was in flight.
    if (!isTelegramEnabled()) return;
    setStatus(result);
    setState(result ? 'ready' : 'unavailable');
  }

  // Re-check the link when the feed list loads or changes, and when the user
  // comes back to the app, so the row shows "Linked" after they tap Start in
  // Telegram.
  useEffect(() => {
    if (feeds === null) return;
    const urls = feeds.map((f) => f.url);
    const check = () => {
      if (isTelegramEnabled()) void applySync(syncTelegram(urls));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    check();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [feeds]);

  async function handleToggle(enabled: boolean) {
    if (!enabled) {
      setState('off');
      setStatus(null);
      await disableTelegram();
      return;
    }
    setState('loading');
    await applySync(enableTelegram((feeds ?? []).map((f) => f.url)));
  }

  const pendingLink = state === 'ready' && status && !status.linked ? status.linkUrl : null;
  return (
    <SettingsSection title="Telegram">
      <GlassPanel>
        <Box style={{ padding: 20 }}>
          <Box style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <TelegramIconTile />
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...rowTitleStyle, fontWeight: 600, color: tokens.primary }}>
                Telegram Notifications
              </Text>
              <Text style={{ ...rowSubtitleStyle, marginTop: 2 }}>
                {telegramSubtitle(state, status)}
              </Text>
            </Box>
            <Switch
              checked={state !== 'off'}
              onChange={(e) => void handleToggle(e.currentTarget.checked)}
              color="dark"
              size="md"
              aria-label="Telegram notifications"
            />
          </Box>
          {state !== 'off' && <StatusPill state={state} linked={status?.linked ?? false} />}
          {pendingLink && <TelegramLinkSteps linkUrl={pendingLink} />}
        </Box>
      </GlassPanel>
    </SettingsSection>
  );
}

function TelegramIconTile() {
  return (
    <Box
      aria-hidden
      style={{
        width: 44,
        height: 44,
        flexShrink: 0,
        borderRadius: radii.control,
        display: 'grid',
        placeItems: 'center',
        backgroundColor: tokens.surfaceContainerHigh,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
      }}
    >
      <IconBrandTelegram size={22} stroke={1.75} color={tokens.primary} />
    </Box>
  );
}

const PILL_LABELS: Readonly<Record<Exclude<TelegramState, 'off'>, string>> = {
  loading: 'Checking',
  unavailable: 'Unavailable',
  ready: 'Waiting for Start',
};

function StatusPill({ state, linked }: { readonly state: Exclude<TelegramState, 'off'>; readonly linked: boolean }) {
  const active = state === 'ready' && linked;
  return (
    <Box
      role="status"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        marginTop: 16,
        padding: '6px 12px',
        borderRadius: radii.pill,
        backgroundColor: active ? tokens.primary : tokens.surfaceContainerHigh,
        color: active ? tokens.onPrimary : tokens.onSurfaceVariant,
        ...textStyles.caption,
      }}
    >
      <Box
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          backgroundColor: 'currentColor',
          opacity: state === 'ready' ? 1 : 0.5,
        }}
      />
      {active ? 'Connected' : PILL_LABELS[state]}
    </Box>
  );
}

const LINK_STEPS: readonly string[] = ['Open the bot in Telegram', 'Tap Start', 'Come back here'];

function TelegramLinkSteps({ linkUrl }: { readonly linkUrl: string }) {
  return (
    <Box style={{ marginTop: 20 }}>
      <Box component="ol" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {LINK_STEPS.map((step, i) => (
          <Box component="li" key={step} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Box
              aria-hidden
              style={{
                width: 24,
                height: 24,
                flexShrink: 0,
                borderRadius: radii.pill,
                display: 'grid',
                placeItems: 'center',
                ...textStyles.caption,
                color: tokens.primary,
                border: `1px solid ${tokens.outlineVariant}`,
              }}
            >
              {i + 1}
            </Box>
            <Text style={{ ...textStyles.subhead, fontWeight: 400, color: tokens.onSurface }}>{step}</Text>
          </Box>
        ))}
      </Box>
      <Button
        component="a"
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        fullWidth
        size="md"
        mt="lg"
        leftSection={<IconBrandTelegram size={18} />}
        rightSection={<IconExternalLink size={16} />}
        style={{ backgroundColor: tokens.primary, color: tokens.onPrimary }}
      >
        Open {botHandle(linkUrl)}
      </Button>
    </Box>
  );
}

// "https://t.me/feeds_eoifilms_bot?start=..." -> "@feeds_eoifilms_bot"
function botHandle(linkUrl: string): string {
  try {
    return `@${new URL(linkUrl).pathname.slice(1)}`;
  } catch {
    // The worker validated the URL; this only guards a malformed reply.
    return 'Telegram';
  }
}

function telegramSubtitle(state: TelegramState, status: TelegramLinkStatus | null): string {
  if (state === 'off') return 'Get each new article as a message, no app install needed';
  if (state === 'loading') return 'Checking your Telegram link';
  if (state === 'unavailable') return 'Telegram is unavailable right now. Try again later';
  return status?.linked
    ? 'New articles arrive in your Telegram chat'
    : 'Finish linking in Telegram to start getting articles';
}

// --- Shared components ---

// iOS grouped-list metrics: 16px row title, 13px subtitle, 36px icon tile.
const rowTitleStyle = { fontSize: 16, fontWeight: 500, lineHeight: 1.35, letterSpacing: '-0.005em' } as const;
const rowSubtitleStyle = { ...textStyles.footnote, color: tokens.onSurfaceVariant } as const;
const ICON_TILE = 36;
const iconTileStyle = {
  width: ICON_TILE,
  height: ICON_TILE,
  flexShrink: 0,
  borderRadius: 10,
  display: 'grid',
  placeItems: 'center',
  backgroundColor: tokens.surfaceContainerHigh,
} as const;

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box component="section" style={{ padding: '0 clamp(16px, 3vw, 24px) 28px' }}>
      <Text
        component="h2"
        style={{
          ...textStyles.caption,
          letterSpacing: '0.06em',
          color: tokens.outline,
          textTransform: 'uppercase',
          margin: '0 0 8px',
          paddingLeft: 16,
        }}
      >
        {title}
      </Text>
      {children}
    </Box>
  );
}

function GlassPanel({ children }: { children: React.ReactNode }) {
  return (
    <Box
      style={{
        backgroundColor: tokens.surfaceContainerLow,
        borderRadius: radii.card,
        border: `1px solid ${alpha(tokens.outlineVariant, 60)}`,
        overflow: 'hidden',
      }}
    >
      {children}
    </Box>
  );
}

function IconTile({ icon: TileIcon, destructive = false }: { readonly icon: Icon; readonly destructive?: boolean }) {
  return (
    <Box aria-hidden style={iconTileStyle}>
      <TileIcon size={19} stroke={1.75} color={destructive ? tokens.error : tokens.primary} />
    </Box>
  );
}

interface SettingsRowProps {
  readonly icon: Icon;
  readonly title: string;
  readonly subtitle?: string;
  readonly trailing?: React.ReactNode;
  readonly onPress?: () => void | Promise<void>;
  readonly destructive?: boolean;
}

// One grouped-list row: icon tile, title and subtitle, optional trailing
// control. With onPress the whole row is a button, except for destructive
// rows: those keep an explicit "Clear" button so a stray tap on the row
// (e.g. while scrolling) cannot wipe data.
function SettingsRow({ icon, title, subtitle, trailing, onPress, destructive = false }: SettingsRowProps) {
  const destructiveAction = destructive && onPress && (
    <Button variant="subtle" size="sm" onClick={() => void onPress()} style={{ color: tokens.error, flexShrink: 0 }}>
      Clear
    </Button>
  );
  const content = (
    <>
      <IconTile icon={icon} destructive={destructive} />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...rowTitleStyle, color: destructive ? tokens.error : tokens.primary }}>{title}</Text>
        {subtitle && <Text style={{ ...rowSubtitleStyle, marginTop: 2 }}>{subtitle}</Text>}
      </Box>
      {destructiveAction || trailing}
    </>
  );
  const rowStyle = { display: 'flex', alignItems: 'center', gap: 14, width: '100%', minHeight: 60, padding: '10px 16px' } as const;
  if (!onPress || destructive) return <Box style={rowStyle}>{content}</Box>;
  return (
    <UnstyledButton className="fd-pressable" onClick={() => void onPress()} style={rowStyle}>
      {content}
    </UnstyledButton>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
}: {
  icon: Icon;
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (v: boolean) => void | Promise<void>;
}) {
  return (
    <SettingsRow
      icon={icon}
      title={title}
      subtitle={subtitle}
      trailing={
        <Switch
          checked={value}
          onChange={(e) => onChange(e.currentTarget.checked)}
          color="dark"
          size="md"
          aria-label={title}
        />
      }
    />
  );
}

// Inset to line up with the row text, past the icon tile.
function Divider() {
  return <Box style={{ height: 1, backgroundColor: alpha(tokens.outlineVariant, 60), marginLeft: 16 + ICON_TILE + 14 }} />;
}

function BackButton({ label, onClick }: { readonly label: string; readonly onClick: () => void }) {
  return (
    <Box style={{ padding: 'clamp(12px, 3vw, 20px) clamp(8px, 2vw, 16px) 0' }}>
      <Button
        variant="subtle"
        size="md"
        onClick={onClick}
        leftSection={<IconArrowLeft size={18} />}
        style={{ color: tokens.primary, paddingLeft: 10 }}
      >
        {label}
      </Button>
    </Box>
  );
}

function exportSubscriptions(feeds: RssFeedModel[]) {
  const json = JSON.stringify(feeds, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'feeds-subscriptions.json';
  a.click();
  URL.revokeObjectURL(url);
}

// --- Learning ---

function LearningSettings({ feeds }: { readonly feeds: readonly RssFeedModel[] }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [topFeeds, setTopFeeds] = useState(getTopFeedUrls);
  const [interests, setInterestState] = useState(getInterests);
  const [goal, setGoal] = useState(getDailyGoal);
  const names = INTEREST_SOURCES.filter((s) => interests.includes(s.id)).map((s) => s.title);
  return (
    <SettingsSection title="Learning">
      <GlassPanel>
        <SettingsRow
          icon={IconSparkles}
          title="Interests"
          subtitle={names.length > 0 ? names.join(', ') : 'Not chosen yet'}
          onPress={() => setPickerOpen(true)}
          trailing={<IconChevronRight size={18} color={tokens.outline} />}
        />
        <Divider />
        <SettingsRow icon={IconStar} title="Top news sources" subtitle="These feeds come first in For You and get twice the slots. All other feeds still rotate in." />
        <Box style={{ padding: '0 16px 16px', paddingLeft: 16 + ICON_TILE + 14 }}>
          <MultiSelect
            aria-label="Top news sources"
            placeholder={topFeeds.length === 0 ? 'Choose feeds' : undefined}
            data={[...new Map(feeds.map((f) => [f.url, { value: f.url, label: f.title }])).values()]}
            value={topFeeds}
            onChange={(urls) => {
              setTopFeedUrls(urls);
              setTopFeeds(urls);
            }}
            searchable
            clearable
            styles={{ input: { backgroundColor: tokens.surfaceContainerHigh, borderColor: 'transparent' } }}
          />
        </Box>
        <Divider />
        <SettingsRow icon={IconTarget} title="Daily goal" subtitle="Ideas to read each day" />
        <Box style={{ padding: '0 16px 16px', paddingLeft: 16 + ICON_TILE + 14 }}>
          <SegmentedControl
            aria-label="Daily goal (ideas)"
            fullWidth
            value={String(goal)}
            onChange={(value) => {
              const next = Number(value);
              setDailyGoal(next);
              setGoal(next);
            }}
            data={DAILY_GOALS.map((g) => ({ value: String(g), label: String(g) }))}
          />
        </Box>
        <Divider />
        <SettingsRow
          icon={IconTrash}
          title="Clear Saved Ideas"
          subtitle="Remove ideas saved from For You (streak preserved)"
          destructive
          onPress={async () => {
            await clearIdeas();
          }}
        />
      </GlassPanel>
      <Modal
        opened={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Interests"
        centered
        styles={{ title: { ...textStyles.title, fontSize: 20 }, content: { backgroundColor: tokens.surfaceContainerLow } , header: { backgroundColor: tokens.surfaceContainerLow } }}
      >
        <InterestPicker
          interests={INTEREST_SOURCES}
          selected={interests}
          saveLabel="Save interests"
          onSave={(ids) => {
            setInterests(ids);
            setInterestState(ids);
            setPickerOpen(false);
          }}
        />
      </Modal>
    </SettingsSection>
  );
}
