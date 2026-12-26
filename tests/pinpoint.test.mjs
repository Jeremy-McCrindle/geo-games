import test from 'node:test';
import assert from 'node:assert/strict';
import {player} from './helper.mjs';

const aim = (p, where) => p.page.evaluate(w => { const i = geo.round.guesses.length, c = geo.round.answer.places[i]; [geo.view.lon, geo.view.lat] = w === 'city' ? [c.cap[1], c.cap[2]] : w === 'inside' ? c.center : w; }, where);
const drop = p => p.page.locator('#drop').tap();
const stats = (p, n) => p.page.evaluate(n => JSON.parse(localStorage.getItem('geo.stats.' + n)), n);

test('distances and points', async () => {
  const p = await player();
  const r = await p.page.evaluate(async () => {
    const {toCountry, toCity, points} = await import('./pinpoint.js'), c = i => geo.W.byId.get(i);
    return {inside: toCountry([2, 47], c('FRA')).km, dover: toCountry([1.3, 51.13], c('FRA')).km, lesotho: toCountry([27.6, -29.45], c('ZAF')).km, seam: toCountry([-179, 75], c('RUS')).km, paris: toCity([-0.13, 51.5], c('FRA')).km, pts: [0, 30, 500, 1000, 4500, 20000].map(points)};
  });
  assert.equal(r.inside, 0); assert.ok(r.dover > 25 && r.dover < 45, r.dover); assert.ok(r.lesotho < 60, r.lesotho); assert.ok(r.seam < 600, r.seam); assert.ok(Math.abs(r.paris - 343) < 8, r.paris);
  assert.deepEqual(r.pts, [100, 100, 79, 62, 11, 0]);
});
test('five perfect pins score 500, survive a reload, and leave the other kind alone', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#pinpoint');
  assert.match((await p.state()).say, /^1 of 5: /);
  assert.equal(new Set(await p.page.evaluate(() => geo.round.answer.places.map(c => c.cont))).size, 5);
  await aim(p, 'inside'); await drop(p); assert.match((await p.state()).say, /100 points/);
  await p.go('#pinpoint'); assert.match((await p.state()).say, /^2 of 5: /);
  for (let i = 1; i < 5; i++) { await aim(p, 'inside'); await drop(p); if (i < 4) await drop(p); }
  assert.equal((await stats(p, 'pinpoint')).played, 1, 'the last pin settles the day before the score is shown');
  assert.equal(await p.page.textContent('#drop'), 'See your score'); await drop(p);
  assert.equal(await p.title(), '500 of 500 points'); assert.deepEqual([(await stats(p, 'pinpoint')).streak, (await stats(p, 'pinpoint')).dist], [1, {500: 1}]);
  await p.page.locator('#panel .close').tap(); await p.page.locator('#modes a', {hasText: 'Capitals'}).tap(); await p.page.waitForFunction(() => geo.round && !geo.round.over);
  assert.match((await p.state()).say, /^1 of 5: .+, /); assert.equal(await stats(p, 'pinpoint-capitals'), null);
  await aim(p, 'city'); await drop(p); assert.match((await p.state()).say, /100 points/);
});
test('tapping jumps to a spot and dragging does not drop', async () => {
  const p = await player(); await p.go('#pinpoint/p1');
  const box = await p.page.locator('#canvas').boundingBox(), before = await p.page.evaluate(() => geo.view.lon);
  await p.page.touchscreen.tap(box.x + box.width / 2 + 60, box.y + box.height / 2); await p.page.waitForFunction(b => geo.view.lon > b + 10, before);
  assert.equal((await p.state()).n, 0);
  await p.page.evaluate(() => { document.querySelector('#drop').click(); document.querySelector('#drop').click(); });
  assert.match((await p.state()).say, /points/, 'a double tap does not skip the result'); assert.equal((await p.state()).n, 1);
  const seed = await p.page.evaluate(() => geo.round.seed); await p.page.locator('#modes a').first().tap(); assert.equal(await p.page.evaluate(() => geo.round.seed), seed);
  await p.page.locator('#modes a').last().tap(); await p.page.waitForFunction(() => location.hash.startsWith('#pinpoint-capitals/')); await p.page.locator('#modes a').first().tap();
  await p.page.waitForFunction(s => geo.round.seed === s, seed); assert.equal((await p.state()).n, 1, 'the unlimited round is still there');
});
test('the two kinds never share a country on a day', async () => {
  const p = await player();
  assert.equal(await p.page.evaluate(() => { let same = 0; for (let i = 0; i < 400; i++) { const d = new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10), of = n => geo.GAMES[n].puzzle(d, true).places.map(c => c.id), a = of('pinpoint'); same += of('pinpoint-capitals').filter(x => a.includes(x)).length; } return same; }), 0);
});
test('a challenge is won by the higher score', async () => {
  const name = n => `{"theme":"auto","units":"km","contrast":"normal","name":"${n}"}`, [sam, kim] = await Promise.all([player(), player()]);
  await sam.page.evaluate(x => localStorage.setItem('geo.prefs', x), name('Sam'));
  await sam.go('#pinpoint-capitals/p2'); for (let i = 0; i < 5; i++) { await aim(sam, i ? 'city' : [0, -80]); await drop(sam); await drop(sam); }
  await sam.page.locator('#done button', {hasText: 'Challenge'}).tap();
  await kim.go('#' + await sam.link()); assert.match(await kim.page.textContent('#panel-body'), /Sam: 4\d\d of 500 points/); await kim.page.locator('#panel .pill').tap();
  for (let i = 0; i < 5; i++) { await aim(kim, 'city'); await drop(kim); await drop(kim); }
  assert.equal(await kim.title(), 'You win'); assert.match(await kim.page.innerText('.scores'), /You[\s\S]*500[\s\S]*Sam[\s\S]*4\d\d/);
});
