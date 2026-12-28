import test from 'node:test';
import assert from 'node:assert/strict';
import {summary, combine, rebuild, pack, unpack} from '../site/progress.js';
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
  const names = ['countries', 'routes', 'neighbours', 'pinpoint', 'quiz', 'population', 'flags', 'landmarks', 'one', 'two'], log = {};
  for (const n of names) { log[n] = {}; for (let i = 0; i < 730; i++) log[n][new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)] = (i * 7 + n.length) % 9; }
  const rules = Object.fromEntries(names.map(n => [n, {low: 0, high: 500, fits: g => g.length === 1}])), code = await pack({id: 'abc', name: 'Zoë', log, today: {}}), back = await unpack(code, rules, '2030-01-01');
  assert.deepEqual(back.log, log); assert.equal(back.name, 'Zoë'); assert.ok(code.length < 60000, `${code.length} characters`);
  for (const bad of ['', '%%%', 'abc', code.slice(0, -40)]) assert.equal(await unpack(bad, rules, '2030-01-01'), null);
  const odd = await unpack(await pack({id: 12345, name: 5, log: {flags: {'2027-99-99': 1, '2026-12-25': 1, '2031-01-01': 1, '2027-01-01': 1e9, '2027-01-02': '3', '2027-01-03': 3, '2030-01-01': 2}, quiz: {'2030-01-01': 2}, other: {'2027-01-01': 1}}, today: {flags: {day: '2030-01-01', guesses: [1], over: 'won'}, quiz: {day: '2030-01-01', guesses: [1, 2], over: 'won'}, routes: {day: '2030-01-01', guesses: [1], over: 'won'}}}), rules, '2030-01-01');
  assert.deepEqual(odd, {id: null, name: '', log: {flags: {'2027-01-03': 3, '2030-01-01': 2}, quiz: {'2030-01-01': 2}}, today: {flags: {day: '2030-01-01', guesses: [1], over: 'won'}}, atlas: undefined});
});
test('streaks move to a new device, and playing on both joins up', async () => {
  const phone = await player({date: '2027-01-01T12:00'}); await phone.page.evaluate(() => { localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'); });
  await phone.go('#countries'); await phone.win(); await phone.at('2027-01-02T12:00'); await phone.go('#countries'); await phone.guess('Fiji'); await phone.win(); assert.equal((await phone.stats()).streak, 2);
  const take = async p => { await p.page.locator('#open-settings').tap(); await p.page.getByRole('button', {name: 'Copy your progress to another device'}).tap(); await p.page.locator('#panel button', {hasText: 'Send'}).waitFor();
    await p.page.evaluate(() => { navigator.share = d => { window.moved = d.url; return Promise.resolve(); }; }); await p.page.locator('#panel button', {hasText: 'Send'}).tap(); return p.page.evaluate(() => moved.split('#')[1]); };
  await phone.go(''); const link = await take(phone);
  const app = await player({date: '2027-01-02T20:00'}); await app.page.locator('#paste').tap(); await app.page.fill('#panel input', 'x https://a.test/#' + link); await app.page.locator('#panel .pill').tap();
  await app.page.waitForFunction(() => document.querySelector('#panel-title').textContent === 'Is this your progress?'); assert.equal(await app.stats(), null, 'nothing changes before Add');
  await app.page.locator('#panel .pill', {hasText: 'Yes'}).tap(); assert.deepEqual([(await app.stats()).streak, (await app.stats()).played], [2, 2]);
  assert.match(await app.page.textContent('#games .pill'), /Solved in 2/, "today's puzzle is already done here"); assert.equal(await app.page.evaluate(() => geo.mine), await phone.page.evaluate(() => geo.mine));
  await app.at('2027-01-03T12:00'); await app.go('#countries'); await app.win(); await app.go(''); const back = await take(app);
  await phone.at('2027-01-03T20:00'); await phone.go('#' + back); assert.equal(await phone.title(), 'Is this your progress?'); assert.match(await phone.page.textContent('#panel-body'), /Sam on another device, and has 1 daily result that/);
  await phone.page.locator('#panel .pill', {hasText: 'Yes'}).tap(); assert.equal((await phone.stats()).streak, 3); assert.equal(await phone.page.evaluate(() => location.hash), '');
  await phone.go('#' + back); assert.equal(await phone.title(), 'Already up to date');
});
test('results saved by the version before this one are kept', async () => {
  const p = await player({date: '2026-12-27T12:00'});
  await p.page.evaluate(() => {
    localStorage.clear(); const put = (k, v) => localStorage.setItem('geo.' + k, JSON.stringify(v)), quiz = geo.GAMES.quiz.puzzle('2026-12-26', true).places.map(c => c.id);
    put('stats.countries', {played: 1, won: 1, streak: 1, best: 1, last: '2026-12-26', dist: {2: 1}});
    put('played', {'countries/2026-12-26': {guesses: ['FJI', 'RWA'], over: 'won'}, 'countries/abc': {guesses: ['FJI'], over: 'won'}, 'flags/2026-12-26': {guesses: ['FJI'], over: 'lost'}, 'quiz/2026-12-26': {guesses: [...quiz.slice(0, 5), null, 'FJI'], over: 'won'}});
    put('stats.flags', {played: 1, won: 0, streak: 0, best: 0, last: null, dist: {}}); put('stats.quiz', {played: 1, won: 1, streak: 1, best: 1, last: '2026-12-26', dist: {5: 1}});
    put('day.routes', {day: '2026-12-27', guesses: ['FJI', 'AZE'], over: 'won', n: 2});
  });
  await p.page.reload(); await ready(p.page);
  assert.deepEqual(await p.page.evaluate(() => JSON.parse(localStorage.getItem('geo.log'))), {countries: {'2026-12-26': 2}, routes: {'2026-12-27': 2}, quiz: {'2026-12-26': 5}, flags: {'2026-12-26': -1}});
});
test('rounds of the two games that changed are cleared once, and their results stay', async () => {
  const p = await player({date: '2027-01-05T12:00'}), take = k => p.page.evaluate(k => JSON.parse(localStorage.getItem('geo.' + k)), k);
  await p.page.evaluate(() => { localStorage.clear(); const put = (k, v) => localStorage.setItem('geo.' + k, JSON.stringify(v)); put('log', {quiz: {'2027-01-04': 6}, higher: {'2027-01-04': 9}}); put('day.quiz', {day: '2027-01-05', guesses: ['PER'], over: null}); put('played', {'pinpoint/abc': {guesses: [[1, 2]], over: 'won'}, 'flags/abc': {guesses: ['FJI'], over: 'lost'}}); });
  await p.go('#quiz'); assert.equal((await p.state()).n, 0); assert.deepEqual(Object.keys(await take('played')), ['flags/abc']); assert.deepEqual(await take('log'), {quiz: {'2027-01-04': 6}, higher: {'2027-01-04': 9}});
  await p.page.keyboard.press('Escape'); await p.guess('Lima'); await p.go('#quiz'); assert.equal((await p.state()).n, 1, 'only once');
});
test('the totals of the older version decide what is rebuilt', () => {
  const old = {played: 4, won: 3, streak: 2, best: 2, last: '2027-01-05', dist: {2: 1, 4: 2}};
  assert.deepEqual(rebuild(old, {'2027-01-05': 4}), {'2027-01-05': 4, '2027-01-04': 2}, 'a streak day whose round is gone is filled in');
  assert.deepEqual(rebuild({played: 1, won: 1, streak: 1, best: 1, last: '2026-12-27', dist: {2: 1}}, {'2026-12-26': 1, '2026-12-27': 2}), {'2026-12-27': 2}, 'a late challenge never counted');
  const all = rebuild(old, {'2027-01-01': 4, '2027-01-02': -1, '2027-01-03': -1, '2027-01-04': 4, '2027-01-05': 2}); assert.deepEqual(summary(all), {...summary(all), played: 4, won: 3, streak: 2}); assert.equal(Object.values(all).filter(n => n < 0).length, 1);
});
test('a round finished in an old tab is counted, and one finished while the question is open is kept', async () => {
  const p = await player({date: '2026-12-28T12:00'}), link = await pack({id: 'zed', name: 'Zed', log: {flags: {'2026-12-27': 3}}, today: {}});
  await p.go('#move/' + link); assert.equal(await p.title(), 'Is this your progress?');
  await p.page.evaluate(() => { localStorage.setItem('geo.log', JSON.stringify({countries: {'2026-12-28': 4}})); }); await p.page.locator('#panel .pill', {hasText: 'Yes'}).tap();
  assert.deepEqual(await p.page.evaluate(() => JSON.parse(localStorage.getItem('geo.log'))), {countries: {'2026-12-28': 4}, flags: {'2026-12-27': 3}}); assert.notEqual(await p.page.evaluate(() => geo.mine), 'zed', 'a device in use keeps its own player');
  await p.page.evaluate(() => localStorage.setItem('geo.day.flags', JSON.stringify({day: '2026-12-28', guesses: ['FJI', 'PNG'], over: 'won', n: 2}))); await p.page.reload(); await ready(p.page); assert.equal(await p.page.evaluate(() => geo.stats('flags').played), 2);
  const code = Buffer.from(JSON.stringify([1, 'ch1', ['zed', 'Zed', 3, 1, '01x'], ['kim', 'Kim', 5, 1, '0123x']])).toString('base64url');
  await p.go('#countries/c/' + code); assert.equal(await p.title(), 'Kim challenged you', 'you do not play against yourself');
});
test('a link with impossible rounds cannot break a game', async () => {
  const p = await player({date: '2026-12-28T12:00'}), day = '2026-12-28', t = (guesses, over = 'won') => ({day, guesses, over});
  const link = await pack({id: 'zed', name: '', log: {quiz: {[day]: 9}, population: {[day]: 501}, neighbours: {[day]: 4}, pinpoint: {[day]: 500}, flags: {[day]: 1}, countries: {[day]: 400}, landmarks: {[day]: 2}}, today: {quiz: t(Array(9).fill('PER')), population: t(Array(5).fill(1e12)), neighbours: t(['FRA']), pinpoint: t(Array(6).fill([0, 0])), flags: t(['XXX']), landmarks: t([['a'], 5])}});
  await p.go('#move/' + link); await p.page.locator('#panel .pill', {hasText: 'Yes'}).tap(); assert.deepEqual(await p.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('geo.log')))), ['flags', 'pinpoint', 'landmarks']);
  for (const g of ['quiz', 'population', 'neighbours', 'pinpoint', 'flags', 'landmarks']) { await p.go('#' + g); assert.equal((await p.page.evaluate(() => geo.round.guesses.length)), 0, g); }
});
