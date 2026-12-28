import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {drop, ready, serve, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';
import {files} from '../tools/list-files.mjs';

const site = new URL('../site/', import.meta.url), read = f => readFileSync(new URL(f, site), 'utf8');
/** A phone that has the games saved. */
async function saved() {
  const {page, close} = await open(URL0, 'test'); await ready(page);
  await page.evaluate(async () => { await caches.open('other-app-v1'); await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.reload(); await ready(page);
  return {page, close, css: () => page.evaluate(async () => (await fetch('app.css')).text()), sets: () => page.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('geo-games-set-')).length)};
}
const reset = () => Object.assign(serve, {mode: 'ok', extraCss: '', edit: (p, t) => t, bad: () => null, send: (p, b) => b});

test('a new version shows at once, and a failing or stalled server does not stop the games', async () => {
  const p = await saved();
  try {
    assert.ok(await p.page.evaluate(() => caches.has('other-app-v1')), 'other sites at this address keep their caches');
    serve.extraCss = 'body { outline-color: rgb(1, 2, 3) }'; await p.page.goto(URL0 + '?a=1'); await ready(p.page); assert.match(await p.css(), /rgb\(1, 2, 3\)/); for (const n of [4, 5]) { serve.extraCss = `body { outline-color: rgb(1, 2, ${n}) }`; await p.page.reload(); await ready(p.page); } assert.match(await p.css(), /rgb\(1, 2, 5\)/); assert.equal(await p.sets(), 2, 'older sets are gone');
    serve.mode = 'broken'; await p.page.reload(); await ready(p.page);
    serve.mode = 'stalled'; await p.page.reload({timeout: 20000}); await ready(p.page); assert.equal(await p.page.locator('#games .day').count(), 4);
  } finally { reset(); await p.close(); }
});
test('an update that arrives in part leaves the old version whole, online and off', async () => {
  const p = await saved();
  try {
    // The new app.js needs something that only the new pinpoint.js has.
    serve.edit = (path, text) => path === '/pinpoint.js' ? text + '\nexport const NEW = 1;' : path === '/app.js' ? "import {NEW} from './pinpoint.js'; globalThis.isNew = NEW;\n" + text : text;
    for (const bad of [503, 'stall']) {
      serve.bad = path => path === '/pinpoint.js' ? bad : null;
      await p.page.reload({timeout: 20000}); await ready(p.page); assert.equal(await p.page.evaluate(() => globalThis.isNew), undefined, String(bad));
    }
    await p.page.context().setOffline(true); await p.page.reload(); await ready(p.page); await p.page.context().setOffline(false);
    serve.bad = () => null; drop(); await p.page.waitForTimeout(300); await p.page.reload(); await ready(p.page); assert.equal(await p.page.evaluate(() => globalThis.isNew), 1);
  } finally { reset(); await p.close(); }
});
test('the update from the first offline version keeps working, and clears what it saved', async () => {
  const {page, close} = await open(URL0, 'test'); await ready(page);
  await page.evaluate(async () => { const c = await caches.open('geo-games-1'); await c.put('app.js', new Response('old')); await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => !(await caches.has('geo-games-1'))); await page.context().setOffline(true); await page.reload(); await ready(page); await close();
});
test('a first visit with a file missing, or files that do not fit, offers to try again', async () => {
  for (const [bad, edit] of [[p => p === '/kit.js' ? 503 : null, (p, t) => t], [() => null, (p, t) => p === '/pinpoint.js' ? 'export const x = 1;' : t]]) {
    Object.assign(serve, {bad, edit}); const {page, close} = await open('about:blank', 'test');
    try { await page.goto(URL0); await page.locator('#loading button').waitFor(); reset(); await page.locator('#loading button').tap(); await ready(page); } finally { reset(); await close(); }
  }
});
test('the policy matches the inline script, and nothing breaks it', async () => {
  const html = read('index.html'), inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]; assert.equal(inline.length, 1);
  assert.ok(html.includes(`'sha256-${createHash('sha256').update(inline[0][1]).digest('base64')}'`), 'update the hash in index.html');
  assert.doesNotMatch(html, / style="| on[a-z]+="/); const {page, close} = await open('about:blank', 'test'), broken = [];
  await page.addInitScript(() => { window.broken = []; addEventListener('securitypolicyviolation', e => broken.push(e.violatedDirective + ' ' + e.blockedURI)); });
  for (const h of ['', '#flags/abc', '#population/abc', '#neighbours/abc', '#landmarks/abc', '#countries/abc']) { await page.goto('about:blank'); await page.goto(URL0 + h); await ready(page); await page.waitForTimeout(150); broken.push(...await page.evaluate(() => window.broken)); }
  await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.ran = 1'; document.body.append(s); }); assert.equal(await page.evaluate(() => window.ran), undefined);
  await close(); assert.deepEqual(broken, []);
});
test('files from two versions are never saved together, and a slow update is ready the next time', async () => {
  const p = await saved(), edit = (path, text) => path === '/app.js' ? 'globalThis.isNew = 1;\n' + text : text, isNew = () => p.page.evaluate(() => globalThis.isNew);
  const waiting = () => p.page.evaluate(async () => { for (const k of await caches.keys()) { const c = await caches.open(k); if (await c.match('saved-ready') && !await c.match('saved-used')) return true; } return false; });
  try {
    let old; serve.send = (path, body) => { if (path === '/app.js') old = body; return body; }; await p.page.evaluate(() => fetch('app.js?' + Math.random(), {cache: 'reload'})); old ??= read('app.js');
    serve.edit = edit; serve.send = (path, body) => path === '/app.js' ? old : body; await p.page.reload(); await ready(p.page); assert.equal(await isNew(), undefined, 'a server part way through a release');
    let slow = true; serve.send = async (path, body) => { if (path === '/app.js' && slow) await new Promise(f => setTimeout(f, 5000)); return body; };
    await p.page.reload({timeout: 20000}); await ready(p.page); assert.equal(await isNew(), undefined); for (let i = 0; i < 60 && !await waiting(); i++) await p.page.waitForTimeout(200);
    serve.mode = 'broken'; await p.page.reload(); await ready(p.page); assert.equal(await isNew(), 1, 'it had arrived, so it is used even with the server down');
  } finally { reset(); await p.close(); }
});
test('a full device or a damaged saved copy does not stop the games', async () => {
  const p = await saved();
  try {
    // An update is waiting to be used, and nothing can be written: the mark for it fails.
    await p.page.evaluate(async () => { const old = (await caches.keys()).find(k => k.includes('-set-')), from = await caches.open(old), to = await caches.open('geo-games-set-' + (+old.split('-').at(-1) + 5)); for (const r of await from.keys()) if (!r.url.includes('saved-used')) await to.put(r, await from.match(r)); });
    const c = await p.page.context().newCDPSession(p.page).catch(() => null), origin = new URL(URL0).origin;
    if (c) { await c.send('Storage.overrideQuotaForOrigin', {origin, quotaSize: 1}); await p.page.reload(); await ready(p.page); await p.page.context().setOffline(true); await p.page.reload(); await ready(p.page); await p.page.context().setOffline(false); await c.send('Storage.overrideQuotaForOrigin', {origin}); }
    await p.page.evaluate(async () => { for (const k of await caches.keys()) if (k.includes('-set-')) await (await caches.open(k)).put('kit.js', new Response('', {headers: {'content-type': 'text/javascript'}})); });
    await p.page.reload(); await p.page.locator('#loading button').tap(); await ready(p.page); await p.page.waitForTimeout(500); await p.page.context().setOffline(true); await p.page.reload(); await ready(p.page);
  } finally { reset(); await p.close(); }
});
test('files.json is up to date, and lists every file the games start with', () => {
  assert.equal(read('files.json'), files(), 'run: node tools/list-files.mjs');
  const html = read('index.html'), listed = Object.keys(JSON.parse(files()));
  for (const f of readdirSync(new URL('vendor/', site))) assert.ok(html.includes(`"vendor/${f}"`), f);
  for (const [, f] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(listed.includes(f), f);
});
