/**
 * Web Push notification worker for feeds-pwa, deployed as a Cloudflare Worker.
 *
 * Why: browser notifications from the PWA itself only fire while the app is
 * open. Real notifications on a locked device require Web Push: the browser's
 * push service wakes the service worker even when the app is closed. That
 * needs a server to (a) hold push subscriptions and (b) send VAPID-signed
 * pushes — this worker is that server, on the free Workers tier.
 *
 * Design: pushes carry no payload (avoids RFC 8291 payload encryption).
 * On a cron tick the worker checks each subscriber's feeds; when a feed has a
 * new latest item it sends an empty push. The PWA's service worker wakes,
 * fetches the feeds itself, and shows the notification with real counts.
 *
 * Telegram is a second, optional channel. The PWA registers a random token
 * with its feed list (/telegram/subscribe) and opens t.me/<bot>?start=<token>.
 * Telegram then calls /telegram/webhook with "/start <token>", which links
 * the chat. Each new article is sent as its own message, laid out like the
 * app article page (feed and date, headline, image, summary, link button).
 *
 * Deploy (from push-worker/):
 *   1. npx wrangler kv namespace create SUBS   → paste the id into wrangler.toml
 *   2. npx wrangler deploy
 *   3. echo '<private JWK json>' | npx wrangler secret put VAPID_PRIVATE_JWK
 *   4. (Telegram) see "Telegram Notifications Setup" in the README
 */

const ALLOWED_ORIGINS = ['https://tshego3.github.io', 'https://feeds.eoifilms.co.za'];
// Must stay >= MAX_FEEDS in src/notifications/push.ts (the default seed list
// alone is 45 feeds).
const MAX_FEEDS_PER_SUB = 200;
// tg:<hash> holds the feed list; the client writes it.
// tglink:<hash> holds the chat ID; only the webhook writes it. Keeping them
// apart means a client re-sync that reads a stale record (KV reads can lag by
// about 60s) can never undo a link.
const TELEGRAM_PREFIX = 'tg:';
const LINK_PREFIX = 'tglink:';
// The cron deletes an unlinked record this long after its last sync.
const PENDING_LINK_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Telegram /start parameters allow 1-64 chars of [A-Za-z0-9_-].
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
// Items read from each feed per run; new articles are those above the last-seen one.
const MAX_ITEMS_PARSED = 10;
const MAX_ARTICLES_PER_FEED = 5;
const MAX_MESSAGES_PER_CHAT = 10;
// Outbound fetch() calls allowed per cron run: 50 on the free plan. Set the
// SUBREQUEST_LIMIT var to raise it on a paid plan. KV calls are not counted.
const DEFAULT_SUBREQUEST_LIMIT = 50;
// Feeds fetched per cron run, rotating through the full list, so a run never
// spends its whole budget on fetches and always has room to send. Set the
// FEEDS_PER_RUN var to change it (a paid plan can fetch every feed each run).
const DEFAULT_FEEDS_PER_RUN = 20;
// Cloudflare allows 32 Worker invocations per request, this run included, and
// each feed fetched through the PROXY service binding is one. Feeds past that
// would throw, so a run with the binding fetches at most this many.
const MAX_PROXIED_FEEDS_PER_RUN = 31;
const CRON_INTERVAL_MS = 15 * 60 * 1000;
// Newest item key per feed, shared by every subscriber. One KV write per run
// at most, instead of one per subscriber with news: the free plan allows
// 1,000 KV writes a day, which per-subscriber state used up.
const FEED_STATE_KEY = 'state:feeds';
const MAX_SUMMARY_CHARS = 600;

// The production origin plus local dev servers (vite on any port).
function isAllowedOrigin(origin) {
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    return protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

// Echo the (validated) requesting origin so localhost dev works too; Vary
// keeps caches from serving one origin's ACAO to another.
function corsHeadersFor(origin) {
  return {
    'Access-Control-Allow-Origin': origin && isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const cors = corsHeadersFor(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (origin && !isAllowedOrigin(origin)) {
      return new Response('Forbidden', { status: 403 });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: cors });
    }

    const path = new URL(request.url).pathname;
    // Telegram calls carry no Origin header; the secret token header guards them.
    if (path === '/telegram/webhook') return handleTelegramWebhook(request, env);

    let body;
    try {
      body = await request.json();
    } catch {
      return new Response('Invalid JSON', { status: 400, headers: cors });
    }

    if (path === '/subscribe') return handleSubscribe(body, env, cors);
    if (path === '/unsubscribe') return handleUnsubscribe(body, env, cors);
    if (path === '/telegram/subscribe') return handleTelegramSubscribe(body, env, cors);
    if (path === '/telegram/unsubscribe') return handleTelegramUnsubscribe(body, env, cors);
    return new Response('Not found', { status: 404, headers: cors });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(checkFeedsAndPush(env, event.scheduledTime));
  },
};

