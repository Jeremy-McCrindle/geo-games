import test from 'node:test';
import assert from 'node:assert/strict';
import {drop, player, ready, serve, URL0, wait} from './helper.mjs';
import {open} from '../tools/shot.mjs';

test('the map of the whole globe has fewer points, and still every country and island', async () => {
  const p = await player(); const r = await p.page.evaluate(() => {
    const {W} = geo, count = g => { let n = 0; d3.geoStream(g, {point() { n++; }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {}, sphere() {}}); return n; }, all = m => count(m.land) + count(m.coast) + count(m.borders);
    const lost = W.countries.filter(c => { const s = W.close.shape(c); return !(s.coordinates ?? s.geometry.coordinates).length || Math.abs(d3.geoArea(s) - d3.geoArea(c.shape)) > Math.max(.1 * d3.geoArea(c.shape), 1e-7); }).map(c => c.name);
    const drawn = W.countries.filter(c => c.tiny && !d3.geoContains(W.close.land, c.center) && d3.geoContains(W.map.land, c.center)).map(c => c.name);
    return {share: all(W.close) / all(W.map), lost, drawn, islands: W.close.land.coordinates.length / W.map.land.coordinates.length};
  });
  assert.deepEqual(r.lost, []); assert.deepEqual(r.drawn, []); assert.ok(r.islands > .95, `${r.islands} of the pieces of land`); assert.ok(r.share < .75, `${r.share} of the points`);
});
test('Landmarks loads the photo on screen before the next one', async () => {
  const p = await player(), asked = []; let first; const held = new Promise(r => { first = r; });
  await p.page.route('**/landmarks/*.webp', async r => { asked.push(r.request().url()); if (asked.length === 1) await held; await r.continue(); });
  await p.go('#landmarks/abc'); await wait(300); assert.equal(asked.length, 1, 'only the one on screen'); const id = await p.page.evaluate(() => geo.round.answer.places[0].id); assert.ok(asked[0].includes(`${id}.webp`)); first(); for (let i = 0; i < 40 && asked.length < 2; i++) await wait(50); assert.equal(asked.length, 2);
});
test('a wide flag does not move the rows when it arrives', async () => {
  const p = await player(); const seed = await p.page.evaluate(async () => { const k = await import('./kit.js'); for (let i = 0; ; i++) if (k.pick(geo.poolFor('flags', 's' + i), 'flags', 's' + i).id === 'CAN') return 's' + i; });
  let go; const held = new Promise(r => { go = r; }); await p.page.route('**/flags/*.svg', async r => { await held; await r.continue(); }); await p.go('#flags/' + seed); const top = () => p.page.evaluate(() => document.querySelector('#rows').getBoundingClientRect().top), was = await top(); go(); await p.page.waitForSelector('#flag.ready'); await wait(50); assert.ok(Math.abs(await top() - was) < 1, `${was} then ${await top()}`);
});
test('a connection that hangs holds the saved games up for a second and a half, and a slow one still brings the new version', async () => {
  const {page, close} = await open(URL0, 'test'); await ready(page);
  try {
    await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await page.reload(); await ready(page);
    serve.extraCss = 'body { outline-color: rgb(9, 9, 9) }'; serve.send = async (path, body) => { await wait(path === '/files.json' ? 700 : 900); return body; }; await page.reload(); await ready(page); assert.match(await page.evaluate(async () => (await fetch('app.css')).text()), /rgb\(9, 9, 9\)/);
    serve.mode = 'stalled'; const t = Date.now(); await page.reload(); await ready(page); const took = Date.now() - t; assert.ok(took > 1300 && took < 3500, `${took} ms`);
  } finally { Object.assign(serve, {mode: 'ok', extraCss: '', send: (p, b) => b}); drop(); await close(); }
});
