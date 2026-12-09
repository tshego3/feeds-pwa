/**
 * CORS proxy for feeds-pwa, deployed as a Cloudflare Worker.
 *
 * Why: some feeds (e.g. dailyinvestor.com) sit behind Cloudflare protection
 * that blocks requests from datacenter IPs, so every public CORS proxy fails.
 * Requests made from inside Cloudflare's own network pass those checks, and
 * the free Workers tier (100k requests/day) is far more than a feed reader needs.
 *
 * Deploy:
 *   1. https://dash.cloudflare.com → Workers & Pages → Create Worker
 *   2. Paste this file, deploy, note the URL (e.g. https://feeds-proxy.<you>.workers.dev)
 *   3. In src/feed/fetcher.ts set:
 *        const CUSTOM_PROXY = 'https://feeds-proxy.<you>.workers.dev/?url=';
 */

const ALLOWED_ORIGINS = ['https://tshego3.github.io', 'https://feeds.eoifilms.co.za'];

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

export default {
  async fetch(request, env) {
    const targetParam = new URL(request.url).searchParams.get('url');
    if (!targetParam) {
      return new Response('Missing ?url= parameter', { status: 400 });
    }

    let target;
    try {
      target = new URL(targetParam);
    } catch {
      return new Response('Invalid url', { status: 400 });
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
      return new Response('Invalid url scheme', { status: 400 });
    }

    // Only serve the PWA (and local dev), whose fetches always carry an
    // Origin, and the push worker, which has no Origin but sends the shared
    // PROXY_SECRET. Anything else (curl, scripts) is refused, so the worker
    // cannot be used as an open proxy.
    const origin = request.headers.get('Origin');
    const allowed = origin ? isAllowedOrigin(origin) : secretMatches(request.headers.get('X-Proxy-Key'), env.PROXY_SECRET);
    if (!allowed) {
      return new Response('Forbidden', { status: 403 });
    }

    const upstream = await fetch(target.toString(), {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; feeds-pwa RSS reader)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
      cf: { cacheTtl: 300, cacheEverything: true },
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') ?? 'application/xml; charset=utf-8',
        // Echo the (validated) requesting origin so localhost dev works too;
        // Vary keeps caches from serving one origin's ACAO to another.
        'Access-Control-Allow-Origin': origin && isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0],
        Vary: 'Origin',
        'Cache-Control': 'public, max-age=300',
        // Where Cloudflare ran this request (e.g. "remote-CPT"), to confirm
        // the placement hint in wrangler.toml took effect.
        'X-Placement': request.headers.get('cf-placement') ?? 'none',
      },
    });
  },
};

// Constant-time comparison, so response timing does not leak the secret.
function secretMatches(given, expected) {
  if (!expected || typeof given !== 'string') return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
}