async function handleSubscribe(body, env, cors) {
  const sub = body?.subscription;
  const feeds = body?.feeds;
  if (typeof sub?.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !isValidFeedList(feeds)) {
    return new Response('Invalid subscription payload', { status: 400, headers: cors });
  }

  // Dedup state is per feed (FEED_STATE_KEY), so a re-sync only replaces the
  // subscription and feed list.
  await env.SUBS.put(await endpointKey(sub.endpoint), JSON.stringify({ subscription: sub, feeds }));
  return jsonResponse({ ok: true }, cors);
}

async function handleUnsubscribe(body, env, cors) {
  if (typeof body?.endpoint !== 'string') {
    return new Response('Invalid payload', { status: 400, headers: cors });
  }
  await env.SUBS.delete(await endpointKey(body.endpoint));
  return jsonResponse({ ok: true }, cors);
}

function isValidFeedList(feeds) {
  return (
    Array.isArray(feeds) &&
    feeds.length > 0 &&
    feeds.length <= MAX_FEEDS_PER_SUB &&
    feeds.every((f) => typeof f === 'string' && f.startsWith('http'))
  );
}

function jsonResponse(data, cors) {
  return new Response(JSON.stringify(data), {
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// --- Telegram: link a chat to a client token ---

async function handleTelegramSubscribe(body, env, cors) {
  if (!env.TELEGRAM_BOT_USERNAME || !env.TELEGRAM_BOT_TOKEN) {
    return new Response('Telegram is not configured', { status: 503, headers: cors });
  }
  const token = body?.token;
  // An empty list is allowed: it is how removing every feed stops the messages.
  const feeds = body?.feeds;
  const feedsOk = Array.isArray(feeds) && (feeds.length === 0 || isValidFeedList(feeds));
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token) || !feedsOk) {
    return new Response('Invalid payload', { status: 400, headers: cors });
  }
  const hash = await endpointKey(token);
  // syncedAt lets the cron expire records that were never linked.
  const record = { feeds, syncedAt: Date.now() };
  await env.SUBS.put(`${TELEGRAM_PREFIX}${hash}`, JSON.stringify(record));
  const linked = (await env.SUBS.get(`${LINK_PREFIX}${hash}`)) !== null;
  return jsonResponse({ linked, linkUrl: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${token}` }, cors);
}

async function handleTelegramUnsubscribe(body, env, cors) {
  if (typeof body?.token !== 'string' || !TOKEN_PATTERN.test(body.token)) {
    return new Response('Invalid payload', { status: 400, headers: cors });
  }
  const hash = await endpointKey(body.token);
  await Promise.all([env.SUBS.delete(`${TELEGRAM_PREFIX}${hash}`), env.SUBS.delete(`${LINK_PREFIX}${hash}`)]);
  return jsonResponse({ ok: true }, cors);
}

async function handleTelegramWebhook(request, env) {
  const secret = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
  if (!secretMatches(secret, env.TELEGRAM_WEBHOOK_SECRET)) {
    return new Response('Forbidden', { status: 403 });
  }
  const update = await request.json().catch(() => null);
  const message = update?.message;
  // Always answer 200 to a verified call: Telegram retries anything else.
  if (message?.chat?.type === 'private' && typeof message.text === 'string') {
    await handleBotCommand(message.chat.id, message.text.trim(), env);
  }
  return new Response('ok');
}

// Constant-time comparison, so response timing does not leak the secret.
function secretMatches(given, expected) {
  if (!expected || typeof given !== 'string') return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
}

async function handleBotCommand(chatId, text, env) {
  const start = /^\/start ([A-Za-z0-9_-]+)$/.exec(text);
  if (start && TOKEN_PATTERN.test(start[1])) return linkChat(chatId, start[1], env);
  if (text === '/stop') {
    await deleteChatLinks(chatId, env);
    return sendTelegram(chatId, 'Telegram notifications are off. Turn them on again in feeds Settings.', env);
  }
  return sendTelegram(chatId, 'Turn on Telegram notifications in feeds Settings to link this chat.', env);
}

async function linkChat(chatId, token, env) {
  const hash = await endpointKey(token);
  if (!(await env.SUBS.get(`${TELEGRAM_PREFIX}${hash}`))) {
    return sendTelegram(chatId, 'This link has expired. Turn Telegram notifications on again in feeds Settings.', env);
  }
  // One linked device per chat, so a chat never gets the same article twice.
  // The other device's record has no link left, so the cron expires it.
  await deleteChatLinks(chatId, env);
  await env.SUBS.put(`${LINK_PREFIX}${hash}`, String(chatId));
  return sendTelegram(chatId, 'Linked. New articles from your feeds arrive here. Send /stop to turn this off.', env);
}

async function deleteChatLinks(chatId, env) {
  const names = await listAllKeys(env, LINK_PREFIX);
  await Promise.all(
    names.map(async (name) => {
      if ((await env.SUBS.get(name)) === String(chatId)) await env.SUBS.delete(name);
    }),
  );
}

// KV list() returns at most 1000 keys per call; follow the cursor for the rest.
async function listAllKeys(env, prefix) {
  const names = [];
  let cursor;
  do {
    const page = await env.SUBS.list(prefix ? { prefix, cursor } : { cursor });
    names.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return names;
}

function sendTelegram(chatId, text, env, budget) {
  return callTelegram('sendMessage', { chat_id: chatId, text }, env, budget);
}

// budget is the cron run's subrequest budget; webhook replies pass none.
// An exhausted budget returns 0, which callers treat as "retry next run".
async function callTelegram(method, payload, env, budget) {
  if (budget && !spend(budget)) return 0;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (budget) budget.telegram.push(res.status);
    return res.status;
  } catch (err) {
    if (budget) noteFailure(budget, err);
    return 0;
  }
}

// --- Cron: detect new articles and push ---

async function checkFeedsAndPush(env, scheduledTime) {
  const names = (await listAllKeys(env)).filter((n) => n !== FEED_STATE_KEY);
  if (names.length === 0) return;
  const budget = newRunBudget(env);

  const chatIds = await readChatLinks(env, names);
  const records = (await readSubscribers(env, names, chatIds)).filter(Boolean);

  const allFeeds = [...new Set(records.flatMap((r) => r.record.feeds))].filter((u) => !isWebOnlyFeed(u)).sort();
  const configuredPerRun = Number(env.FEEDS_PER_RUN) || DEFAULT_FEEDS_PER_RUN;
  const perRun = env.PROXY ? Math.min(configuredPerRun, MAX_PROXIED_FEEDS_PER_RUN) : configuredPerRun;
  const feeds = feedsForRun(allFeeds, perRun, scheduledTime).slice(0, budget.left);
  const feedsByUrl = new Map();
  await Promise.all(
    feeds.map(async (url) => {
      const feed = spend(budget) ? await fetchFeed(url, budget, env) : null;
      if (feed && feed.items.length > 0) feedsByUrl.set(url, feed);
    }),
  );

  // No shared state yet (first run after the move from per-subscriber
  // lastSeen): start from the records' old lastSeen, so articles published
  // since the last run are still sent instead of being baselined away.
  const state = (await env.SUBS.get(FEED_STATE_KEY, 'json')) ?? legacyFeedState(records);
  const { fresh, changed } = advanceFeedState(feedsByUrl, state, new Set(allFeeds));
  // Saved before sending: a run cut short part-way (CPU or subrequest limit)
  // must not leave the old state behind and resend to everyone already done.
  if (changed) await env.SUBS.put(FEED_STATE_KEY, JSON.stringify(state));

  // Telegram first: its messages carry the articles, while a Web Push only
  // wakes the app. Then random order, so when the budget runs out the same
  // subscribers do not always come last.
  const ordered = [...records.filter((r) => r.chatId !== null), ...shuffle(records.filter((r) => r.chatId === null))];
  for (const sub of ordered) {
    await notifySubscriber(sub, fresh, env, budget);
  }

  // One line per run in `wrangler tail` and Workers logs.
  console.log(JSON.stringify({
    feeds: `${feedsByUrl.size}/${feeds.length} ok (of ${allFeeds.length})`,
    fresh: fresh.size,
    subscribers: records.length,
    telegram: budget.telegram,
    pushes: budget.pushes,
    failures: budget.failures.slice(0, 8),
    hitLimit: budget.hitLimit,
    budgetLeft: budget.left,
    placement: budget.placement ?? null,
  }));
}

// url -> item key from the lastSeen maps older records still carry.
function legacyFeedState(records) {
  const state = {};
  for (const { record } of records) {
    for (const [url, key] of Object.entries(record.lastSeen ?? {})) {
      if (typeof key === 'string') state[url] ??= key;
    }
  }
  return state;
}

// Compares each fetched feed with the shared state and moves the state on.
// A feed seen for the first time is baselined without notifying, so nobody
// gets articles that were already there. Drops state for feeds no subscriber
// follows any more. Returns url -> new articles, and whether state changed.
function advanceFeedState(feedsByUrl, state, followed) {
  const fresh = new Map();
  let changed = false;
  for (const url of Object.keys(state)) {
    if (!followed.has(url)) {
      delete state[url];
      changed = true;
    }
  }
  for (const [url, feed] of feedsByUrl) {
    const latest = feed.items[0].key;
    if (state[url] === latest) continue;
    if (state[url] !== undefined) fresh.set(url, { url, feed, fresh: newItemsSince(feed.items, state[url]) });
    state[url] = latest;
    changed = true;
  }
  return { fresh, changed };
}

// Reddit refuses feed readers (429/403/empty feeds), so its feeds would only
// waste a subrequest each run. Mirrors src/feed/webOnlyFeeds.ts.
function isWebOnlyFeed(url) {
  try {
    return /(^|\.)reddit\.com$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

function newRunBudget(env) {
  return {
    left: Number(env.SUBREQUEST_LIMIT) || DEFAULT_SUBREQUEST_LIMIT,
    hitLimit: false,
    placement: null,
    telegram: [],
    pushes: [],
    failures: [],
  };
}

// The slice of the sorted feed list this run checks. Each cron tick moves to
// the next slice, so every feed is checked once per ceil(n / perRun) ticks.
function feedsForRun(feeds, perRun, scheduledTime) {
  if (feeds.length <= perRun) return feeds;
  const slots = Math.ceil(feeds.length / perRun);
  const slot = Math.floor((scheduledTime ?? Date.now()) / CRON_INTERVAL_MS) % slots;
  return feeds.slice(slot * perRun, (slot + 1) * perRun);
}

// Records why an outbound call failed. Cloudflare's own subrequest-limit error
// ends the run's sending: everything left retries on the next tick.
function noteFailure(budget, err, url) {
  const message = String(err?.message ?? err).slice(0, 120);
  budget.failures.push(url ? `${hostOf(url)}: ${message}` : message);
  if (/too many subrequests/i.test(message)) {
    budget.hitLimit = true;
    budget.left = 0;
  }
}

// Hostname for log lines. Never throws: feed URLs come from clients and are
// only checked to start with "http", so new URL() can reject them.
function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return String(url).slice(0, 60);
  }
}

// tglink:<hash> -> chat ID, keyed by <hash>.
async function readChatLinks(env, names) {
  const links = names.filter((n) => n.startsWith(LINK_PREFIX));
  const entries = await Promise.all(
    links.map(async (n) => [n.slice(LINK_PREFIX.length), await env.SUBS.get(n)]),
  );
  return new Map(entries.filter(([, chatId]) => chatId).map(([hash, chatId]) => [hash, Number(chatId)]));
}

// Web Push records and linked Telegram records. Deletes Telegram records that
// stayed unlinked too long; returns null for anything not to notify.
async function readSubscribers(env, names, chatIds) {
  return Promise.all(
    names
      .filter((n) => !n.startsWith(LINK_PREFIX))
      .map(async (key) => {
        const record = await env.SUBS.get(key, 'json');
        if (!record) return null;
        if (!key.startsWith(TELEGRAM_PREFIX)) return { key, record, chatId: null };
        const chatId = chatIds.get(key.slice(TELEGRAM_PREFIX.length)) ?? null;
        if (chatId !== null) return { key, record, chatId };
        if (Date.now() - (record.syncedAt ?? 0) > PENDING_LINK_MAX_AGE_MS) await env.SUBS.delete(key);
        return null;
      }),
  );
}

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function spend(budget) {
  if (budget.left <= 0) return false;
  budget.left -= 1;
  return true;
}

// Sends this run's new articles from the subscriber's feeds. The shared state
// has already moved on, so a failed send is not retried: the subscriber
// misses those articles, which keeps KV writes to one per run.
async function notifySubscriber({ key, record, chatId }, fresh, env, budget) {
  const pending = record.feeds.map((url) => fresh.get(url)).filter(Boolean);
  if (pending.length === 0) return;
  const gone = chatId !== null
    ? await deliverTelegram(chatId, pending, env, budget)
    : await deliverPush(record.subscription, env, budget);
  if (gone) await removeSubscriber(key, env);
}

function linkKeyFor(key) {
  return `${LINK_PREFIX}${key.slice(TELEGRAM_PREFIX.length)}`;
}

async function removeSubscriber(key, env) {
  await env.SUBS.delete(key);
  if (key.startsWith(TELEGRAM_PREFIX)) await env.SUBS.delete(linkKeyFor(key));
}

// Items above the last-seen one, newest first. If the last-seen item is no
// longer in the feed (deleted, edited, or its link changes per fetch), only
// the newest item counts: older ones may well have been sent already.
function newItemsSince(items, lastSeenKey) {
  const index = items.findIndex((item) => item.key === lastSeenKey);
  return index === -1 ? items.slice(0, 1) : items.slice(0, Math.min(index, MAX_ARTICLES_PER_FEED));
}

function isOk(status) {
  return status >= 200 && status < 300;
}

// Returns true when the subscription is gone (404/410).
async function deliverPush(subscription, env, budget) {
  const status = spend(budget) ? await sendPush(subscription, env, budget) : 0;
  if (status) budget.pushes.push(status);
  return status === 404 || status === 410;
}

// One message per article, oldest first, so the chat reads in order. Returns
// true when the user has blocked the bot (403).
async function deliverTelegram(chatId, pending, env, budget) {
  const articles = pending.flatMap(({ url, feed, fresh }) =>
    [...fresh].reverse().map((item) => ({ url, feedTitle: feed.title, item })),
  );
  const shown = articles.slice(0, MAX_MESSAGES_PER_CHAT);
  for (const article of shown) {
    const status = await sendArticle(chatId, article, env, budget);
    if (status === 403) return true;
    // 400: Telegram rejects this one article for good; carry on. Anything else
    // (budget spent, network, 429): stop for this run.
    if (!isOk(status) && status !== 400) return false;
  }
  const more = articles.length - shown.length;
  if (more > 0) await sendTelegram(chatId, `+${more} more new articles. Open feeds to see them.`, env, budget);
  return false;
}

// Mirrors the app's article page: feed and date, headline, hero image,
// summary, then a button to the full article.
async function sendArticle(chatId, { feedTitle, item }, env, budget) {
  const text = formatArticle(feedTitle, item);
  const reply_markup = item.url ? { inline_keyboard: [[{ text: 'Read article', url: item.url }]] } : undefined;
  if (item.image) {
    const status = await callTelegram(
      'sendPhoto',
      { chat_id: chatId, photo: item.image, caption: text, parse_mode: 'HTML', reply_markup },
      env,
      budget,
    );
    // 400: Telegram could not fetch or read the image; send without it.
    if (status !== 400) return status;
  }
  // Without a feed image, Telegram's link preview shows the page's own image.
  const link_preview_options = item.url
    ? { url: item.url, prefer_large_media: true, show_above_text: true }
    : { is_disabled: true };
  return callTelegram(
    'sendMessage',
    { chat_id: chatId, text, parse_mode: 'HTML', reply_markup, link_preview_options },
    env,
    budget,
  );
}

function formatArticle(feedTitle, item) {
  const meta = [feedTitle, formatDate(item.date)].filter(Boolean).join(' · ');
  const parts = [
    meta && `<i>${escapeHtml(meta)}</i>`,
    item.title && `<b>${escapeHtml(item.title)}</b>`,
    item.summary && escapeHtml(item.summary),
  ];
  return parts.filter(Boolean).join('\n\n');
}

// Same format as the app's formatDate, e.g. "Dec 8, 2026".
function formatDate(raw) {
  const date = new Date(raw);
  if (!raw || isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// --- Feed parsing (regex only: Workers have no DOMParser) ---

async function fetchFeed(feedUrl, budget, env) {
  try {
    const res = await requestFeed(feedUrl, env);
    budget.placement ??= res.headers.get('X-Placement');
    if (!res.ok) {
      budget.failures.push(`${hostOf(feedUrl)}: HTTP ${res.status}`);
      return null;
    }
    const feed = parseFeed(await res.text());
    if (feed.items.length === 0) budget.failures.push(`${hostOf(feedUrl)}: no items parsed`);
    return feed;
  } catch (err) {
    noteFailure(budget, err, feedUrl);
    return null;
  }
}

// Through the feeds-proxy service binding when it is configured (it runs near
// South Africa); a direct fetch otherwise, e.g. in local tests.
function requestFeed(feedUrl, env) {
  if (env.PROXY) {
    // Service-binding calls carry no Origin; the shared secret is how the
    // proxy tells them apart from strangers.
    return env.PROXY.fetch(`https://feeds-proxy/?url=${encodeURIComponent(feedUrl)}`, {
      headers: { 'X-Proxy-Key': env.PROXY_SECRET ?? '' },
    });
  }
  return fetch(feedUrl, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; feeds-pwa RSS reader)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
    cf: { cacheTtl: 300, cacheEverything: true },
  });
}

