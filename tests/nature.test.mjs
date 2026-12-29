import test from 'node:test';
import assert from 'node:assert/strict';
import {NATURE} from '../site/nature.js';
import {player, wait} from './helper.mjs';

const next = async p => { await p.page.waitForFunction(() => document.querySelector('#drop').getAttribute('aria-disabled') !== 'true'); await p.page.locator('#drop').tap(); };
/** Answers the question on screen, rightly or not, and gives what was asked. */
async function answer(p, well) {
  const q = await p.page.evaluate(() => { const i = geo.round.guesses.length, f = geo.round.answer.places[i]; return {pin: geo.round.answer.pin[i], mid: f.middle, name: f.name, country: geo.W.byId.get(f.ids[0]).name, other: geo.W.countries.find(c => ![...f.ids, ...f.also].includes(c.id)).name}; });
  if (q.pin) { await p.page.evaluate(([x, y]) => { geo.view.lon = x; geo.view.lat = y; geo.view.dirty = true; }, well ? q.mid : [q.mid[0] + 60, -q.mid[1] / 2]); await next(p); } else await p.guess(well ? q.country : q.other);
  return q;
}
test('every river and range has countries, a fact, a course on the map, and a middle in or beside one of its countries', async () => {
  const p = await player(), r = await p.page.evaluate(() => geo.wild('').map(f => { const ids = [...f.ids, ...f.also]; return {id: f.id, all: ids.every(x => geo.W.byId.has(x)), twice: new Set(ids).size !== ids.length, zoom: f.zoom, on: f.reach(f.middle).km, near: Math.min(...ids.map(x => { const s = geo.W.byId.get(x).shape; if (d3.geoContains(s, f.middle)) return 0; let m = 9; d3.geoStream(s, {point(a, b) { m = Math.min(m, d3.geoDistance([a, b], f.middle)); }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {}, sphere() {}}); return m * 6371; }))}; }));
  assert.equal(r.length, NATURE.length); assert.equal(new Set(r.map(x => x.id)).size, r.length); for (const x of r) assert.ok(x.all && !x.twice && x.zoom >= 1 && x.on === 0 && x.near < 60, JSON.stringify(x));
  for (const f of NATURE) { assert.ok(f.ids.length && f.fact.endsWith('.') && f.fact.length < 150 && f.line.length, f.id); assert.ok(!f.ids.includes('ISR') && !f.ids.includes('PSE')); }
});
test('a year of daily rounds: rivers and ranges, both kinds of question, nothing twice, and nothing Pinpoint asks that day', async () => {
  const p = await player(), r = await p.page.evaluate(() => { const bad = [], pins = [0, 0], before = {}; let soon = 0; for (let i = 0; i < 365; i++) { const d = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), a = geo.GAMES.nature.puzzle(d, true), asks = [...geo.GAMES.pinpoint.puzzle(d, true).places.map(c => c.id), geo.todays('neighbours', d).id], sights = geo.GAMES.landmarks.puzzle(d, true).places.map(l => l.name), k = a.places.map(f => f.kind).join('');
    if (a.places.length !== 5 || new Set(a.places).size !== 5 || !/r/.test(k) || !/m/.test(k) || a.places.some(f => f.ids.some(x => asks.includes(x)) || sights.some(t => f.fact.includes(t))) || a.places.some((f, i) => !a.pin[i] && f.ids.some(x => f.name.includes(geo.W.byId.get(x).name))) || a.places.filter(f => f.ids.includes('RUS')).length > 1) bad.push(d); a.places.forEach(f => { if (i - before[f.id] < 4) soon++; before[f.id] = i; }); pins[+a.pin[0]]++; } return {bad, pins, soon, asked: Object.keys(before).length}; });
  assert.deepEqual(r.bad, []); assert.ok(Math.min(...r.pins) > 120, `${r.pins}`); assert.ok(r.soon < 60, `${r.soon} come back within three days`); assert.ok(r.asked >= 70, `${r.asked} different ones in a year`);
});
test('a round: right answers score 100, wrong ones nothing, each shows its countries, and it is kept on reload', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.page.evaluate(() => localStorage.setItem('geo.seen.nature', 'true')); await p.go(''); assert.doesNotMatch(await p.page.textContent('#home'), /Rivers/, 'not on the home page yet');
  await p.go('#nature'); for (let i = 0; i < 5; i++) {
    assert.match((await p.state()).say, new RegExp(`^${i + 1} of 5: `)); const pin = await p.page.evaluate(() => geo.round.answer.pin[geo.round.guesses.length]); assert.equal(await p.page.isVisible('#form'), !pin); assert.equal(await p.page.isVisible('#drop'), pin);
    const q = await answer(p, i !== 1), {say} = await p.state(); assert.match(say, i === 1 ? /^Wrong|km away/ : /^Right|right on it, 100 points/); assert.match(await p.page.textContent('#note'), /^Countr(y|ies): /);
    if (i === 2) { await p.go('#nature'); assert.match((await p.state()).say, /^4 of 5/); } else await next(p);
  }
  assert.match(await p.result(), /^4\d\d of 500 points/); assert.equal(await p.page.locator('#rows button').count(), 5); await p.page.locator('#rows button').last().tap(); await p.go('#nature'); assert.match(await p.result(), /^4\d\d of 500/);
});
test('not knowing is not wrong, and only a country you named goes on your map', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#nature/abcdef-25r'); await p.page.keyboard.press('Escape'); const kinds = await p.page.evaluate(() => geo.round.answer.places.map(f => f.kind).join('')); assert.equal(kinds, 'rrrrr'); let named = 0, skipped = false;
  for (let i = 0; i < 5; i++) { if (await p.page.isVisible('#giveup') && !skipped) { skipped = true; await p.page.locator('#giveup').tap(); assert.match((await p.state()).say, /^It is in /); } else if (!(await answer(p, true)).pin) named++; await next(p); }
  const found = await p.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('geo.atlas')).c).length); assert.ok(found <= named && (named === 0 || found > 0), `${found} of ${named}`);
});
test('its options, and a challenge between friends', async () => {
  const p = await player(); await p.page.evaluate(() => { localStorage.setItem('geo.seen.nature', 'true'); localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'); }); await p.go('#nature/abcdef-50'); for (let i = 0; i < 5; i++) { await answer(p, true); await next(p); }
  await p.page.locator('#done button', {hasText: 'Challenge'}).tap(); const kim = await player(); await kim.go('#' + await p.link()); assert.equal(await kim.title(), 'Sam challenged you'); assert.match(await kim.page.textContent('#panel-body'), /the 50 best known.*Sam: 500 of 500 points/s);
  await p.page.locator('#done .link', {hasText: 'Change options'}).tap(); assert.deepEqual(await p.page.locator('.seg.three label').allTextContents(), ['Both', 'Rivers', 'Mountains']); await p.page.locator('#panel label', {hasText: 'Mountains'}).tap(); await p.page.locator('.steps label').first().tap(); await p.page.locator('#panel .pill').tap(); await p.page.waitForFunction(() => /-25m$/.test(location.hash) && geo.round.answer.places.every(f => f.kind === 'm'));
  for (const odd of ['abcdef-50n', 'abcdef-999', 'abcdef-00m', 'abc']) assert.equal(await p.page.evaluate(s => new Set(geo.GAMES.nature.puzzle(s, false).places).size, odd), 5, odd);
});
test('the lines hold one river each, and a pin on another river does not count', async () => {
  const p = await player(), km = await p.page.evaluate(() => Object.fromEntries([['parana', [-56, -16.2]], ['parana', [-57.6, -25.3]], ['parana', [-54.6, -25.5]], ['parana', [-60.6, -32.9]], ['columbia', [-116.2, 43.6]], ['columbia', [-119.3, 46]], ['columbia', [-120.2, 47.5]], ['euphrates', [39, 35.9]]].map(([id, at]) => [`${id} ${at}`, Math.round(geo.wild('').find(f => f.id === id).reach(at).km)])));
  assert.ok(km['parana -56,-16.2'] > 300 && km['parana -57.6,-25.3'] > 100 && km['columbia -116.2,43.6'] > 200, JSON.stringify(km)); for (const k of ['parana -54.6,-25.5', 'parana -60.6,-32.9', 'columbia -119.3,46', 'columbia -120.2,47.5', 'euphrates 39,35.9']) assert.ok(km[k] < 50, `${k}: ${km[k]}`);
});
test('all of a feature is in sight after a pin, and every country it shows can be named on the globe', async () => {
  const p = await player(); let named = 0, lands = 0; for (const seed of ['aaaaa1-50', 'aaaaa2-50', 'aaaaa3-75r', 'aaaaa4-25m']) {
    await p.go('#nature/' + seed); if (await p.page.isVisible('#panel')) await p.page.keyboard.press('Escape');
    for (let i = 0; i < 5; i++) { const q = await answer(p, true); await wait(260); const r = await p.page.evaluate(() => { const {view, round, W} = geo, f = round.answer.places[round.guesses.length - 1], reach = Math.asin(1 / view.k) + .03, off = f.lines.flat().filter(x => d3.geoDistance(x, [view.lon, view.lat]) > reach).length / f.lines.flat().length; return {off, zoom: view.k, spots: (round.spots?.list ?? []).map(([c, at]) => [c.id, d3.geoContains(W.close.shape(c), at)]), ids: f.ids.length}; });
      if (q.pin) assert.ok(r.off < .02, `${q.name}: ${r.off}`); lands += r.ids; named += r.spots.filter(([, ok]) => ok).length; await next(p); } }
  assert.ok(named / lands > .85, `${named} of ${lands}`);
});
test('a saved answer of the wrong kind is dropped, and the game stays out of sight elsewhere', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.page.evaluate(() => { localStorage.setItem('geo.seen.nature', 'true'); const a = geo.GAMES.nature.puzzle('2027-03-01', true); localStorage.setItem('geo.day.nature', JSON.stringify({day: '2027-03-01', guesses: a.pin.map(x => x ? 'PER' : [1, 1]), over: 'won', n: 300})); });
  await p.go('#nature'); assert.match((await p.state()).say, /^1 of 5/); await p.page.evaluate(() => localStorage.clear()); await p.go('#countries/abc'); if (await p.page.isVisible('#panel')) await p.page.keyboard.press('Escape'); await p.win(); await p.page.locator('.gain').tap(); assert.doesNotMatch(await p.page.textContent('#panel-body'), /Rivers/);
});
