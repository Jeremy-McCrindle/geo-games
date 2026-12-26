// Lets the games open without a connection. The network always comes first, so an update is never held back;
// the saved copy is used only when the network cannot answer. See docs/adr/0003.
const CACHE = 'geo-games-1', PATIENCE = 4000;
const SHELL = ['./', 'app.css', 'app.js', 'kit.js', 'challenge.js', 'routes.js', 'pinpoint.js', 'sets.js', 'progress.js', 'world.json', 'vendor/d3.min.js', 'vendor/topojson-client.min.js',
  'fonts/libre-franklin-latin-wght-normal.woff2', 'fonts/libre-franklin-latin-ext-wght-normal.woff2', 'icon.svg', 'icon-180.png', 'manifest.webmanifest'];
let savedOnlyUntil = 0;   // a page opened from the saved copy gets its other files from there too, so versions do not mix

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.origin === location.origin) e.respondWith(answer(e, url.origin + url.pathname));
});
async function answer(e, key) {
  const page = e.request.mode === 'navigate', saved = () => caches.match(key);
  if (!page && Date.now() < savedOnlyUntil) { const copy = await saved(); if (copy) return copy; }
  // no-cache: ask the server every time, or the browser's own cache could answer with an old file.
  const network = fetch(e.request, {cache: 'no-cache'}).then(r => {
    if (r.status >= 500) throw r;
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return r;
  });
  try { return await (page ? Promise.race([network, new Promise((_, no) => setTimeout(no, PATIENCE, new Error('too slow')))]) : network); }
  catch (failure) {
    const copy = await saved();
    if (copy) { if (page) { savedOnlyUntil = Date.now() + 20000; network.catch(() => {}); } return copy; }
    if (failure instanceof Response) return failure;
    return network;
  }
}