function parseFeed(xml) {
  const items = [];
  for (const match of xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)) {
    const item = parseItem(match[0]);
    if (item) items.push(item);
    if (items.length >= MAX_ITEMS_PARSED) break;
  }
  const head = xml.slice(0, xml.search(/<(item|entry)[\s>]/i));
  return { title: truncate(cleanText(tagText(head, 'title')), 100), items };
}

function parseItem(block) {
  // RSS <link>...</link>, else Atom <link href="...">. The raw value is the
  // dedup key, unchanged from earlier versions so the stored feed state stays valid.
  const raw = /<link>([\s\S]*?)<\/link>/i.exec(block)?.[1] ?? /<link[^>]*href=["']([^"']+)["']/i.exec(block)?.[1];
  if (!raw?.trim()) return null;
  // The article URL prefers Atom's rel="alternate" link, as the app's parser
  // does: the first link can be rel="replies" or "self" (Blogger, for one).
  const alternate = /<link\b[^>]*\brel=["']alternate["'][^>]*>/i.exec(block)?.[0];
  const url = cleanText((alternate && attr(alternate, 'href')) || raw);
  const summary = tagText(block, 'description') || tagText(block, 'summary') || tagText(block, 'content:encoded');
  return {
    key: raw.trim(),
    url: /^https?:\/\//.test(url) ? url : '',
    title: truncate(cleanText(tagText(block, 'title')), 200),
    date: cleanText(tagText(block, 'pubDate') || tagText(block, 'published') || tagText(block, 'updated') || tagText(block, 'dc:date')),
    summary: truncate(cleanText(summary), MAX_SUMMARY_CHARS),
    image: extractImage(block),
  };
}

function tagText(xml, tag) {
  return new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml)?.[1] ?? '';
}

