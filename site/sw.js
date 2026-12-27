// Lets the games open without a connection. A page and all its files come from one complete saved set, so an old file
// never meets a new one. Opening the page asks the network for a newer set first. See docs/adr/0003.
// Other sites share this address, so only caches that start with geo-games- are ours.
const OURS = 'geo-games-', SET = OURS + 'set-', FLAGS = OURS + 'flags', PATIENCE = 4000;
const SHELL = ['./', 'app.css', 'app.js', 'kit.js', 'challenge.js', 'routes.js', 'pinpoint.js', 'sets.js', 'progress.js', 'world.json', 'vendor/d3-array.min.js', 'vendor/d3-geo.min.js', 'vendor/topojson-client.min.js',
  'fonts/libre-franklin-latin-wght-normal.woff2', 'fonts/libre-franklin-latin-ext-wght-normal.woff2', 'icon.svg', 'icon-180.png', 'manifest.webmanifest'];
const full = u => new URL(u, self.registration.scope).href, PAGE = full('./'), WHOLE = full('saved-whole');   // WHOLE is written last, and marks a set as complete

/** The newest complete set, if any. */
async function current() {
  for (const name of (await caches.keys()).filter(k => k.startsWith(SET)).sort().reverse()) {
    const cache = await caches.open(name); if (await cache.match(WHOLE)) return {name, cache};
  }
  return null;
}
let looking = null, stop = new AbortController();
/** Fetches every file. Gives a new set, or null when nothing has changed; fails if any file does. */
function look(old) {
  if (!looking) { stop = new AbortController(); const mine = looking = gather(old, stop.signal).finally(() => { if (looking === mine) looking = null; }); }
  return looking;
}
async function gather(old, signal) {
  // no-cache: ask the server every time, or the browser's own cache could answer with an old file.
  const files = await Promise.all(SHELL.map(async u => { const r = await fetch(full(u), {cache: 'no-cache', signal}); if (!r.ok) throw new Error(`${u}: ${r.status}`); return [full(u), r]; }));
  if (old) {
    const same = await Promise.all(files.map(async ([u, r]) => { const tag = r.headers.get('etag'); return tag && (await old.cache.match(u))?.headers.get('etag') === tag; }));
    if (same.every(Boolean)) { for (const [, r] of files) r.body?.cancel(); return null; }
  }
  const name = SET + Date.now(), cache = await caches.open(name);
  // Saved as no-cache, or a browser that still holds an old file in memory would use it without asking this worker.
  const plain = r => { const headers = {'cache-control': 'no-cache', 'content-type': r.headers.get('content-type') ?? ''}, etag = r.headers.get('etag'); return new Response(r.body, {headers: etag ? {...headers, etag} : headers}); };
  try { await Promise.all(files.map(([u, r]) => cache.put(u, plain(r)))); } catch (e) { await caches.delete(name); throw e; }
  return {name, cache};
}
async function publish(set) {
  await set.cache.put(WHOLE, new Response(''));
  for (const k of await caches.keys()) if (k.startsWith(SET) && k !== set.name) await caches.delete(k);
}

self.addEventListener('install', e => e.waitUntil((async () => { const set = await gather(await current()); if (set) await publish(set); await self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => { await caches.delete(OURS + '1'); await self.clients.claim(); })()));   // geo-games-1 was the first version's
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), key = (url.origin + url.pathname).replace(/\/index\.html$/, '/');
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') { if (key === PAGE) e.respondWith(page(e)); }
  else if (key.startsWith(full('flags/'))) e.respondWith(flag(e, key));
  else if (SHELL.some(u => full(u) === key)) e.respondWith(current().then(async set => await set?.cache.match(key) ?? fetch(e.request)));
});
async function page(e) {
  const old = await current(), found = look(old);
  if (!old) { e.waitUntil(found.then(set => set && publish(set)).catch(() => {})); return fetch(e.request); }
  e.waitUntil(found.catch(() => {}));
  // A set that arrives too late is not used: the page has started from the old one. The next visit asks again.
  try { const set = await Promise.race([found, new Promise((_, no) => setTimeout(no, PATIENCE, new Error('too slow')))]); if (set) await publish(set); } catch { looking = null; stop.abort(); }   // the saved set it is; a stalled file left waiting would hold up the next look
  return await (await current())?.cache.match(PAGE) ?? fetch(e.request);
}
/** Flags are saved as they are seen, and brought up to date for the next time. */
async function flag(e, key) {
  const cache = await caches.open(FLAGS), saved = await cache.match(key);
  const fresh = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) e.waitUntil(cache.put(key, r.clone())); return r; });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {})); return saved;
}
