/**
 * Cache public assets only. Never store a wallet page, API response, card
 * interaction or arbitrary request headers. Cache Storage is optional.
 */
const BUILD = new URL(self.location.href).searchParams.get('v') || 'dev';
const STATIC_CACHE = `openburner-static-v3-${BUILD}`;
const IMAGE_CACHE = `openburner-images-v3-${BUILD}`;
const TOKEN_IMAGES_CACHE = 'openburner-token-images-v3';
const TOKEN_IMAGES_MAX = 300;

async function pruneCaches() {
  const keep = new Set([STATIC_CACHE, IMAGE_CACHE, TOKEN_IMAGES_CACHE]);
  const names = await caches.keys();
  const obsolete = names.filter((name) =>
    /^openburner-(static|images|token-images)(-|$)/.test(name) && !keep.has(name)
  );
  await Promise.allSettled(obsolete.map((name) => caches.delete(name)));
}

// Use the normal waiting phase. An upgrade must not evict chunks underneath
// an open wallet, force a reload, or interrupt a signing flow.
self.addEventListener('activate', (event) => {
  event.waitUntil(pruneCaches().catch(() => {}).then(() => self.clients.claim()));
});

// Self-contained so the first offline launch works even if storage is denied.
// Never reflect a request URL or replay an action when connectivity returns.
function offlinePage() {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>OpenBurner unavailable</title>
  <style>
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center;
      font: 1rem/1.5 system-ui, sans-serif; text-align: center; color: #111114; background: #fafafa }
    main { margin: 1rem; padding: 2rem; max-width: 22rem; border: 1px solid #11111424;
      border-radius: .75rem; background: white }
    h1 { margin: 0; font-size: 1.75rem; letter-spacing: -.025em }
    p { margin: 1rem 0 1.5rem; color: #5b5b62 }
    a { display: block; padding: .8rem; border-radius: .75rem; background: #cc4a22;
      color: white; font-weight: 600; text-decoration: none }
    @media (prefers-color-scheme: dark) {
      body { background: #0e0e11; color: #f2f2f4 }
      main { background: #161619; border-color: #ffffff29 }
      p { color: #a6a6ae }
    }
  </style>
</head>
<body>
  <main>
    <h1>Can’t reach OpenBurner</h1>
    <p>Check your internet connection before opening your wallet.</p>
    <a href="/">Try again</a>
  </main>
</body>
</html>`, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function cacheable(response, cacheName) {
  const policy = response.headers.get('cache-control') || '';
  if (response.status !== 200 || response.redirected || /\b(private|no-store|no-cache)\b/i.test(policy)) {
    return false;
  }
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (cacheName === STATIC_CACHE) {
    // Development chunks can change at the same URL.
    return /\bimmutable\b/i.test(policy) &&
      /^(text\/css$|(text|application)\/javascript$|font\/|image\/)/.test(type);
  }
  if (cacheName === TOKEN_IMAGES_CACHE && response.type !== 'cors') return false;
  return type.startsWith('image/');
}

async function serveAsset(event, cacheName) {
  const { request } = event;
  let cache, cached;
  try {
    cache = await caches.open(cacheName);
    cached = await cache.match(request.url);
  } catch {
    return fetch(request);
  }
  if (cached && cacheName !== IMAGE_CACHE) return cached;

  // Start the write before handing the response stream to the page. Keep
  // background image refreshes alive even when we return a cached hit.
  const network = fetch(request);
  event.waitUntil(network.then(async (response) => {
    if (!cacheable(response, cacheName)) return;
    await cache.put(request.url, response.clone());
    if (cacheName === TOKEN_IMAGES_CACHE) {
      const keys = await cache.keys();
      const excess = keys.length - TOKEN_IMAGES_MAX;
      if (excess > 0) await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
    }
  }).catch(() => {}));
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    if (url.origin === self.location.origin && url.pathname === '/' && request.destination === 'document') {
      event.respondWith(fetch(request).catch(offlinePage));
    }
    return;
  }

  if (request.cache === 'no-store' || request.headers.has('authorization') || request.headers.has('range')) return;
  if (url.origin !== self.location.origin) {
    if (url.origin === 'https://coin-images.coingecko.com' && request.destination === 'image' &&
        request.mode === 'cors' && /^\/coins\/images\/\d+\//.test(url.pathname) &&
        (!url.search || /^\?\d+$/.test(url.search))) {
      event.respondWith(serveAsset(event, TOKEN_IMAGES_CACHE));
    }
    return;
  }

  if (url.pathname.startsWith('/_next/static/') &&
      ['script', 'style', 'font', 'image'].includes(request.destination) &&
      (!url.search || /^\?dpl=[\w-]+$/.test(url.search))) {
    event.respondWith(serveAsset(event, STATIC_CACHE));
  } else if (request.destination === 'image' && !url.search &&
      (url.pathname.startsWith('/images/') || url.pathname.startsWith('/icons/') ||
       url.pathname === '/openburnerlogo.ico')) {
    event.respondWith(serveAsset(event, IMAGE_CACHE));
  }
});
