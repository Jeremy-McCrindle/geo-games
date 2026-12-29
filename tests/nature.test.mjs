import test from 'node:test';
import assert from 'node:assert/strict';
import {NATURE} from '../site/nature.js';
import {player, wait} from './helper.mjs';

const next = async p => { await p.page.waitForFunction(() => document.querySelector('#drop').getAttribute('aria-disabled') !== 'true'); await p.page.locator('#drop').tap(); };
/** What is being asked, with a country that is right and one that is wrong. */
const asks = p => p.page.evaluate(() => { const l = geo.round.answer.places[geo.round.guesses.length], name = x => geo.W.byId.get(x).name; return {wild: !!l.line, name: l.short ?? l.name, good: name(l.ids[0]), bad: geo.W.countries.find(c => ![...l.ids, ...l.also ?? []].includes(c.id)).name}; });
test('every river and range has countries, a fact, a middle in or beside one of them, and a name that gives none away', async () => {
  const p = await player(), r = await p.page.evaluate(() => geo.wild.map(f => { const ids = [...f.ids, ...f.also]; return {id: f.id, all: ids.every(x => geo.W.byId.has(x)), twice: new Set(ids).size !== ids.length, zoom: f.zoom, told: f.ids.some(x => f.name.includes(geo.W.byId.get(x).name) || f.id === x), near: Math.min(...ids.map(x => { const s = geo.W.byId.get(x).shape; if (d3.geoContains(s, f.middle)) return 0; let m = 9; d3.geoStream(s, {point(a, b) { m = Math.min(m, d3.geoDistance([a, b], f.middle)); }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {}, sphere() {}}); return m * 6371; }))}; }));
  assert.equal(r.length, NATURE.length); assert.equal(new Set(r.map(x => x.id)).size, r.length); for (const x of r) assert.ok(x.all && !x.twice && !x.told && x.zoom >= 1 && x.near < 60, JSON.stringify(x));
  for (const f of NATURE) { assert.ok(f.ids.length && f.fact.endsWith('.') && f.fact.length < 150 && f.line.length, f.id); assert.ok(!f.ids.includes('ISR') && !f.ids.includes('PSE')); assert.ok(!['congo', 'niger', 'senegal-river', 'ethiopian'].includes(f.id)); }
});
test('three years of daily Landmarks: five photos, a river and a range, no country twice, and nothing Pinpoint or Neighbours asks that day', async () => {
  const p = await player(), r = await p.page.evaluate(() => { const bad = [], before = {}, seen = new Set(); let soon = 0; for (let i = 0; i < 1095; i++) { const d = new Date(Date.UTC(2026, 11, 31 + i)).toISOString().slice(0, 10), all = geo.sevenToday(d), wild = all.filter(l => l.line), ids = all.flatMap(l => [...l.ids, ...l.also ?? []]), hidden = [...geo.GAMES.pinpoint.puzzle(d, true).places.map(c => c.id), geo.todays('neighbours', d).id];
    if (all.length !== 7 || wild.map(f => f.kind).sort().join('') !== 'mr' || all[0].line || new Set(ids).size !== ids.length || wild.some(f => f.ids.some(x => hidden.includes(x)) || all.some(l => !l.line && f.fact.includes(l.name)))) bad.push(d); all.forEach(l => { seen.add(l.id); if (i - before[l.id] < (l.line ? 11 : 4)) soon++; before[l.id] = i; }); } return {bad, soon, seen: seen.size}; });
  assert.deepEqual(r.bad, []); assert.equal(r.soon, 0, 'no river or range within ten days, no photo within three'); assert.ok(r.seen > 165, `${r.seen} different ones`);
});
test('a day before the change, and a link from before it, still ask what they did', async () => {
  const p = await player(); assert.deepEqual(await p.page.evaluate(() => ['2026-12-28', '2026-12-29', '2026-12-30'].map(d => geo.sevenToday(d).some(l => l.line))), [false, false, false]);
  assert.deepEqual(await p.page.evaluate(() => ['abc', 'abcdef-50', 'abcdef-50n', 'abcdef-50b'].map(s => geo.GAMES.landmarks.puzzle(s, false).places.some(l => l.line))), [false, false, false, false]);
  assert.ok(await p.page.evaluate(() => ['abcdef-50w', 'abcdef-100a'].every(s => geo.poolFor('landmarks', s).some(l => l.line) && geo.poolFor('landmarks', s).some(l => !l.line))));
  await p.go('#nature'); assert.equal(await p.title(), 'That game has gone'); assert.match(await p.page.textContent('#panel-body'), /Landmarks has taken its place/);
});
test('a daily round goes from photo to globe and back, survives a reload, and names what it drew at the end', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#landmarks'); let wilds = 0;
  for (let i = 0; i < 7; i++) {
    const q = await asks(p), {say} = await p.state(); assert.ok(say.startsWith(`${i + 1} of 7: `) && say.includes(q.name), say); assert.equal(await p.page.isVisible('#photo'), !q.wild); assert.equal(await p.page.isVisible('#canvas'), q.wild); assert.ok(await p.page.isVisible('#form')); if (q.wild) { wilds++; assert.match(say, /Name a country (that|with part of)/); }
    await p.guess(i === 2 ? q.bad : q.good); assert.match((await p.state()).say, i === 2 ? /^Wrong, it is in / : /^Right, /); assert.ok(await p.page.isVisible('#canvas')); if (q.wild) assert.match(await p.page.textContent('#note'), /^Countr(y|ies): .*\.$/);
    if (i === 3) { await p.go('#landmarks'); assert.match((await p.state()).say, /^5 of 7/); } else await next(p);
  }
  assert.equal(wilds, 2); assert.equal(await p.result(), '6 of 7 right'); assert.equal(await p.page.locator('#rows button').count(), 7); for (const i of [2, 5]) { await p.page.locator('#rows button').nth(i).tap(); await wait(100); } await p.go('#landmarks'); assert.equal(await p.result(), '6 of 7 right');
});
test('made by nature: any country it is in counts, one that only some sources count is shown too, and not knowing is not wrong', async () => {
  const p = await player(), seed = await p.page.evaluate(() => { for (let i = 0; ; i++) { const s = String(i).padStart(6, 'a') + '-25w'; if (geo.GAMES.landmarks.puzzle(s, false).places[0].id === 'nile') return s; } });
  await p.go('#landmarks/' + seed); if (await p.page.isVisible('#panel')) await p.page.keyboard.press('Escape'); await p.guess('Tanzania'); assert.equal((await p.state()).say, 'Right, Tanzania'); assert.match(await p.page.textContent('#note'), /^Countries: Egypt.* and Tanzania\. /); assert.deepEqual(await p.page.evaluate(() => geo.round.guesses), ['TZA']); await next(p); await p.page.locator('#giveup').tap(); assert.match((await p.state()).say, /^It is in /);
});
test('all of a river or range is in sight after the answer, and nearly every country it shows can be named on the globe', async () => {
  const p = await player(); let named = 0, lands = 0, n = 0; for (const seed of ['aaaaa1-50w', 'aaaaa2-50w', 'aaaaa3-100w']) {
    await p.go('#landmarks/' + seed); if (await p.page.isVisible('#panel')) await p.page.keyboard.press('Escape');
    for (let i = 0; i < 7; i++) { const q = await asks(p); await p.guess(q.good); if (q.wild) { n++; await wait(260); const r = await p.page.evaluate(() => { const {view, round, W} = geo, f = round.answer.places[round.guesses.length - 1], reach = Math.asin(1 / view.k) + .03, all = f.lines.flat(); return {off: all.filter(x => d3.geoDistance(x, [view.lon, view.lat]) > reach).length / all.length, good: (round.spots?.list ?? []).filter(([c, at]) => d3.geoContains(W.close.shape(c), at)).length, ids: f.ids.length}; }); assert.ok(r.off < .02, `${q.name}: ${r.off}`); lands += r.ids; named += r.good; } await next(p); } }
  assert.ok(n > 5 && named / lands > .85, `${named} of ${lands}, in ${n}`);
});
test('the next photo is fetched while a globe question is on screen', async () => {
  const p = await player(), asked = []; await p.page.route('**/landmarks/*.webp', r => { asked.push(r.request().url()); return r.continue(); });
  const [seed, next] = await p.page.evaluate(() => { for (let i = 0; ; i++) { const s = String(i).padStart(6, 'b') + '-50a', a = geo.GAMES.landmarks.puzzle(s, false).places; if (a[0].line) return [s, a.find(l => !l.line).id]; } });
  await p.go('#landmarks/' + seed); for (let i = 0; i < 40 && !asked.length; i++) await wait(50); assert.ok(asked[0]?.includes(`/${next}.webp`), asked.join());
});
