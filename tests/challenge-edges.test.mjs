import test from 'node:test';
import assert from 'node:assert/strict';
import {encode, decode, MAX_PLAYERS} from '../site/challenge.js';
import {player} from './helper.mjs';

const P = (id, n, won = true, name = id) => ({id, name, n, won, trail: '012x'});
const NAMED = name => p => p.page.evaluate(n => localStorage.setItem('geo.prefs', JSON.stringify({theme: 'auto', units: 'km', contrast: 'normal', name: n})), name);
const link = (seed, ...players) => '#countries/c/' + encode({seed, players});

test('a link opened the next morning finds the round you finished', async () => {
  const p = await player({date: '2027-02-01T12:00'}); await NAMED('Kim')(p);
  await p.go('#countries'); await p.guess('Fiji'); await p.guess('Peru'); await p.win();
  await p.at('2027-02-02T09:00'); await p.go('#countries'); await p.guess('Chad');
  await p.go(link('2027-02-01', P('sam', 9)));
  assert.equal(await p.title(), 'You win'); assert.equal((await p.state()).n, 3);
  await p.page.locator('#panel .acts button', {hasText: 'Send your result'}).tap();
  assert.deepEqual(decode((await p.link()).split('/').pop()).players.map(x => [x.name, x.n]), [['sam', 9], ['Kim', 3]]);
  await p.go('#countries'); assert.equal((await p.state()).n, 1, "today's own round is untouched"); assert.equal((await p.stats()).played, 1);
});
test("a challenge begun before midnight still counts for its day, then gives way to the next", async () => {
  const p = await player({date: '2027-02-01T23:50'}), dare = link('2027-02-01', P('sam', 9));
  await p.go(dare); await p.page.locator('#panel .pill').tap(); await p.guess('Fiji');
  await p.at('2027-02-02T00:05'); await p.go(dare); assert.equal((await p.state()).n, 1);
  await p.win(); assert.equal(await p.title(), 'You win'); assert.deepEqual([(await p.stats()).streak, (await p.stats()).last], [1, '2027-02-01']);
  await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.page.waitForFunction(() => window.geo?.round && !geo.round.over);
  assert.deepEqual([(await p.state()).n, (await p.state()).over], [0, null]);
});
test('a link cannot speak for you, spoil the answer or open a future day', async () => {
  const p = await player({date: '2027-02-01T12:00'}), mine = await p.page.evaluate(() => geo.mine);
  await p.go(link('2027-02-01', P(mine, 1), P('eve', 1))); assert.equal(await p.title(), 'eve challenged you');
  await p.page.locator('#panel .pill').tap(); await p.guess('Fiji'); await p.win(); assert.equal(await p.title(), 'eve wins');
  await p.go(link('2027-02-02', P('sam', 2))); assert.equal(await p.title(), 'Not open yet');
  await p.go(link('2026-99-99', P('sam', 2))); await p.page.locator('#panel .pill').tap(); await p.guess('Fiji'); assert.equal((await p.state()).n, 1);
});
test('a full table keeps everyone and says so', async () => {
  const p = await player(); await p.go(link('abc', ...Array.from({length: MAX_PLAYERS}, (_, i) => P('p' + i, 9)))); await p.page.locator('#panel .pill').tap(); await p.win();
  await p.title(); assert.equal(await p.page.locator('.scores li').count(), MAX_PLAYERS + 1); assert.match(await p.page.textContent('#panel-body'), /table is full/);
});
test('a cut-off link says so, even on a first visit', async () => {
  const p = await player({help: true}); await p.go('#shapes/c/WzEsIj');
  assert.equal(await p.title(), 'That link is incomplete'); assert.equal((await p.state()).n, 0);
});
