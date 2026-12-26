// Lets the games open without a connection. The network always comes first, so an update is never held back;
// the saved copy is used only when the network cannot answer.
const CACHE = 'geo-games-1';
const SHELL = ['./', 'app.css', 'app.js', 'kit.js', 'challenge.js', 'routes.js', 'pinpoint.js', 'world.json', 'vendor/d3.min.js', 'vendor/topojson-client.min.js',
  'fonts/libre-franklin-latin-wght-normal.woff2', 'fonts/libre-franklin-latin-ext-wght-normal.woff2', 'icon.svg', 'icon-180.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async err => { const saved = await caches.match(e.request, {ignoreSearch: true}); if (saved) return saved; throw err; }));
});
