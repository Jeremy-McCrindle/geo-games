import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {player, ready, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

const link = (hash, name) => `${hash}/c/` + Buffer.from(JSON.stringify([1, name, ['sam', 'Sam', 4, 1, '012x']])).toString('base64url');

test('the four guessing games never share a day\'s answer in the first two years', async () => {
  const p = await player();
  assert.equal(await p.page.evaluate(() => { let same = 0; for (let i = 0; i < 730; i++) { const d = new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10); same += 4 - new Set(['countries', 'capitals', 'shapes', 'flags'].map(n => geo.todays(n, d).id)).size; } return same; }), 0);
});
test('a game opens at the top, whatever was scrolled before', async () => {
  const p = await player(); await p.page.locator('#games .day').last().scrollIntoViewIfNeeded(); await p.page.evaluate(() => scrollTo(0, 999)); await p.page.locator('#games .day').nth(4).tap();
  await p.page.waitForFunction(() => geo.round); assert.equal(await p.page.evaluate(() => scrollY), 0);
});
test('an unfinished challenge survives opening another', async () => {
  const p = await player(); await p.go('#' + link('countries', 'aaa')); await p.page.locator('#panel .pill').tap();
  const wrong = (await p.state()).answer === 'Peru' ? 'Chile' : 'Peru'; await p.guess(wrong);
  await p.go('#' + link('countries', 'bbb')); await p.page.locator('#panel .pill').tap(); await p.guess('Fiji');
  await p.go('#' + link('countries', 'aaa')); assert.equal((await p.state()).n, 1);
});
test('a challenge link can be pasted in from the home page', async () => {
  const p = await player(); await p.page.locator('#paste').tap(); await p.page.fill('#panel input', 'hello'); await p.page.locator('#panel .pill').tap(); assert.match(await p.page.textContent('#toast'), /not a challenge/);
  await p.page.fill('#panel input', 'Can you beat me?\nhttps://example.test/geo-games/#' + link('flags', 'ccc')); await p.page.locator('#panel .pill').tap();
  await p.page.waitForFunction(() => geo.round); assert.equal(await p.title(), 'Sam challenged you');
});
test('a pin dropped while the map is gliding lands where it was sent', async () => {
  const {page, close} = await open(URL0, 'phone'); await ready(page); await page.evaluate(() => { localStorage.setItem('geo.seen.pinpoint', 'true'); location.hash = 'pinpoint/p1'; }); await page.waitForFunction(() => geo.round); await page.waitForTimeout(200);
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
test('a file that never arrives leaves a way to try again', async () => {
  const {page, close} = await open('about:blank', 'test'); await page.route('**/kit.js', r => r.abort()); await page.goto(URL0);
  await page.waitForFunction(() => /did not load/.test(document.querySelector('#loading')?.textContent)); assert.equal(await page.locator('#loading button').count(), 1); await close();
});
test('the Home Screen files exist and the offline list is complete', async () => {
  const site = new URL('../site/', import.meta.url), sw = await readFile(new URL('sw.js', site), 'utf8'), html = await readFile(new URL('index.html', site), 'utf8');
  for (const f of (await readdir(site)).filter(f => /\.(js|css|json)$/.test(f) && f !== 'sw.js')) assert.ok(sw.includes(`'${f}'`), `${f} is missing from sw.js`);
  for (const {src} of JSON.parse(await readFile(new URL('manifest.webmanifest', site))).icons) await readFile(new URL(src, site));
  assert.match(html, /apple-touch-icon/);
});
