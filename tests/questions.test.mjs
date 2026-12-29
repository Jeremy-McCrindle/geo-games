import test from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {player} from './helper.mjs';
import {sizePoints, sizes} from '../site/sets.js';
import {LANDMARKS} from '../site/landmarks.js';


test('typing a country never brings up its capital as a near spelling', async () => {
  const p = await player(); await p.go('#quiz/q1');
  for (const x of ['Brazil', 'Tunisia', 'Algeria']) { await p.page.fill('#q', x); assert.equal(await p.page.locator('#hits li').count(), 0, x); }
  await p.page.fill('#q', 'Brasila'); assert.match(await p.page.textContent('#hits'), /Brasília/, 'a misspelt capital still helps');
});
test('a double tap on Guess still shows the answer, and I don’t know is in sight', async () => {
  const p = await player(); await p.go('#quiz/q2'); const box = await p.page.locator('#giveup').boundingBox(); assert.ok(box.y + box.height < 659, `at ${box.y}`);
  await p.page.fill('#q', 'Lima'); 
  // Both taps come from the page's own timers, so a slow machine cannot spread them out.
  await p.page.evaluate(() => new Promise(done => {
    const r = document.querySelector('#form .pill').getBoundingClientRect(), tap = () => document.elementFromPoint(r.x + 20, r.y + 20).click();
    setTimeout(() => { setTimeout(() => { tap(); done(); }, 120); tap(); });
  }));
  assert.match((await p.state()).say, /^(Right|Wrong)/); assert.equal((await p.state()).n, 1);
});
test('Quiz marks each answer at once, gives the right one, and scores out of seven', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#quiz'); const next = () => p.page.locator('#drop').tap();
  const list = await p.page.evaluate(() => geo.round.answer.places.map(c => [c.name, c.cap[0]])); assert.equal(new Set(list.map(String)).size, 7);
  assert.equal((await p.state()).say, `1 of 7: ${list[0][0]}`);
  for (const [name, cap] of list.filter(([name, cap]) => !cap.startsWith(name))) { await p.page.fill('#q', name); assert.ok(!(await p.page.locator('#hits').textContent()).includes(cap), `${name} gives ${cap} away`); }
  await p.guess(list[0][1]); assert.equal((await p.state()).say, `Right, ${list[0][1]}`); await next();
  await p.guess(list[0][1]); assert.equal((await p.state()).say, `Wrong, it is ${list[1][1]}`); await next();
  await p.go('#quiz'); assert.equal((await p.state()).say, `3 of 7: ${list[2][0]}`, 'kept on reload');
  await p.page.locator('#giveup').tap(); assert.match((await p.state()).say, /^It is /, 'not knowing is not wrong'); await next();
  for (let i = 3; i < 7; i++) { await p.guess(list[i][1]); if (i < 6) await next(); }
  assert.equal((await p.state()).over, 'won'); await next(); assert.equal(await p.result(), '5 of 7 right');
});
test('the daily Capitals and Population never ask for what Pinpoint or Landmarks shows that day, nor Capitals one from the day before', async () => {
  const p = await player();
  assert.equal(await p.page.evaluate(() => { let n = 0, before = []; for (let i = 0; i < 300; i++) { const d = new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10), q = geo.GAMES.quiz.puzzle(d, true).places.map(c => c.id), pins = geo.GAMES.pinpoint.puzzle(d, true); n += pins.places.filter(c => q.includes(c.id) || geo.GAMES.population.puzzle(d, true).places.includes(c)).length; n += geo.GAMES.landmarks.puzzle(d, true).places.filter(l => l.ids.some(x => q.includes(x) && `${l.name} ${l.fact}`.includes(geo.W.byId.get(x).cap[0]))).length; n += q.filter(x => before.includes(x)).length + 7 - new Set(q).size; before = q; } return n; }), 0);
});
test('Population: points by ratio, a slider that starts in the middle, and a score out of 500', async () => {
  assert.deepEqual([[34e6, 34e6], [31e6, 34e6], [68e6, 34e6], [17e6, 34e6], [340e6, 34e6]].map(x => sizePoints(...x)), [100, 100, 50, 50, 8]);
  assert.ok(sizes.every((n, i) => !i || n > sizes[i - 1] && n / sizes[i - 1] < 1.16), 'every number has a stop close enough for full points');
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#population'); const drop = () => p.page.locator('#drop').tap(), set = real => p.page.evaluate(real => { const s = document.querySelector('#size'); let best = 0, near = 9; for (let i = +s.min; i <= +s.max; i++) { s.value = i; s.oninput(); const n = document.querySelector('#size-now').textContent, v = parseFloat(n) * (n.includes('billion') ? 1e9 : 1e6), r = Math.abs(Math.log(v / real)); if (r < near) { near = r; best = i; } } s.value = best; s.oninput(); }, real);
  const list = await p.page.evaluate(() => geo.round.answer.places.map(c => [c.name, c.people])); assert.equal(new Set(list.map(String)).size, 5); assert.equal((await p.state()).say, `1 of 5: ${list[0][0]}`);
  const was = await p.page.textContent('#size-now'); await p.page.locator('#more').tap(); assert.notEqual(await p.page.textContent('#size-now'), was); await p.page.locator('#fewer').tap(); assert.equal(await p.page.textContent('#size-now'), was);
  await set(list[0][1]); await drop(); assert.match((await p.state()).say, /100 points/); assert.match(await p.page.textContent('#note'), new RegExp(list[0][0])); assert.equal(await p.page.locator('#note .size').count(), 4);
  await p.go('#population'); assert.equal((await p.state()).say, `2 of 5: ${list[1][0]}`, 'kept on reload');
  for (let i = 1; i < 5; i++) { await set(list[i][1]); await drop(); await drop(); }
  assert.equal(await p.result(), '500 of 500 points'); assert.deepEqual(await p.page.evaluate(() => geo.stats('population').dist), {500: 1});
});
test('Landmarks: every one has a photo, a country and credit, and the best known come first', async () => {
  const p = await player(), ids = await p.page.evaluate(() => geo.W.countries.map(c => c.id)); assert.ok(LANDMARKS.length > 170); const names = await p.page.evaluate(() => Object.fromEntries(geo.W.countries.map(c => [c.id, c.name.toLowerCase()]))); assert.equal(new Set(LANDMARKS.map(l => l.id)).size, LANDMARKS.length);
  await Promise.all(LANDMARKS.map(l => access(new URL(`../site/landmarks/${l.id}.webp`, import.meta.url))));
  for (const l of LANDMARKS) { assert.ok(l.ids.length && l.ids.every(x => ids.includes(x) && x !== 'ISR' && x !== 'PSE') && l.by && l.licence && l.fact && /^https:\/\/commons\.wikimedia\.org\//.test(l.page) && /^[nb]$/.test(l.kind), l.name); }
  const away = await p.page.evaluate(() => geo.famous('').filter(l => !l.ids.some(x => { const c = geo.W.byId.get(x); return d3.geoContains(c.shape, l.at) || Math.min(...(c.shape.geometry.type === 'Polygon' ? [c.shape.geometry.coordinates] : c.shape.geometry.coordinates).flat(2).map(v => d3.geoDistance(v, l.at))) * 6371 < 120; })).map(l => l.name)); assert.deepEqual(away, [], 'each stands in its country');
  const told = LANDMARKS.filter(l => l.ids.some(x => l.name.toLowerCase().includes(names[x]))); assert.deepEqual(told.map(l => l.name), [], 'no name gives the country away');
});
test('Landmarks: a round, two right answers on a border, and the choice of kind and number', async () => {
  const p = await player({date: '2026-12-29T12:00'}); await p.go('#landmarks'); const next = () => p.page.locator('#drop').tap(), names = await p.page.evaluate(() => Object.fromEntries(geo.W.countries.map(c => [c.id, c.name])));
  const list = await p.page.evaluate(() => geo.round.answer.places); assert.equal(new Set(list.flatMap(l => l.ids)).size, list.flatMap(l => l.ids).length, 'no country twice'); const top = LANDMARKS.slice(0, 100).map(l => l.id); assert.ok(list.every(l => top.includes(l.id)));
  assert.equal((await p.state()).say, `1 of 7: ${list[0].name}`); assert.ok(await p.page.isVisible('#photo img')); await p.page.waitForFunction(() => document.querySelector('#photo img').naturalWidth > 100);
  await p.guess(names[list[0].ids.at(-1)]); assert.match((await p.state()).say, /^Right, /); assert.ok(await p.page.isVisible('#canvas')); assert.ok((await p.page.textContent('#note')).startsWith(list[0].fact + 'Photo: '), 'the credit comes after the answer');
  await next(); await p.page.locator('#giveup').tap(); assert.match((await p.state()).say, /^It is in /); await next();
  for (let i = 2; i < 7; i++) { await p.guess(names[list[i].ids[0]]); await next(); }
  assert.equal(await p.result(), '6 of 7 right');
  await p.go('#landmarks/' + await p.page.evaluate(() => { for (let i = 0; ; i++) { const s = String(i).padStart(6, 'a') + '-20n'; if (geo.GAMES.landmarks.puzzle(s, false).places[0].id === 'mount-everest') return s; } })); await p.guess('China'); assert.equal((await p.state()).say, 'Right, Nepal and China');
  await p.page.evaluate(() => localStorage.removeItem('geo.free.landmarks')); await p.go(''); await p.page.locator('#groups button', {hasText: 'Facts'}).tap(); await p.page.locator('#games .more').nth(3).tap(); assert.equal(await p.title(), 'Unlimited Landmarks'); const lists = k => p.page.evaluate(k => geo.famous(k).map(l => ({id: l.id, name: l.short ?? l.name})), k), every = await lists('a'), steps = () => p.page.locator('.steps label').allTextContents(); assert.deepEqual(await steps(), ['Top 50', 'Top 100', 'Top 200', `All ${every.length}`]); assert.match(await p.page.textContent('.count'), new RegExp(`Least known: ${every[99].name}$`));
  const natural = await lists('w'); await p.page.locator('#panel label', {hasText: 'Nature'}).tap(); assert.deepEqual(await steps(), ['Top 50', 'Top 100', `All ${natural.length}`]);
  await p.page.locator('.steps label').first().tap(); assert.equal(await p.page.textContent('.count'), `Best known: ${natural[0].name}Least known: ${natural[49].name}`); await p.page.locator('#panel .pill').tap(); await p.page.waitForFunction(() => geo.round);
  const drawn = await p.page.evaluate(() => [geo.round.seed, ...geo.round.answer.places.map(l => l.id)]); assert.match(drawn[0], /^[a-z0-9]{6}-50w$/); assert.ok(drawn.slice(1).every(x => natural.slice(0, 50).some(l => l.id === x))); assert.equal(new Set(drawn).size, 8);
  for (const odd of ['abcdef-20n', 'abcdef-20b', 'abcdef-999', 'abcdef-00']) assert.equal(await p.page.evaluate(s => new Set(geo.GAMES.landmarks.puzzle(s, false).places).size, odd), 7, odd);
});
test('Neighbours: finding them all wins, special borders cost nothing, and the fourth miss ends it', async () => {
  const p = await player({date: '2027-03-01T12:00'}), nb = () => p.page.evaluate(() => geo.round.answer.nb.map(x => geo.W.byId.get(x).name)), seed = id => p.page.evaluate(async id => { const k = await import('./kit.js'); for (let i = 0; ; i++) if (k.pick(geo.poolFor('neighbours'), 'neighbours', 's' + i).id === id) return 's' + i; }, id);
  await p.go('#neighbours'); await p.guess('Fiji'); for (const x of await nb()) await p.guess(x);
  assert.equal(await p.result(), 'Found them all, 1 miss'); assert.deepEqual(await p.page.evaluate(() => geo.stats('neighbours').dist), {1: 1}); await p.go(''); assert.match(await p.page.textContent('#games'), /1 miss/);
  await p.go('#neighbours/' + await seed('FRA')); await p.guess('Brazil'); await p.guess('France'); assert.equal((await p.state()).n, 0);
  await p.guess('Spain'); await p.guess('Spain'); assert.match((await p.state()).say, /^France: 1 of 8 found, 4 misses left/); for (const x of ['Fiji', 'Peru', 'Cuba']) await p.guess(x); assert.equal((await p.state()).over, null); await p.guess('Chad'); assert.equal((await p.state()).over, 'lost');
  assert.match(await p.page.textContent('#done'), /Not solved.*Missing: Andorra, Belgium/); await p.go('#neighbours/' + await seed('FRA')); assert.equal((await p.state()).n, 5, 'kept on reload');
});
test('Neighbours: every one can be won, and a lost round can still be sent as a challenge', async () => {
  const p = await player(); assert.deepEqual(await p.page.evaluate(() => geo.poolFor('neighbours', 'aaaaaa-faensox').filter(c => (geo.special[c.id] ?? []).some(x => c.nb.includes(x))).map(c => c.name)), []);
  await p.page.evaluate(() => localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}')); await p.go('#neighbours/n1'); const nb = await p.page.evaluate(() => [geo.round.answer, ...geo.round.answer.nb.map(x => geo.W.byId.get(x))].map(c => c.name));
  for (const x of ['Fiji', 'Japan', 'Cuba', 'Malta', 'Iceland'].filter(x => !nb.includes(x)).slice(0, 4)) await p.guess(x); assert.equal((await p.state()).over, 'lost'); await p.page.waitForFunction(() => document.activeElement.tagName === 'H2', null, {timeout: 5000});
  await p.page.locator('#done button', {hasText: 'Challenge'}).tap(); const kim = await player(); await kim.go('#' + await p.link()); assert.equal(await kim.title(), 'Sam challenged you'); assert.match(await kim.page.textContent('#panel-body'), /Sam: Not solved/);
});
test('no game gives away what another asks today, and an old challenge for a changed game says so', async () => {
  const p = await player({date: '2026-12-28T12:00'}), day = '2026-12-28'; await p.go('#quiz');
  const shared = await p.page.evaluate(d => { const asks = geo.GAMES.population.puzzle(d, true).places.map(c => c.id); return geo.round.answer.places.findIndex(c => asks.includes(c.id)); }, day); assert.ok(shared >= 0, 'a day with a country in both');
  for (let i = 0; i <= shared; i++) { if (i) await p.page.locator('#drop').tap(); await p.page.locator('#giveup').tap(); } assert.doesNotMatch(await p.page.textContent('#note'), /people/);
  await p.go('#quiz/c/' + Buffer.from(JSON.stringify([1, day, ['kim', 'Kim', 7, 1, 'xxxxxxx']])).toString('base64url')); assert.equal(await p.title(), 'That challenge is too old');
});
test('a link to a game that has gone leads to the one in its place', async () => {
  const p = await player(); for (const [h, now] of [['shapes', 'Hot and cold'], ['clues/abc', 'Capitals'], ['higher/c/xyz', 'Population'], ['pinpoint-capitals', 'Pinpoint']]) { await p.go('#' + h); assert.equal(await p.title(), 'That game has gone', h); assert.match(await p.page.textContent('#panel-body'), new RegExp(now)); }
  await p.page.locator('#panel .pill').tap(); await p.page.waitForFunction(() => geo.round); assert.equal(await p.page.evaluate(() => location.hash), '#pinpoint');
});
