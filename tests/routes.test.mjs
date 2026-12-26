import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {network} from '../site/routes.js';
import {player} from './helper.mjs';

const {countries} = JSON.parse(readFileSync(new URL('../site/world.json', import.meta.url))), land = network(countries);
const c = id => countries.find(x => x.id === id), trip = (a, b) => ({from: c(a), to: c(b)});

test('shortest routes, detours and dead ends', () => {
  assert.deepEqual(land.shortest(trip('ESP', 'POL')).map(x => x.id), ['FRA', 'DEU']);
  assert.deepEqual(['DEU', 'ITA', 'FJI', 'BRA'].map(x => land.extra(c(x), trip('ESP', 'POL'))), [0, 2, Infinity, Infinity]);
  assert.ok(land.joined([c('DEU'), c('PER'), c('FRA')], trip('ESP', 'POL')), 'order and strays do not matter');
  assert.ok(!land.joined([c('DEU'), c('ITA')], trip('ESP', 'POL')));
});
test('every puzzle can be solved by its own shortest route', () => {
  const known = countries.filter(x => x.pop > 3e6 && !['ISR', 'PSE'].includes(x.id)), all = land.puzzles(known);
  assert.ok(all.length > 800);
  for (const p of all) { const r = land.shortest(p); assert.equal(r.length, p.between, p.name); assert.ok(land.joined(r, p), p.name); assert.ok(!r.some(x => ['ISR', 'PSE'].includes(x.id)), p.name); }
  assert.ok(!land.shortest(trip('GRC', 'KAZ')).some(x => x.id === 'AZE'), 'goes round by Georgia, not through a detached part');
});
test('a round: ends are free, a route wins, running out loses, and a friend can be challenged', async () => {
  const p = await player(); await p.page.evaluate(() => localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'));
  const plan = () => p.page.evaluate(async () => { const {network} = await import('./routes.js'), n = network(geo.W.countries), a = geo.round.answer; return {from: a.from.name, between: a.between, route: n.shortest(a).map(x => x.name)}; });
  await p.go('#routes/r1'); const {from, route, between} = await plan();
  assert.match(await p.page.textContent('#say'), new RegExp(`Join ${from} to `));
  await p.guess(from); assert.equal((await p.state()).n, 0);
  await p.guess('Fiji'); assert.match(await p.page.innerText('#rows'), /No land route/);
  await p.go('#routes/r1'); assert.equal((await p.state()).n, 1, 'kept on reload');
  for (const x of [...route].reverse()) await p.guess(x);
  assert.equal((await p.state()).over, 'won'); assert.equal((await p.state()).n, between + 1);
  await p.page.locator('#done button', {hasText: 'Challenge'}).tap(); const dare = await p.link();
  const kim = await player(); await kim.go('#' + dare); assert.equal(await kim.title(), 'Sam challenged you'); await kim.page.locator('#panel .pill').tap();
  for (const x of route) await kim.guess(x); assert.equal(await kim.title(), 'You win');
  await p.go('#routes/r2'); const {between: b2} = await plan();
  for (const x of ['Fiji', 'Cuba', 'Jamaica', 'Haiti', 'Japan', 'Iceland', 'Malta', 'Cyprus', 'Bahrain', 'Tonga'].slice(0, b2 + 4)) await p.guess(x);
  assert.equal((await p.state()).over, 'lost');
});
