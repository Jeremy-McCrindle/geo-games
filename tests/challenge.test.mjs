import test from 'node:test';
import assert from 'node:assert/strict';
import {encode, decode, merge, rank, MAX_PLAYERS} from '../site/challenge.js';
import {player} from './helper.mjs';

const P = (id, n, won = true, name = id) => ({id, name, n, won, trail: '012x'});

test('a link round-trips, whatever the name', () => {
  const data = {seed: '2026-12-26', players: [P('a1', 4, true, 'Zoë 🌍'), P('b2', 6, false, '李')]};
  const code = encode(data);
  assert.match(code, /^[\w-]+$/);
  assert.deepEqual(decode(code), data);
});
test('broken and forged links are refused', () => {
  const forge = x => btoa(JSON.stringify(x));
  for (const bad of ['', '%%%', 'abc', encode({seed: 'x', players: [P('a', 1)]}).slice(0, 12), forge([2, 'x', ['a', 'A', 1, 1, '']]), forge([1, '<b>', ['a', 'A', 1, 1, '']]), forge([1, 'x', ['a', 'A', 1e9, 1, '']]), forge([1, 'x', ['a', 'A', 1, 1, 'red;']]), forge([1, 'x'])]) assert.equal(decode(bad), null, bad);
});
test('the first result stands, places are shared, unsolved is last', () => {
  assert.equal(merge([P('a', 9)], [P('a', 1), P('b', 2)]).find(p => p.id === 'a').n, 9);
  assert.equal(merge(Array.from({length: 20}, (_, i) => P('p' + i, 1))).length, MAX_PLAYERS);
  assert.deepEqual(rank([P('a', 3, false), P('b', 5), P('c', 5), P('d', 7)]).map(p => p.id + p.place), ['b1', 'c1', 'd3', 'a4']);
});

test('two friends play the same puzzle and swap scores', async () => {
  const [sam, kim] = await Promise.all([player(), player({help: true})]);
  await sam.go('#countries'); await sam.guess('Peru'); await sam.guess('Fiji'); await sam.win();
  const answer = (await sam.state()).answer;
  await sam.title();
  await sam.page.locator('#panel .acts button', {hasText: 'Challenge a friend'}).tap();
  await sam.page.fill('.name-box', 'Sam'); await sam.page.locator('#panel .pill').tap();
  const dare = await sam.link();
  assert.ok(!atob(dare.split('/').pop().replace(/-/g, '+').replace(/_/g, '/')).includes(answer), 'the answer is not in the link');

  await kim.go('#' + dare);
  assert.equal(await kim.title(), 'Sam challenged you');
  assert.match(await kim.page.textContent('#panel-body'), /Sam: 3 guesses/);
  await kim.page.locator('#panel .pill').tap();
  assert.match(await kim.page.textContent('#say'), /Sam solved it in 3/);
  assert.equal((await kim.state()).answer, answer);
  await kim.guess('Chad'); await kim.win();
  assert.equal(await kim.title(), 'You win');
  assert.equal((await kim.stats()).played, 1, "today's challenge counts as today's puzzle");
  await kim.page.locator('#panel .acts button', {hasText: 'Send your result'}).tap();
  await kim.page.fill('.name-box', 'Kim'); await kim.page.locator('#panel .pill').tap();

  await sam.go('#' + await kim.link());
  assert.equal(await sam.title(), 'Kim wins');
  assert.deepEqual(await sam.page.$$eval('.scores li', x => x.map(li => li.innerText.replace(/\s+/g, ' ').trim())), ['1 Kim 2 guesses', '2 You 3 guesses']);
  assert.equal((await sam.stats()).played, 1);
});
test("an old day's challenge is that day's puzzle and leaves the streak alone", async () => {
  const [sam, kim] = await Promise.all([player({date: '2027-02-01T12:00'}), player({date: '2027-02-03T12:00'})]);
  await sam.page.evaluate(() => localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'));
  await sam.go('#countries'); await sam.win(); await sam.page.locator('#done button', {hasText: 'Challenge'}).tap();
  await kim.go('#' + await sam.link()); await kim.title(); await kim.page.locator('#panel .pill').tap();
  assert.equal((await kim.state()).answer, (await sam.state()).answer);
  await kim.win(); assert.equal(await kim.title(), 'It is a tie'); assert.equal(await kim.stats(), null);
});
test('a cut-off link still opens the game', async () => {
  const kim = await player(); await kim.go('#shapes/c/WzEsIj');
  assert.match((await kim.state()).toast, /incomplete/); assert.equal((await kim.state()).n, 0);
});
