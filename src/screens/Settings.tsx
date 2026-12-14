import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActionIcon, Box, Text, UnstyledButton, Switch, TextInput, Button, Loader, Modal, SegmentedControl, MultiSelect } from '@mantine/core';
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
  IconCheck,
  IconClock,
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
// While the chat is not linked yet, check every POLL_MS (only while the page
// is visible) for up to POLL_WINDOW_MS after the last open or check, so the
// card flips to Connected by itself. The link can take up to a minute to show,
// because Cloudflare KV reads are eventually consistent.
const POLL_MS = 5000;
const POLL_WINDOW_MS = 5 * 60 * 1000;

function TelegramSettings({ feeds }: { readonly feeds: readonly RssFeedModel[] | null }) {
  const [state, setState] = useState<TelegramState>(() => (isTelegramEnabled() ? 'loading' : 'off'));
  const [status, setStatus] = useState<TelegramLinkStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [pollUntil, setPollUntil] = useState(0);
  const [opened, setOpened] = useState(false);
  const urls = useMemo(() => (feeds ?? []).map((f) => f.url), [feeds]);

  const checkNow = useCallback(() => {
    if (!isTelegramEnabled()) return;
    setChecking(true);
    void syncTelegram(urls).then((result) => {
      setChecking(false);
      setLastCheckedAt(Date.now());
      // The user may have turned Telegram off while this request was in flight.
      if (!isTelegramEnabled()) return;
      // One failed check while waiting for the link (a blip during polling)
      // keeps the steps on screen; the next check tries again.
      setStatus((prev) => result ?? prev);
      setState((prev) => (result || prev === 'ready' ? 'ready' : 'unavailable'));
    });
  }, [urls]);

  // Check when the feed list loads and whenever the user comes back to the app.
  useEffect(() => {
    if (feeds === null) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkNow();
    };
    checkNow();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [feeds, checkNow]);

  const waiting = state === 'ready' && status !== null && !status.linked;
  const polling = waiting && Date.now() < pollUntil;
  useLinkPolling(polling, checkNow, () => setPollUntil(0), pollUntil);

  async function handleToggle(enabled: boolean) {
    if (!enabled) {
      setState('off');
      setStatus(null);
      setOpened(false);
      await disableTelegram();
      return;
    }
    setState('loading');
    setPollUntil(Date.now() + POLL_WINDOW_MS);
    const result = await enableTelegram(urls);
    if (!isTelegramEnabled()) return;
    setStatus(result);
    setLastCheckedAt(Date.now());
    setState(result ? 'ready' : 'unavailable');
  }

  const keepChecking = () => setPollUntil(Date.now() + POLL_WINDOW_MS);

  return (
    <SettingsSection title="Telegram">
      <GlassPanel>
        <Box style={{ padding: 20 }}>
          <TelegramHeader state={state} status={status} onToggle={handleToggle} />
          {state !== 'off' && <StatusPill state={state} linked={status?.linked ?? false} />}
          {waiting && status && (
            <TelegramLinkSteps
              linkUrl={status.linkUrl}
              opened={opened}
              checking={checking}
              lastCheckedAt={lastCheckedAt}
              polling={polling}
              onOpen={() => {
                setOpened(true);
                keepChecking();
              }}
              onCheckNow={() => {
                keepChecking();
                checkNow();
              }}
            />
          )}
          {state === 'ready' && status?.linked && <TelegramConnectedNote />}
        </Box>
      </GlassPanel>
    </SettingsSection>
  );
}

// Calls `check` every POLL_MS while `active` and the page is visible, and
// calls `onExpire` when the polling window (`until`) runs out.
function useLinkPolling(active: boolean, check: () => void, onExpire: () => void, until: number) {
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (Date.now() >= until) {
        onExpire();
        return;
      }
      if (document.visibilityState === 'visible') check();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [active, check, onExpire, until]);
}

// Re-renders every second while `active`, for "checked 4s ago".
function useSecondsTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

interface TelegramHeaderProps {
  readonly state: TelegramState;
  readonly status: TelegramLinkStatus | null;
  readonly onToggle: (enabled: boolean) => Promise<void>;
}

function TelegramHeader({ state, status, onToggle }: TelegramHeaderProps) {
  return (
    <Box style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <TelegramIconTile />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...rowTitleStyle, fontWeight: 600, color: tokens.primary }}>Telegram Notifications</Text>
        <Text style={{ ...rowSubtitleStyle, marginTop: 2 }}>{telegramSubtitle(state, status)}</Text>
      </Box>
      <Switch
        checked={state !== 'off'}
        onChange={(e) => void onToggle(e.currentTarget.checked)}
        color="dark"
        size="md"
        aria-label="Telegram notifications"
      />
    </Box>
  );
}

