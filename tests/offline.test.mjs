import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {ready, serve, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

const site = new URL('../site/', import.meta.url), read = f => readFileSync(new URL(f, site), 'utf8');
/** A phone that has the games saved. */
async function saved() {
  const {page, close} = await open(URL0, 'test'); await ready(page);
  await page.evaluate(async () => { await caches.open('other-app-v1'); await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.reload(); await ready(page);
  return {page, close, css: () => page.evaluate(async () => (await fetch('app.css')).text()), sets: () => page.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('geo-games-set-')).length)};
}
const reset = () => Object.assign(serve, {mode: 'ok', extraCss: '', edit: (p, t) => t, bad: () => null});

test('a new version shows at once, and a failing or stalled server does not stop the games', async () => {
  const p = await saved();
  try {
    assert.ok(await p.page.evaluate(() => caches.has('other-app-v1')), 'other sites at this address keep their caches');
    serve.extraCss = 'body { outline-color: rgb(1, 2, 3) }'; await p.page.goto(URL0 + '?a=1'); await ready(p.page); assert.match(await p.css(), /rgb\(1, 2, 3\)/); assert.equal(await p.sets(), 1, 'the old set is gone');
    serve.mode = 'broken'; await p.page.reload(); await ready(p.page);
    serve.mode = 'stalled'; await p.page.reload({timeout: 20000}); await ready(p.page); assert.equal(await p.page.locator('#games .day').count(), 6);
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
    serve.bad = () => null; await p.page.waitForTimeout(300); await p.page.reload(); await ready(p.page); assert.equal(await p.page.evaluate(() => globalThis.isNew), 1);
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
  for (const h of ['', '#flags/abc', '#higher/abc', '#clues/abc', '#countries/abc']) { await page.goto('about:blank'); await page.goto(URL0 + h); await ready(page); await page.waitForTimeout(150); broken.push(...await page.evaluate(() => window.broken)); }
  await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.ran = 1'; document.body.append(s); }); assert.equal(await page.evaluate(() => window.ran), undefined);
  await close(); assert.deepEqual(broken, []);
});
test('every file the games start with is saved for offline', () => {
  const sw = read('sw.js'), html = read('index.html');
  for (const f of [...readdirSync(site).filter(f => /\.(js|css|json)$/.test(f) && f !== 'sw.js'), ...readdirSync(new URL('vendor/', site)).map(f => 'vendor/' + f), ...readdirSync(new URL('fonts/', site)).filter(f => f.endsWith('woff2')).map(f => 'fonts/' + f)]) assert.ok(sw.includes(`'${f}'`), f);
  for (const f of readdirSync(new URL('vendor/', site))) assert.ok(html.includes(`"vendor/${f}"`), f);
});
