// Telegram delivery, an optional channel next to Web Push. The client keeps a
// random token; the push worker maps it to a Telegram chat once the user taps
// Start in the bot chat that linkUrl opens. Works without installing the PWA.

import type { TelegramLinkStatus } from '../types';
import { fetchWithTimeout } from '../feed/proxy';
import { MAX_FEEDS, PUSH_WORKER_URL, REQUEST_TIMEOUT_MS } from './push';
import { getTopFeedUrls } from '../preferences';

const TOKEN_KEY = 'feeds-telegram-token';

export function isTelegramEnabled(): boolean {
  return localStorage.getItem(TOKEN_KEY) !== null;
}

// Creates the token on first use. Returns null when the worker is unreachable
// or Telegram is not configured on it.
export async function enableTelegram(feedUrls: readonly string[]): Promise<TelegramLinkStatus | null> {
  if (!isTelegramEnabled()) localStorage.setItem(TOKEN_KEY, createToken());
  return syncTelegram(feedUrls);
}

// Re-sends the feed list and reports whether the chat is linked yet. An empty
// list is sent too, so removing every feed stops the Telegram messages.
export async function syncTelegram(feedUrls: readonly string[]): Promise<TelegramLinkStatus | null> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token === null) return null;
  try {
    const feeds = feedUrls.slice(0, MAX_FEEDS);
    // Top news sources: the worker checks them every run and sends them first.
    const top = getTopFeedUrls().filter((url) => feeds.includes(url));
    const res = await postToWorker('/telegram/subscribe', { token, feeds, top });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return isLinkStatus(data) ? data : null;
  } catch {
    // Network failure: the caller shows Telegram as unavailable.
    return null;
  }
}

export async function disableTelegram(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  if (token === null) return;
  try {
    await postToWorker('/telegram/unsubscribe', { token });
  } catch {
    // Best effort: an unlinked record expires, and /stop in Telegram removes a linked one.
  }
}

function postToWorker(path: string, body: object): Promise<Response> {
  return fetchWithTimeout(`${PUSH_WORKER_URL}${path}`, REQUEST_TIMEOUT_MS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// 32 random bytes as base64url: 43 chars, valid as a Telegram /start parameter.
function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function isLinkStatus(value: unknown): value is TelegramLinkStatus {
  if (typeof value !== 'object' || value === null) return false;
  const { linked, linkUrl } = value as Record<string, unknown>;
  return typeof linked === 'boolean' && typeof linkUrl === 'string' && linkUrl.startsWith('https://t.me/');
}
