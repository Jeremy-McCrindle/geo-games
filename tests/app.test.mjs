import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {player, ready, serve, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

const link = (hash, name) => `${hash}/c/` + Buffer.from(JSON.stringify([1, name, ['sam', 'Sam', 4, 1, '012x']])).toString('base64url');

test('the five guessing games never share a day\'s answer in the first two years', async () => {
  const p = await player();
  assert.equal(await p.page.evaluate(() => { let same = 0; for (let i = 0; i < 730; i++) { const d = new Date(Date.UTC(2026, 11, 31 + i)).toISOString().slice(0, 10); same += 5 - new Set(['countries', 'capitals', 'shapes', 'flags', 'clues'].map(n => geo.todays(n, d).id)).size; } return same; }), 0);
});
test('the home page shows one group at a time and remembers which', async () => {
  const p = await player(), games = () => p.page.$$eval('#games .day', x => x.map(a => a.hash)), on = () => p.page.textContent('#groups [aria-pressed=true]');
  assert.deepEqual(await games(), ['#countries', '#shapes', '#flags', '#routes', '#higher', '#pinpoint']);
  await p.page.locator('#groups button', {hasText: 'Capitals'}).tap(); assert.deepEqual(await games(), ['#capitals', '#clues', '#quiz', '#pinpoint-capitals']);
  await p.go(''); assert.equal(await on(), 'Capitals');
  await p.go('#flags/x'); await p.go(''); assert.equal(await on(), 'Countries', 'goes back to the group of the game just played');
  assert.equal(await p.page.evaluate(() => Object.keys(geo.GAMES).length), 10, 'a new game must be added to a group in app.js');
});
test('a game opens at the top, whatever was scrolled before', async () => {
  const p = await player(); await p.page.locator('#games .day').last().scrollIntoViewIfNeeded(); await p.page.evaluate(() => scrollTo(0, 999)); await p.page.locator('#games .day').nth(3).tap();
  await p.page.waitForFunction(() => geo.round); assert.equal(await p.page.evaluate(() => scrollY), 0);
});
test('an unfinished challenge survives opening another', async () => {
  const p = await player(); await p.go('#' + link('countries', 'aaa')); await p.page.locator('#panel .pill').tap();
  const wrong = (await p.state()).answer === 'Peru' ? 'Chile' : 'Peru'; await p.guess(wrong);
  await p.go('#' + link('countries', 'bbb')); await p.page.locator('#panel .pill').tap(); await p.guess('Fiji');
  await p.go('#' + link('countries', 'aaa')); assert.equal((await p.state()).n, 1);
  await p.go('#countries/mine'); await p.guess('Fiji'); await p.go('#' + link('countries', 'ddd')); await p.page.locator('#panel .pill').tap(); await p.guess('Oman');
  await p.go(''); assert.equal(await p.page.locator('#games .more').first().getAttribute('href'), '#countries/mine', 'Continue unlimited still means your own round');
});
test('a challenge link can be pasted in from the home page', async () => {
  const p = await player(); await p.page.locator('#paste').tap(); await p.page.fill('#panel input', 'hello'); await p.page.locator('#panel .pill').tap(); assert.match(await p.page.textContent('#toast'), /not a challenge/);
  await p.page.fill('#panel input', 'Can you beat me?\nhttps://example.test/geo-games/#' + link('flags', 'ccc')); await p.page.locator('#panel .pill').tap();
  await p.page.waitForFunction(() => geo.round); assert.equal(await p.title(), 'Sam challenged you');
});
test('a pin dropped while the map is gliding lands where it was sent', async () => {
  const {page, close} = await open(URL0, 'phone'); await ready(page); await page.evaluate(() => { localStorage.setItem('geo.seen.pinpoint', 'true'); location.hash = 'pinpoint/p1'; }); await page.waitForFunction(() => geo.round && geo.view.w && !geo.view.dirty);
  const lon = await page.evaluate(async () => {
    const c = document.querySelector('#canvas'), r = c.getBoundingClientRect(), at = {clientX: r.left + r.width / 2 + 70, clientY: r.top + r.height / 2, pointerId: 1, bubbles: true}; c.setPointerCapture = () => {};
    c.dispatchEvent(new PointerEvent('pointerdown', at)); c.dispatchEvent(new PointerEvent('pointerup', at)); await new Promise(requestAnimationFrame); document.querySelector('#drop').click(); return geo.round.guesses[0][0];
  });
  assert.ok(lon > -10, `landed at ${lon}, from a start at -35`); await close();
});
test('it opens without a connection once it has been opened with one', async () => {
  const {page, close} = await open(URL0, 'test'); await ready(page);
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.reload(); await ready(page); await page.context().setOffline(true);
  await page.reload(); await ready(page); assert.equal(await page.locator('#games .day').count(), 6); await close();
});
test('a new version shows at once, and a failing or stalled server does not', async () => {
  const {page, close} = await open(URL0, 'test'), style = () => page.evaluate(async () => (await fetch('app.css')).text()); await ready(page);
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); await page.reload(); await ready(page);
  try {
    serve.extraCss = 'body { outline-color: rgb(1, 2, 3) }'; assert.match(await style(), /rgb\(1, 2, 3\)/, 'a file the browser still counts as fresh is asked for again');
    await page.goto(URL0 + '?a=1'); await ready(page); assert.equal(await page.evaluate(async () => (await (await caches.open('geo-games-1')).keys()).filter(r => r.url.includes('?')).length), 0);
    serve.mode = 'broken'; await page.reload(); await ready(page);
    serve.mode = 'stalled'; await page.reload({timeout: 20000}); await ready(page); assert.equal(await page.locator('#games .day').count(), 6);
  } finally { serve.mode = 'ok'; serve.extraCss = ''; }
  await close();
});
test('the joined and thinned maps match the plain shapes from every side', async () => {
  // d3 paints the whole globe for a ring that is squashed, inside out or cut badly at the pole, and only from some angles.
  const p = await player();
  const worst = await p.page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = c.height = 60; const x = c.getContext('2d', {willReadFrequently: true});
    const land = (what, lon, lat, k) => {
      const path = d3.geoPath(d3.geoOrthographic().rotate([-lon, -lat]).translate([30, 30]).scale(28 * k).clipAngle(90), x);
      x.clearRect(0, 0, 60, 60); x.beginPath(); what.forEach(w => path(w)); x.fill();
      const d = x.getImageData(0, 0, 60, 60).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 128; return n / 2463;
    };
    let worst = 0;
    for (let lon = -180; lon < 180; lon += 60) for (const lat of [-85, -30, 0, 45, 85]) for (const k of lat === 0 ? [1, 4] : [1]) {
      const truth = land(geo.W.shapes, lon, lat, k); for (const m of ['map', 'moving', 'movingClose']) worst = Math.max(worst, Math.abs(land([geo.W[m].land], lon, lat, k) - truth));
    }
    return worst;
  });
  assert.ok(worst < .03, `land differs by ${worst}`);
});
test('the globe draws the light map only while it moves', async () => {
  const p = await player(); await p.go('#countries/m1'); const which = () => p.page.evaluate(() => ['map', 'moving', 'movingClose'].find(m => geo.W[m] === geo.view.map));
  await p.page.evaluate(() => { geo.view.moved = performance.now() + 5000; geo.view.dirty = true; }); await p.page.waitForFunction(() => geo.view.map === geo.W.moving);
  await p.page.evaluate(() => { geo.view.moved = -1e3; }); await p.page.waitForFunction(() => geo.view.map === geo.W.map && !geo.view.dirty); assert.equal(await which(), 'map');
});