function TelegramConnectedNote() {
  return (
    <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, marginTop: 12 }}>
      You are all set. Messages arrive as your feeds publish new articles, checked every 15 minutes, so the first one
      can take a while. Send /stop to the bot to turn them off.
    </Text>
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

interface TelegramLinkStepsProps {
  readonly linkUrl: string;
  readonly opened: boolean;
  readonly checking: boolean;
  readonly lastCheckedAt: number | null;
  readonly polling: boolean;
  readonly onOpen: () => void;
  readonly onCheckNow: () => void;
}

function TelegramLinkSteps({ linkUrl, opened, checking, lastCheckedAt, polling, onOpen, onCheckNow }: TelegramLinkStepsProps) {
  const handle = botHandle(linkUrl);
  const steps = [
    { label: `Open ${handle} in Telegram`, done: opened },
    { label: 'Tap Start in the chat. The bot replies "Linked."', done: false },
    { label: 'Come back here. This card turns Connected by itself', done: false },
  ];
  return (
    <Box style={{ marginTop: 20 }}>
      <Box component="ol" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {steps.map((step, i) => (
          <LinkStep key={step.label} index={i} label={step.label} done={step.done} />
        ))}
      </Box>
      <Button
        component="a"
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onOpen}
        fullWidth
        size="md"
        mt="lg"
        leftSection={<IconBrandTelegram size={18} />}
        rightSection={<IconExternalLink size={16} />}
        style={{ backgroundColor: tokens.primary, color: tokens.onPrimary }}
      >
        {opened ? `Open ${handle} again` : `Open ${handle}`}
      </Button>
      {opened && (
        <LinkCheckStatus checking={checking} lastCheckedAt={lastCheckedAt} polling={polling} onCheckNow={onCheckNow} />
      )}
    </Box>
  );
}

function LinkStep({ index, label, done }: { readonly index: number; readonly label: string; readonly done: boolean }) {
  return (
    <Box component="li" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
          color: done ? tokens.onPrimary : tokens.primary,
          backgroundColor: done ? tokens.primary : 'transparent',
          border: `1px solid ${done ? tokens.primary : tokens.outlineVariant}`,
        }}
      >
        {done ? <IconCheck size={14} stroke={2.5} /> : index + 1}
      </Box>
      <Text style={{ ...textStyles.subhead, fontWeight: 400, color: tokens.onSurface }}>{label}</Text>
    </Box>
  );
}

interface LinkCheckStatusProps {
  readonly checking: boolean;
  readonly lastCheckedAt: number | null;
  readonly polling: boolean;
  readonly onCheckNow: () => void;
}

// What the app is doing while it waits for the link, so nobody has to guess
// whether to close the app or keep it open.
function LinkCheckStatus({ checking, lastCheckedAt, polling, onCheckNow }: LinkCheckStatusProps) {
  const now = useSecondsTick(polling);
  const ago = lastCheckedAt === null ? null : Math.max(0, Math.round((now - lastCheckedAt) / 1000));
  const lastCheck = checking ? ' Checking now…' : ago === null ? '' : ` Last checked ${ago}s ago.`;
  return (
    <Box
      role="status"
      aria-live="polite"
      style={{ marginTop: 16, padding: 14, borderRadius: radii.control, backgroundColor: tokens.surfaceContainerHigh }}
    >
      <Box style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {polling ? <Loader size={14} color={tokens.primary} /> : <IconClock size={16} color={tokens.onSurfaceVariant} />}
        <Text style={{ ...textStyles.subhead, color: tokens.primary }}>
          {polling ? 'Waiting for you to tap Start in Telegram' : 'Stopped checking automatically'}
        </Text>
      </Box>
      <Text style={{ ...textStyles.footnote, color: tokens.onSurfaceVariant, marginTop: 6 }}>
        {polling
          ? 'Keep this app open; there is no need to close it. After you tap Start, this updates by itself, usually within a minute.'
          : 'Tap the button below once you have tapped Start in Telegram.'}
        {lastCheck}
      </Text>
      <Button variant="subtle" size="sm" mt="xs" onClick={onCheckNow} loading={checking} style={{ color: tokens.primary, paddingInline: 0 }}>
        I tapped Start, check now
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
  return status?.linked ? 'Connected. New articles arrive in your Telegram chat' : 'Not linked yet: follow the 3 steps below';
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
              // Telegram sends top sources first, so tell the worker.
              // Skipped until the feed list has loaded: an empty list would
              // stop every Telegram message.
              if (isTelegramEnabled() && feeds.length > 0) void syncTelegram(feeds.map((f) => f.url));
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
