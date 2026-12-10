// Service worker: lets the game install as an app and play offline.
// The page itself is fetched fresh from the network whenever there is one (the cached copy is only for offline), so
// a new version shows on the next launch; a game left open in the background checks version.txt when it comes back. Scripts (hashed names), models and icons are served from the cache.
// Bump VERSION when files in public/ are added or removed.
const VERSION = 'warrior-v45';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'logo.webp',
  'models/knight.glb', 'models/goblin.glb', 'models/minion.glb', 'models/brute.glb', 'models/archer.glb', 'models/skelmage.glb',
  'models/blade.glb', 'models/axe.glb', 'models/crossbow.glb', 'models/staff.glb', 'models/arrow.glb',
];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's own HTTP cache, which can hold a page for 10 minutes on GitHub Pages.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  if (new URL(e.request.url).pathname.endsWith('/version.txt')) return; // (always the network: which build is live)
  // The page: network first (bypassing the HTTP cache), the cached copy only when offline.
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request, { cache: 'no-store' })
      .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./', copy)); return res; })
      .catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request)
      .then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; })
      .catch(() => cached);
    return cached || network;
  }));
});