// Same sources, in the same order, as the app's extractImageUrls.
function extractImage(block) {
  const enclosure = /<enclosure\b[^>]*>/i.exec(block)?.[0] ?? '';
  const enclosureType = /\btype=["']([^"']+)["']/i.exec(enclosure)?.[1] ?? '';
  const candidates = [
    enclosureType && !enclosureType.startsWith('image/') ? undefined : attr(enclosure, 'url'),
    attr(/<media:content\b[^>]*>/i.exec(block)?.[0] ?? '', 'url'),
    attr(/<media:thumbnail\b[^>]*>/i.exec(block)?.[0] ?? '', 'url'),
    /<img[^>]+src=["']([^"']+)["']/i.exec(decodeEntities(block))?.[1],
  ];
  const found = candidates.find((c) => c && /^https?:\/\//.test(decodeEntities(c)));
  return found ? decodeEntities(found) : '';
}

function attr(tag, name) {
  return new RegExp(`\\b${name}=["']([^"']+)["']`, 'i').exec(tag)?.[1];
}

// Plain text from feed markup. Summaries are often entity-encoded HTML, so
// the first decode reveals tags to strip and the second decodes their text.
function cleanText(raw) {
  const noCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const html = decodeEntities(noCdata.replace(/<[^>]+>/g, ' '));
  return decodeEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeCodePoint(code) {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// --- VAPID (RFC 8292) — payload-free push needs only a signed JWT ---

async function sendPush(subscription, env, budget) {
  try {
    const audience = new URL(subscription.endpoint).origin;
    const jwt = await signVapidJwt(audience, env);
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        TTL: '3600',
        Urgency: 'normal',
        Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
      },
    });
    return res.status;
  } catch (err) {
    noteFailure(budget, err);
    return 0;
  }
}

async function signVapidJwt(audience, env) {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    JSON.parse(env.VAPID_PRIVATE_JWK),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(
    JSON.stringify({
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
      sub: env.VAPID_SUBJECT,
    }),
  );
  const signingInput = `${header}.${payload}`;
  // WebCrypto ECDSA emits the raw r||s form JWS requires — no DER conversion
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${b64url(signature)}`;
}

async function endpointKey(endpoint) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return b64url(digest);
}

function b64url(input) {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
