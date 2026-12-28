import test from 'node:test';
import assert from 'node:assert/strict';
import {player, ready} from './helper.mjs';

const code = x => Buffer.from(JSON.stringify(x)).toString('base64url'), pill = (p, t) => p.page.locator('#panel .pill', {hasText: t});
const put = (p, k, v) => p.page.evaluate(([k, v]) => localStorage.setItem('geo.' + k, typeof v === 'string' ? v : JSON.stringify(v)), [k, v]), take = (p, k) => p.page.evaluate(k => JSON.parse(localStorage.getItem('geo.' + k)), k);

test('odd links and damaged saved data never leave an empty page', async () => {
  const p = await player({date: '2027-01-05T12:00'}), day = '2027-01-05'; const errors = []; p.page.on('pageerror', e => errors.push(e.message));
  for (const h of ['#constructor', '#__proto__', '#toString/x', '#hasOwnProperty/c/a']) { await p.go(h); assert.equal(await p.page.locator('#games .day').count(), 4, h); }
  for (const [k, v, h] of [['prefs', {group: 'constructor'}, ''], ['day.countries', {day}, '#countries'], ['day.countries', {day}, ''], ['free.flags', {}, ''], ['boards', {'countries/abc': 5}, '#countries/abc'], ['played', {'countries/abc': {}}, '#countries/abc'],
    ['day.quiz', {day, guesses: Array(9).fill('PER'), over: 'won'}, '#quiz'], ['log', {countries: 5}, '#countries'], ['played', 'null', ''], ['prefs', '{', '']]) {
    await p.page.evaluate(() => localStorage.clear()); await put(p, k, v); await p.go(h); assert.ok(await p.page.evaluate(() => document.querySelectorAll('#games .day').length || geo.round), `${k} ${h}`);
  }
  await p.page.evaluate(() => localStorage.clear()); await put(p, 'log', {countries: 5}); await p.go('#countries'); await p.page.keyboard.press('Escape'); await p.win(); assert.equal((await p.stats()).played, 1, 'a damaged log starts again');
  assert.deepEqual(errors, []);
});
test('a round begun yesterday can still be finished, and then today’s is open', async () => {
  const p = await player({date: '2027-01-04T12:00'}); await p.go('#countries'); await p.win(); await p.at('2027-01-05T23:55'); await p.go('#countries'); await p.guess('Fiji');
  await p.at('2027-01-06T00:05'); await p.go('#countries'); assert.equal(await p.title(), 'Finish yesterday’s puzzle?'); await pill(p, 'Finish it').tap(); await p.page.waitForFunction(() => geo.round.seed === '2027-01-05');
  assert.equal((await p.state()).n, 1); await p.win(); await p.page.waitForTimeout(1200); assert.ok(await p.page.isVisible('#done .acts'), 'the result can be read and shared'); assert.equal((await p.stats()).streak, 2); await p.go('#countries'); assert.equal((await p.state()).n, 0); assert.equal(await p.page.evaluate(() => geo.round.seed), '2027-01-06');
});
test('a day played with the clock ahead does not hold back the days after it', async () => {
  const p = await player({date: '2027-02-01T12:00'}); await p.go('#countries'); await p.win(); await p.at('2027-06-01T12:00'); await p.go('#countries'); await p.win();
  await p.at('2027-02-02T12:00'); await p.go('#countries'); await p.guess('Fiji'); await p.go('#countries'); assert.equal((await p.state()).n, 1, 'guesses are kept'); await p.win(); assert.deepEqual([(await p.stats()).streak, (await p.stats()).played], [2, 2]);
});
test('a saved round that is over but does not say so is settled and counted', async () => {
  const p = await player({date: '2027-01-05T12:00'}), day = '2027-01-05';
  const full = await p.page.evaluate(d => ({quiz: geo.GAMES.quiz.puzzle(d, true).places.map(c => c.id).concat('PER'), neighbours: geo.todays('neighbours', d).nb, countries: ['FJI', geo.todays('countries', d).id], flags: geo.known.filter(c => c !== geo.todays('flags', d)).slice(0, 6).map(c => c.id)}), day);
  for (const [game, guesses] of Object.entries(full)) { await put(p, 'day.' + game, {day, guesses, over: null}); await p.go('#' + game); assert.equal((await p.state()).over, game === 'flags' ? 'lost' : 'won', game); assert.equal(await p.page.evaluate(g => geo.stats(g).played, game), 1, game); }
});
test('two tabs do not undo each other', async () => {
  const p = await player(); await p.go(''); const other = await p.page.context().newPage(); await other.goto(p.page.url().split('#')[0]); await ready(other);
  await put(p, 'prefs', {theme: 'dark', units: 'km', contrast: 'normal', name: 'Sam'}); await other.waitForFunction(() => localStorage.getItem('geo.prefs')?.includes('Sam'));   // the browser takes a moment to tell the other tab
  await other.evaluate(() => { location.hash = '#countries'; }); await other.waitForFunction(() => geo.round); assert.equal((await take(p, 'prefs')).name, 'Sam');
  await p.go('#countries'); await p.win(); await other.waitForFunction(() => localStorage.getItem('geo.day.countries')?.includes('won')); await other.bringToFront(); await other.fill('#q', 'Fiji'); await other.keyboard.press('Enter'); await other.waitForTimeout(80); assert.equal((await take(p, 'day.countries')).over, 'won');
});
test('impossible scores are dropped from a challenge, and scores can be removed', async () => {
  const p = await player(), id = '#quiz/c/';
  await p.go(id + code([2, 'abc123', ['bad', 'Bad', 500, 1, 'x']])); assert.equal(await p.title(), 'That link is incomplete');
  await p.go(id + code([2, 'abc124', ['bad', 'Bad', 500, 1, 'x'], ['kim', 'Kim', 7, 1, 'xxxxxxx']])); assert.equal(await p.title(), 'Kim challenged you');
  await p.go('#countries/c/' + code([1, 'abc125', ['kim', 'Kim', 7, 1, '012345x']])); await pill(p, 'Play').tap(); await p.win(); await p.title(); await p.page.locator('#panel button', {hasText: 'Remove these scores'}).tap();
  await p.go('#countries/abc125'); assert.equal(await p.page.evaluate(() => geo.round.board.length), 0);
});
test('added progress can be undone, and a full device says it is not saving', async () => {
  const {pack} = await import('../site/progress.js'), p = await player({date: '2027-01-05T12:00'}); await p.go('#countries'); await p.win(); const before = await p.page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await p.go('#move/' + await pack({id: 'zed', name: 'Z\u202Eed', log: {flags: {'2027-01-04': -1}}, today: {}})); assert.doesNotMatch(await p.page.textContent('#panel-body'), /\u202E/); await pill(p, 'Yes').tap(); assert.ok((await take(p, 'log')).flags);
  const flags = await take(p, 'log'); await put(p, 'log', {...flags, routes: {'2027-01-05': 2}}); await pill(p, 'Undo').tap(); assert.ok((await take(p, 'log')).routes, 'a round played since is not undone'); await put(p, 'log', flags);
  await Promise.all([p.page.waitForEvent('load'), pill(p, 'Undo').tap()]); await ready(p.page);   // Undo reloads the page await p.page.waitForFunction(() => !JSON.parse(localStorage.getItem('geo.log')).flags); assert.equal(await p.page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), before);
  await p.go('#countries/zz'); await p.page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; }); await p.guess('Fiji'); assert.match((await p.state()).toast, /not saving/);
});
