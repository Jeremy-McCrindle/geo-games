import test from 'node:test';
import assert from 'node:assert/strict';
import {summary, combine, pack, unpack} from '../site/progress.js';
import {player, ready} from './helper.mjs';

test('statistics from days: streaks, losses, gaps and month ends', () => {
  assert.deepEqual(summary({'2027-01-31': 3, '2027-02-01': 4, '2027-02-02': 3}), {played: 3, won: 3, streak: 3, best: 3, last: '2027-02-02', dist: {3: 2, 4: 1}});
  const s = summary({'2027-03-05': 2, '2027-03-01': 1, '2027-03-02': 1, '2027-03-03': -1, '2027-03-04': 0}); assert.deepEqual([s.played, s.won, s.streak, s.best], [5, 4, 2, 2]);
  assert.equal(summary({'2027-03-01': 1, '2027-03-02': -1}).streak, 0); assert.equal(summary().played, 0);
});
test('joining two histories fills gaps, keeps your own result, and changes nothing the second time', () => {
  const a = {flags: {'2027-01-01': 2, '2027-01-03': 5}}, b = {flags: {'2027-01-02': 4, '2027-01-03': 1}, quiz: {'2027-01-02': 7}}, once = combine(a, b);
  assert.equal(once.added, 2); assert.equal(once.log.flags['2027-01-03'], 5); assert.equal(summary(once.log.flags).streak, 3); assert.equal(combine(once.log, b).added, 0); assert.equal(Object.keys(a.flags).length, 2);
});
test('two years of every game fit in a link, and damaged or forged ones are refused or cleaned', async () => {
  const names = ['countries', 'shapes', 'flags', 'routes', 'higher', 'pinpoint', 'capitals', 'clues', 'quiz', 'pinpoint-capitals'], log = {};
  for (const n of names) { log[n] = {}; for (let i = 0; i < 730; i++) log[n][new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)] = (i * 7 + n.length) % 9; }
  const code = await pack({id: 'abc', name: 'Zoë', log, today: {}}), back = await unpack(code, names, '2030-01-01');
  assert.deepEqual(back.log, log); assert.equal(back.name, 'Zoë'); assert.ok(code.length < 60000, `${code.length} characters`);
  for (const bad of ['', '%%%', 'abc', code.slice(0, -40)]) assert.equal(await unpack(bad, names, '2030-01-01'), null);
  const odd = await unpack(await pack({id: '<b>', name: 5, log: {flags: {'2027-99-99': 1, '2031-01-01': 1, '2027-01-01': 1e9, '2027-01-02': '3', '2027-01-03': 3}, other: {'2027-01-01': 1}, __proto__: null}, today: {flags: {day: 'x'}}}), names, '2030-01-01');
  assert.deepEqual(odd, {id: null, name: '', log: {flags: {'2027-01-03': 3}}, today: {}});
});
test('streaks move to a new device, and playing on both joins up', async () => {
  const phone = await player({date: '2027-01-01T12:00'}); await phone.page.evaluate(() => { localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'); });
  await phone.go('#countries'); await phone.win(); await phone.at('2027-01-02T12:00'); await phone.go('#countries'); await phone.guess('Fiji'); await phone.win(); assert.equal((await phone.stats()).streak, 2);
  const take = async p => { await p.page.locator('#open-settings').tap(); await p.page.getByRole('button', {name: 'Move your streaks to another device'}).tap(); await p.page.locator('#panel button', {hasText: 'Send'}).waitFor();
    await p.page.evaluate(() => { navigator.share = d => { window.moved = d.url; return Promise.resolve(); }; }); await p.page.locator('#panel button', {hasText: 'Send'}).tap(); return p.page.evaluate(() => moved.split('#')[1]); };
  await phone.go(''); const link = await take(phone);
  const app = await player({date: '2027-01-02T20:00'}); await app.page.locator('#paste').tap(); await app.page.fill('#panel input', 'x https://a.test/#' + link); await app.page.locator('#panel .pill').tap();
  await app.page.waitForFunction(() => document.querySelector('#panel-title').textContent === 'Add your progress?'); assert.equal(await app.stats(), null, 'nothing changes before Add');
  await app.page.locator('#panel .pill', {hasText: 'Add'}).tap(); assert.deepEqual([(await app.stats()).streak, (await app.stats()).played], [2, 2]);
  assert.match(await app.page.textContent('#games .pill'), /Solved in 2/, "today's puzzle is already done here"); assert.equal(await app.page.evaluate(() => geo.mine), await phone.page.evaluate(() => geo.mine));
  await app.at('2027-01-03T12:00'); await app.go('#countries'); await app.win(); await app.go(''); const back = await take(app);
  await phone.at('2027-01-03T20:00'); await phone.go('#' + back); assert.equal(await phone.title(), 'Add your progress?'); assert.match(await phone.page.textContent('#panel-body'), /has 1 daily result that/);
  await phone.page.locator('#panel .pill', {hasText: 'Add'}).tap(); assert.equal((await phone.stats()).streak, 3); assert.equal(await phone.page.evaluate(() => location.hash), '');
  await phone.go('#' + back); assert.equal(await phone.title(), 'Already up to date');
});
test('results saved by the version before this one are kept', async () => {
  const p = await player({date: '2026-12-27T12:00'});
  await p.page.evaluate(() => {
    localStorage.clear(); const put = (k, v) => localStorage.setItem('geo.' + k, JSON.stringify(v)), quiz = geo.GAMES.quiz.puzzle('2026-12-26', true).places.map(c => c.id);
    put('stats.countries', {played: 1, won: 1, streak: 1, best: 1, last: '2026-12-26', dist: {2: 1}});
    put('played', {'countries/2026-12-26': {guesses: ['FJI', 'RWA'], over: 'won'}, 'countries/abc': {guesses: ['FJI'], over: 'won'}, 'shapes/2026-12-26': {guesses: ['FJI'], over: 'lost'}, 'quiz/2026-12-26': {guesses: [...quiz.slice(0, 5), null, 'FJI'], over: 'won'}});
    put('day.flags', {day: '2026-12-27', guesses: ['FJI', 'AZE'], over: 'won', n: 2});
  });
  await p.page.reload(); await ready(p.page);
  assert.deepEqual(await p.page.evaluate(() => JSON.parse(localStorage.getItem('geo.log'))), {countries: {'2026-12-26': 2}, shapes: {'2026-12-26': -1}, quiz: {'2026-12-26': 5}, flags: {'2026-12-27': 2}});
});
