// Lets the games open without a connection. A page and all its files come from one complete saved set, so an old file
// never meets a new one. Opening the page first asks the network whether there is a newer set. See docs/adr/0003.
// Other sites share this address, so only caches that start with geo-games- are ours.
const OURS = 'geo-games-', SET = OURS + 'set-', FLAGS = OURS + 'flags', PATIENCE = 4000, LIMIT = 60000;
const full = u => new URL(u, self.registration.scope).href, PAGE = full('./'), LIST = full('files.json');
const READY = full('saved-ready'), USED = full('saved-used');   // marks: every file is here; pages may use it
const serving = new Map();   // which set each open page began with, while this worker lives

/** Complete sets, the newest first. */
async function sets(mark) {
  const out = [];
  for (const name of (await caches.keys()).filter(k => k.startsWith(SET)).sort().reverse()) { const cache = await caches.open(name); if (await cache.match(mark)) out.push({name, cache}); }
  return out;
}
const current = async () => (await sets(USED))[0] ?? null;
/** Makes a new set out of what changed, or gives null when nothing did. Fails unless every file arrives and fits. */
async function gather(old, signal) {
  const get = async u => { const r = await fetch(u, {cache: 'no-cache', signal}); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; };
  const text = await (await get(LIST)).text(), before = old ? await (await old.cache.match(LIST)).text() : '{}';
  if (text === before) return null;
  const list = JSON.parse(text), had = JSON.parse(before), newest = (await caches.keys()).filter(k => k.startsWith(SET)).sort().at(-1);
  // Always later than any other set, even if the clock was put back.
  const name = SET + Math.max(Date.now() * 1000 + Math.floor(Math.random() * 1000), newest ? +newest.slice(SET.length) + 1 : 0), cache = await caches.open(name);
  try {
    await Promise.all(Object.entries(list).map(async ([u, hash]) => {
      const kept = had[u] === hash && await old.cache.match(full(u)); if (kept) return cache.put(full(u), kept);
      const r = await get(full(u)), body = await r.arrayBuffer(), found = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (found !== hash) throw new Error(`${u} is from another version`);
      // Saved as no-cache, or a browser that still holds an old file in memory would use it without asking this worker.
      await cache.put(full(u), new Response(body, {headers: {'content-type': r.headers.get('content-type') ?? '', 'cache-control': 'no-cache'}}));
    }));
    await cache.put(LIST, new Response(text)); await cache.put(READY, new Response(''));
  } catch (e) { await caches.delete(name); throw e; }
  return {name, cache};
}
/** From now on pages use this set. The one before stays for pages still open; older ones go. */
async function use(set) {
  await set.cache.put(USED, new Response(''));
  const keep = (await sets(USED)).slice(0, 2).map(s => s.name);
  for (const k of await caches.keys()) if (k.startsWith(SET) && k < set.name && !keep.includes(k)) await caches.delete(k);
}
let looking = new AbortController();
/** One look at a time: a new one ends the last, which may be waiting for something that never comes. */
function look(old) {
  looking.abort(); const mine = looking = new AbortController(), timer = setTimeout(() => mine.abort(), LIMIT);
  return gather(old, mine.signal).finally(() => clearTimeout(timer));
}

self.addEventListener('install', e => e.waitUntil((async () => { const set = await look(await current()); if (set) await use(set); await self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => { await caches.delete(OURS + '1'); await self.clients.claim(); })()));   // geo-games-1 was the first version's
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), key = (url.origin + url.pathname).replace(/\/index\.html$/, '/');
  if (e.request.method !== 'GET' || !key.startsWith(PAGE)) return;
  if (e.request.mode === 'navigate') { if (key === PAGE) e.respondWith(page(e)); }
  else e.respondWith(key.startsWith(full('flags/')) ? flag(e, key) : file(e, key));
});
async function page(e) {
  const late = (await sets(READY))[0]; if (late && !await late.cache.match(USED)) await use(late);   // it arrived after the last page had opened
  const old = await current(), found = look(old);
  if (!old) { e.waitUntil(found.then(set => set && use(set)).catch(() => {})); return fetch(e.request); }
  e.waitUntil(found.catch(() => {}));
  try { const set = await Promise.race([found, new Promise((_, no) => setTimeout(no, PATIENCE, new Error('too slow')))]); if (set) await use(set); } catch { /* the saved set, then; a late one waits for the next page */ }
  const set = await current(); if (e.resultingClientId) serving.set(e.resultingClientId, set.name);
  return await set.cache.match(PAGE) ?? fetch(e.request);
}
async function file(e, key) {
  const name = serving.get(e.clientId), set = name && await caches.has(name) ? {cache: await caches.open(name)} : await current();
  return await set?.cache.match(key) ?? fetch(e.request);
}
/** Flags are saved as they are seen, and brought up to date for the next time. */
async function flag(e, key) {
  const cache = await caches.open(FLAGS), saved = await cache.match(key);
  const fresh = fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok) e.waitUntil(cache.put(key, r.clone())); return r; });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {})); return saved;
}
