/* Gluemi service worker: makes the studio installable and lets it open offline. No libraries.

   BUMP CACHE_VERSION ON EVERY DEPLOY that changes a file in SHELL (index.html, app.js, style.css, fonts, icons…).
   The app shell is served from the cache first, so a new version only reaches people when this file changes:
   the browser sees a different sw.js, installs it next to the old one, and the page offers "New version available – Refresh".
   CI checks this on pull requests. */
const CACHE_VERSION = 'v10';
const SHELL = 'gluemi-shell-' + CACHE_VERSION;
// Libraries, Google Fonts and the AI cut-out models, kept across versions: their URLs are pinned, so they never go stale,
// and the cut-out model is big enough that nobody should download it twice.
const CDN = 'gluemi-cdn-v1';

// Paths are relative to this file, so the same list works on GitHub Pages (/gluemi/) and on the local test server (/).
// tests/pwa.spec.js checks that every file here exists and that every font in assets/fonts is listed.
const FILES = [
  'index.html', 'privacy.html', '404.html', 'app.js', 'style.css', 'manifest.webmanifest',
  'assets/favicon.svg', 'assets/favicon-32.png', 'assets/apple-touch-icon.png',
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png',
  ...['courierprime-normal-400-latin', 'courierprime-normal-400-latin-ext', 'courierprime-normal-700-latin', 'courierprime-normal-700-latin-ext',
    'instrumentsans-normal-latin', 'instrumentsans-normal-latin-ext',
    'instrumentserif-normal-400-latin', 'instrumentserif-normal-400-latin-ext', 'instrumentserif-italic-400-latin', 'instrumentserif-italic-400-latin-ext',
    'hero-abrilfatface-normal-400', 'hero-anton-normal-400', 'hero-archivoblack-normal-400', 'hero-bagelfatone-normal-400', 'hero-bebasneue-normal-400',
    'hero-bodonimoda-normal-400', 'hero-bodonimoda-italic-400', 'hero-dmserifdisplay-normal-400', 'hero-dmserifdisplay-italic-400',
    'hero-playfairdisplay-italic-800', 'hero-shrikhand-normal-400'].map(f => `assets/fonts/${f}.woff2`),
];

// Third-party hosts worth keeping for offline use: Google Fonts, the export libraries, Twemoji, the AI cut-out (imgly, MediaPipe).
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'staticimgly.com'];
const isCdn = u => CDN_HOSTS.includes(u.hostname) || (u.hostname === 'storage.googleapis.com' && u.pathname.startsWith('/mediapipe-models/'));
// Files that never change at their URL (font files, versioned packages, model data) are served straight from the cache.
// Everything else from a CDN (the Google Fonts stylesheet) is stale-while-revalidate: cached copy now, a fresh one for next time.
const isFixed = u => u.hostname !== 'fonts.googleapis.com';

self.addEventListener('install', e => {
  // cache: 'reload' skips the HTTP cache, so a new version never precaches an old file
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // Gluemi was called Scraply: keep the CDN files it already downloaded (the cut-out model is big), then drop its caches
    if (await caches.has('scraply-cdn-v1')) {
      const from = await caches.open('scraply-cdn-v1'), to = await caches.open(CDN);
      for (const req of await from.keys()) if (!(await to.match(req))) await to.put(req, await from.match(req));
    }
    for (const k of await caches.keys())
      if ((k.startsWith('gluemi-') && k !== SHELL && k !== CDN) || k.startsWith('scraply-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

// The page sends this when someone taps Refresh on "New version available".
self.addEventListener('message', e => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin === location.origin) e.respondWith(local(req, url));
  else if (isCdn(url)) e.respondWith(isFixed(url) ? cacheFirst(req) : staleWhileRevalidate(req, e));
});

const scope = () => new URL(self.registration.scope);

async function local(req, url) {
  const shell = await caches.open(SHELL);
  if (req.mode === 'navigate') {
    // pages: / and /index.html (with any ?query) are the app; other pages are served if cached, else from the network
    let path = url.pathname.slice(scope().pathname.length);
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const hit = await shell.match(new URL(path, scope()).href, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch { return (await shell.match(new URL('404.html', scope()).href)) || Response.error(); }
  }
  return (await shell.match(req)) || fetch(req).catch(() => offline(req));
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN), hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    keep(cache, req, res);
    return res;
  } catch { return offline(req); }
}

async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(CDN), hit = await cache.match(req);
  // a background refresh that fails (offline) is fine: the cached copy stays
  const fresh = fetch(req).then(res => { keep(cache, req, res); return res; }, () => null);
  if (hit) { e.waitUntil(fresh); return hit; }
  return (await fresh) || offline(req);
}

// Offline and not cached. Answer instead of failing the request, which the browser reports as a network error:
// an empty stylesheet for Google Fonts (the page keeps its fallback typefaces), else a plain 503 that the page's own
// error handling turns into a friendly message (export, cut-out, emoji).
function offline(req) {
  if (new URL(req.url).hostname === 'fonts.googleapis.com')
    return new Response('/* offline: Google Fonts load when you are back online */', { headers: { 'content-type': 'text/css; charset=utf-8' } });
  return new Response('', { status: 503, statusText: 'Offline' });
}

// Only readable, successful responses are kept. Opaque ones (no CORS) would cost megabytes of quota each.
function keep(cache, req, res) {
  if (res.ok && res.type !== 'opaque') cache.put(req, res.clone()).catch(err => console.warn('Gluemi: could not cache', req.url, err));
}
