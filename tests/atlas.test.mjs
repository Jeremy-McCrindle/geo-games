import test from 'node:test';
import assert from 'node:assert/strict';
import {add, totals, milestones, mark, join, clean} from '../site/atlas.js';
import {network} from '../site/routes.js';
import {player, wait} from './helper.mjs';

const fresh = () => ({c: {}, m: {}}), after = n => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);

test('a country takes a week and then a month to know by heart, however much you play', () => {
  const a = fresh(); assert.deepEqual(add(a, ['FRA', 'FRA'], after(0)), [['FRA'], [], []]);
  for (let i = 0; i < 7; i++) assert.deepEqual(add(a, ['FRA'], after(i)).flat(), []);
  assert.deepEqual(add(a, ['FRA'], after(7)), [[], ['FRA'], []]); assert.deepEqual(add(a, ['FRA'], after(36)).flat(), []); assert.deepEqual(add(a, ['FRA'], after(37)), [[], [], ['FRA']]);
  assert.deepEqual(add(a, ['FRA'], after(400)).flat(), []); assert.deepEqual(totals(a), [1, 1, 1]);
  const b = fresh(); add(b, ['PER'], after(50)); assert.deepEqual(add(b, ['PER'], after(0)).flat(), [], 'a clock put back earns nothing');
});
test('milestones are marked once, stay, and count a continent only when it is whole', () => {
  const list = Array.from({length: 12}, (_, i) => ({id: 'C' + i, cont: i < 3 ? 'Oceania' : 'Asia'})), a = fresh(), look = () => mark(a, milestones(a, list, {quiz: {title: 'Capitals', text: '7 of 7', done: false}}), after(1)).map(m => m.key);
  add(a, ['C0', 'C1'], after(0)); assert.deepEqual(look(), []); add(a, ['C2'], after(0)); assert.deepEqual(look(), ['allOceania']); assert.deepEqual(look(), []);
  add(a, list.map(c => c.id), after(0)); assert.deepEqual(look().sort(), ['allAsia', 'found10', 'foundall']);
});
test('two maps join the same way round either way, and damage or forgery is left out', () => {
  const a = {c: {FRA: [2, after(9)], PER: [1, after(3)]}, m: {found10: after(5)}}, b = {c: {FRA: [1, after(1)], PER: [1, after(2)], FJI: [3, after(60)]}, m: {found10: after(4)}}, sort = x => [Object.entries(x.c).sort(), x.m];
  const both = join(a, b); assert.deepEqual(both, {c: {FRA: [2, after(9)], PER: [1, after(2)], FJI: [3, after(60)]}, m: {found10: after(4)}}); assert.deepEqual(sort(join(b, a)), sort(both)); assert.deepEqual(join(both, b), both);
  assert.deepEqual(clean({c: {FRA: [2, after(1)], XXX: [1, after(1)], PER: [9, after(1)], FJI: [1, '2099-01-01'], CHL: 'x', __proto__: [1, after(1)]}, m: {found10: after(1), '<b>': after(1), foundall: 5}}, new Set(['FRA', 'PER', 'FJI', 'CHL']), after(5)), {c: {FRA: [2, after(1)], FJI: [1, after(5)]}, m: {found10: after(1)}}, 'a day still to come is put right, or it would hold the country back');
  for (const bad of [null, 5, 'x', [], {c: 4, m: null}]) assert.deepEqual(clean(bad, new Set()), fresh());
});
test('a daily round ends on its answer, says what it added, and leads to the next game', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go(''); assert.ok(!await p.page.isVisible('#atlas'), 'nothing to show yet');
  await p.go('#countries'); await p.guess('Fiji'); await p.win(); const {answer} = await p.state(); await wait(700); assert.ok(!await p.page.isVisible('#panel'), 'nothing covers the answer');
  assert.match(await p.page.textContent('.gain'), new RegExp(`New on your map: ${answer}`)); assert.match(await p.page.textContent('.gain'), /1 of 193/); assert.equal(await p.page.textContent('#done .pill'), 'Next: Routes');
  await p.page.locator('.gain').tap(); assert.equal(await p.title(), 'Your map'); assert.match(await p.page.textContent('#panel-body'), new RegExp(answer)); await p.page.locator('#panel .close').tap();
  await p.page.locator('#done .pill').first().tap(); await p.page.waitForFunction(() => location.hash === '#routes' && geo.round); await p.go(''); assert.match(await p.page.textContent('#atlas'), /1 of 193/);
  await p.go('#countries'); assert.match(await p.page.textContent('.gain'), new RegExp(answer), 'the same ending on opening it again'); await p.go('#countries/abc'); await p.win(); await wait(100); assert.equal(await p.page.textContent('#done .pill'), 'Play another');
});
test('a lost or given-up round adds nothing, and Capitals adds only what was right', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#flags'); for (const x of ['Fiji', 'Cuba', 'Malta', 'Iceland', 'Tonga', 'Samoa']) await p.guess(x); assert.equal((await p.state()).over, 'lost'); assert.equal(await p.page.locator('.gain').count(), 0);
  await p.go('#quiz'); const caps = await p.page.evaluate(() => geo.round.answer.places.map(c => c.cap[0]));
  for (let i = 0; i < 7; i++) { if (i < 2) await p.guess(caps[i]); else await p.page.locator('#giveup').tap(); await p.page.waitForFunction(() => document.querySelector('#drop').getAttribute('aria-disabled') !== 'true'); await p.page.locator('#drop').tap(); }
  assert.match(await p.page.textContent('.gain'), /2 of 193/); assert.equal(await p.page.locator('#rows button').count(), 7);
  const before = await p.page.evaluate(() => geo.view.lon); await p.page.locator('#rows button').last().tap(); await wait(500); assert.notEqual(await p.page.evaluate(() => geo.view.lon), before, 'a row turns the globe to its place');
});
test('every one of the 193 countries can come up, and past daily wins are on the map from the start', async () => {
  const p = await player({date: '2027-03-01T12:00'});
  assert.equal(await p.page.evaluate(() => new Set(['countries', 'flags', 'quiz', 'population'].flatMap(n => geo.poolFor(n, 'aaaaaa-faensox').map(c => c.id))).size), 193);
  const answer = await p.page.evaluate(() => { localStorage.removeItem('geo.atlas'); localStorage.setItem('geo.log', JSON.stringify({countries: {'2027-02-01': 4, '2027-02-02': -1}})); return geo.todays('countries', '2027-02-01').name; });
  await p.go(''); assert.match(await p.page.textContent('#atlas'), /1 of 193/); await p.page.locator('#atlas').tap(); assert.match(await p.page.textContent('#panel-body'), new RegExp(answer));
});
test('the map moves with the progress link, and an older link still works', async () => {
  const phone = await player({date: '2027-03-01T12:00'}); await phone.go('#countries/abc'); await phone.win(); const {answer} = await phone.state();
  await phone.page.locator('#open-settings').tap(); await phone.page.getByRole('button', {name: 'Copy your progress to another device'}).tap(); await phone.page.evaluate(() => { navigator.share = d => { window.moved = d.url; return Promise.resolve(); }; });
  await phone.page.waitForSelector('#panel .numbered'); await phone.page.locator('#panel button', {hasText: 'Send'}).tap(); const link = await phone.page.evaluate(() => moved.split('#')[1]);
  const pad = await player({date: '2027-03-02T12:00'}); await pad.go('#' + link); assert.equal(await pad.title(), 'Is this your progress?'); assert.match(await pad.page.textContent('#panel-body'), /progress on its map/);
  await pad.page.locator('#panel .pill', {hasText: 'Yes'}).tap(); await pad.go(''); await pad.page.locator('#atlas').tap(); assert.match(await pad.page.textContent('#panel-body'), new RegExp(answer)); await pad.go('#' + link); assert.equal(await pad.title(), 'Already up to date');
  const old = await pad.page.evaluate(async () => (await import('./progress.js')).pack({id: 'old', name: '', log: {flags: {'2027-02-20': 3}}, today: {}})); await pad.go('#move/' + old); await pad.page.locator('#panel .pill', {hasText: 'Yes'}).tap(); await pad.go(''); assert.match(await pad.page.textContent('#atlas'), /2 of 193/);
});
test('Routes adds the countries on the way, and none beside it', async () => {
  const toy = Object.entries({A: 'BX', B: 'ACX', C: 'BD', D: 'C', X: 'AB'}).map(([id, nb]) => ({id, nb: [...nb]})), at = id => toy.find(c => c.id === id);
  assert.deepEqual(network(toy).used(['X', 'C', 'B'].map(at), {from: at('A'), to: at('D')}).map(c => c.id), ['C', 'B']);
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#routes/d0'); const ends = await p.page.evaluate(() => geo.round.answer.name); assert.equal(ends, 'Cambodia to Ukraine');
  for (const x of ['Laos', 'China', 'Afghanistan', 'Iran', 'Turkey', 'Bulgaria', 'Romania']) await p.guess(x); assert.equal((await p.state()).over, 'won');
  assert.deepEqual(await p.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('geo.atlas')).c).sort()), ['AFG', 'BGR', 'CHN', 'IRN', 'LAO', 'ROU', 'TUR']);
});
test('yesterday’s round finished late still leads to today’s, and a clock set wrong or a damaged map is mended', async () => {
  const p = await player({date: '2027-01-05T23:55'}); await p.go('#countries'); await p.guess('Fiji'); await p.at('2027-01-06T00:05');
  await p.page.evaluate(() => { for (const n of ['routes', 'neighbours', 'pinpoint', 'quiz', 'population', 'flags', 'landmarks']) localStorage.setItem('geo.day.' + n, JSON.stringify({day: '2027-01-06', guesses: [1], over: 'won', n: 1})); });
  await p.go('#countries/2027-01-05'); await p.win(); assert.equal(await p.page.textContent('#done .pill'), 'Next: Hot and cold'); await p.page.locator('#done .pill').first().tap(); await p.page.waitForFunction(() => window.geo?.round?.seed === '2027-01-06');
  await p.page.evaluate(() => localStorage.setItem('geo.atlas', '{"c":{"PER":[1,"2028-06-01"]},"m":{}}')); await p.go(''); assert.deepEqual(await p.page.evaluate(() => JSON.parse(localStorage.getItem('geo.atlas')).c.PER), [1, '2027-01-06']);
  await p.page.evaluate(() => localStorage.setItem('geo.atlas', '5')); await p.go(''); assert.match(await p.page.textContent('#atlas'), /2 of 193/, 'made again from past wins');
});
