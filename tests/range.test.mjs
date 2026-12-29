import test from 'node:test';
import assert from 'node:assert/strict';
import {player} from './helper.mjs';

test('every game keeps to its range, for every range it offers', async () => {
  const p = await player();
  const wrong = await p.page.evaluate(() => {
    const out = [], names = {f: 'Africa', a: 'Asia', e: 'Europe', n: 'North America', s: 'South America', o: 'Oceania'}, need = {quiz: 10, routes: 10, population: 10};
    for (const game of Object.keys(geo.GAMES).filter(g => g !== 'landmarks')) for (const r of ['f', 'a', 'e', 'n', 's', 'o', 'sox', 'fx', 'ax', 'ex', 'nx', 'ox', 'faenso', 'faensox', 'ns']) for (let i = 0; i < 6; i++) {
      const seed = `seed0${i}-${r}`, pool = geo.poolFor(game, seed); if (pool.length < (need[game] ?? 5)) continue;
      const g = geo.GAMES[game], a = g.puzzle ? g.puzzle(seed, false) : null, all = !a ? pool : a.places ?? [a.from, a.to];
      if (all.some(c => !(c.from ? [c.from, c.to] : [c]).every(x => [...r].some(k => names[k] === x.cont)))) out.push(`${game} ${r} leaves its continents`);
      if (!r.includes('x') && all.some(c => !(c.from ? [c.from, c.to] : [c]).every(x => geo.known.includes(x)))) out.push(`${game} ${r} has a small country`);
      if (a?.places && new Set(a.places).size !== (game === 'quiz' ? 7 : 5)) out.push(`${game} ${r} repeats a place`);
    }
    return [...new Set(out)];
  });
  assert.deepEqual(wrong, []);
});
test('choosing a range, too few countries, playing on in it, and sharing it with a challenge', async () => {
  const p = await player(); await p.page.evaluate(() => { localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'); }); await p.go('');
  const box = n => p.page.locator('#panel label', {hasText: n}), play = p.page.locator('#panel .pill'), count = () => p.page.textContent('#panel .count');
  await p.page.locator('#games .more').nth(0).tap(); assert.equal(await p.title(), 'Unlimited Hot and cold'); assert.equal(await count(), '129 countries that can come up');
  for (const n of ['Africa', 'Asia', 'Europe', 'North America', 'South America']) await box(n).tap();
  assert.match(await count(), /Too few/); assert.ok(await play.isDisabled()); await box('Small countries').tap(); assert.ok(!(await play.isDisabled()));
  await play.tap(); await p.page.waitForFunction(() => geo.round); assert.match(await p.page.evaluate(() => geo.round.seed), /^[a-z0-9]{6}-ox$/); assert.equal(await p.page.evaluate(() => geo.round.answer.cont), 'Oceania'); assert.match(await p.page.textContent('#title'), /Map, Oceania/);
  const first = await p.page.evaluate(() => geo.round.seed); await p.win(); await p.page.locator('#done button', {hasText: 'Challenge'}).tap(); const kim = await player(); await kim.go('#' + await p.link());
  assert.match(await kim.page.textContent('#panel-body'), /Oceania, small countries too/); assert.equal((await kim.state()).answer, (await p.state()).answer);
  await p.page.locator('#done button', {hasText: 'Play another'}).tap(); await p.page.waitForFunction(s => geo.round.seed !== s, first); assert.match(await p.page.evaluate(() => geo.round.seed), /-ox$/);
  await p.go('#countries'); assert.equal(await p.page.evaluate(() => geo.round.daily && geo.known.includes(geo.round.answer)), true, 'the daily is the same for everyone');
});
test('a link with too narrow a range opens today’s puzzle instead of breaking', async () => {
  const p = await player();
  for (const h of ['quiz/abcdef-o', 'population/abcdef-o', 'routes/abcdef-n', 'flags/abcdef-o', 'neighbours/abcdef-o', 'population/c/' + Buffer.from(JSON.stringify([1, 'abcdef-o', ['a', 'A', 1, 1, '']])).toString('base64url')]) {
    await p.go('#' + h); assert.equal(await p.title(), 'That link is incomplete', h); assert.equal(await p.page.evaluate(() => geo.round.daily), true);
  }
});
test('small numbers of people are written out, and tiny countries can be seen in Quiz', async () => {
  const {people} = await import('../site/sets.js');
  assert.deepEqual([825, 11646, 58791, 623000, 1310000, 9500000, 67059887, 1397715000].map(people), ['830', '12,000', '59,000', '620,000', '1.3 million', '9.5 million', '67 million', '1.4 billion']);
  const p = await player(); await p.go('#quiz/z10002-ox'); const dark = () => p.page.evaluate(() => { const c = document.querySelector('#canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] === 26 && d[i + 1] === 26 && d[i + 2] === 26; return n; });
  for (let i = 0; i < 7; i++) { await p.page.waitForFunction(() => !geo.view.dirty); assert.ok(await dark() > 60, `question ${i + 1}`); await p.page.locator('#giveup').tap(); if (i < 6) await p.page.locator('#drop').tap(); }
});
test('playing on in a small range does not give the same answer twice running', async () => {
  const p = await player(); await p.page.evaluate(() => localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","range":"ox"}')); await p.go('#countries/abcdef-ox'); let last = null;
  for (let i = 0; i < 12; i++) { const {answer} = await p.state(); assert.notEqual(answer, last, `round ${i}`); last = answer; await p.win(); await p.page.locator('#done button', {hasText: 'Play another'}).tap(); await p.page.waitForFunction(() => !geo.round.over); }
});
test('every continent can be cleared at once, and an older landmark choice moves to the nearest step', async () => {
  const p = await player(); await p.go(''); await p.page.locator('#games .more').nth(0).tap(); const all = p.page.locator('.over .link'); assert.equal(await all.textContent(), 'Clear all'); await all.tap(); assert.equal(await p.page.textContent('.count'), 'Choose at least one continent.'); assert.ok(await p.page.isDisabled('#panel .pill'));
  await p.page.locator('.range label', {hasText: 'Africa'}).tap(); assert.ok(!await p.page.isDisabled('#panel .pill')); await all.tap(); assert.equal(await p.page.textContent('.count'), '129 countries that can come up');
  for (const [saved, on] of [[{kind: '', most: 63}, 'Top 50'], [{kind: 'n', most: 67}, 'All 154'], [{kind: 'n', most: 25}, 'Top 50'], [{kind: '', most: 187}, 'All 274'], [{kind: 'w', most: 154}, 'All 154'], [{kind: 'b', most: 88}, 'Top 100'], [{kind: 'x', most: 'y'}, 'Top 100']]) { await p.page.evaluate(v => localStorage.setItem('geo.prefs', JSON.stringify({theme: 'auto', units: 'km', contrast: 'normal', group: 'Facts', landmarks: v})), saved); await p.go(''); await p.page.locator('#games .more').nth(3).tap(); assert.equal(await p.page.locator('.steps label:has(:checked)').textContent(), on, JSON.stringify(saved)); }
  await p.page.setViewportSize({width: 320, height: 568}); assert.ok(await p.page.evaluate(() => document.querySelector('.steps label:last-child').getBoundingClientRect().right <= document.querySelector('.steps').getBoundingClientRect().right + 1), 'All is in sight'); assert.equal(await p.page.evaluate(() => [...document.querySelectorAll('.steps span')].filter(x => x.scrollWidth > x.clientWidth).length), 0, 'the steps fit a small phone');
  await p.page.setViewportSize({width: 197, height: 568}); assert.equal(await p.page.evaluate(() => { const box = document.querySelector('.steps').getBoundingClientRect(); return [...document.querySelectorAll('.steps label')].filter(x => x.getBoundingClientRect().right > box.right + 1).length; }), 0, 'nor at 200% zoom');
  await p.page.setViewportSize({width: 393, height: 659}); const on = () => p.page.locator('.steps label:has(:checked)').textContent(), kind = t => p.page.locator('#panel label', {hasText: t}).tap();
  await kind('Both'); await p.page.locator('.steps label', {hasText: 'Top 200'}).tap(); await kind('People'); assert.match(await on(), /^All 1/); await kind('Both'); assert.equal(await on(), 'Top 200', 'a look at another kind changes nothing');
  await kind('Nature'); await p.page.locator('.steps label', {hasText: 'Top 50'}).tap(); await kind('Both'); assert.equal(await on(), 'Top 50'); await kind('Nature'); assert.equal(await on(), 'Top 50');
  for (const range of [5, ['f'], null]) { await p.page.evaluate(v => localStorage.setItem('geo.prefs', JSON.stringify({theme: 'auto', units: 'km', contrast: 'normal', range: v})), range); await p.go(''); await p.page.locator('#games .more').nth(0).tap(); assert.equal(await p.page.textContent('.count'), '129 countries that can come up', String(range)); }
  await p.go(''); await p.page.locator('#games .more').nth(1).tap(); assert.match(await p.page.textContent('.small'), /Brunei/);
});
