import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {player} from './helper.mjs';
import {clues} from '../site/sets.js';

const world = JSON.parse(readFileSync(new URL('../site/world.json', import.meta.url))).countries, byId = new Map(world.map(c => [c.id, c]));
const cap = p => p.page.evaluate(() => geo.round.answer.cap[0]);

test('Clues can be won on the first clue, and each miss adds one', async () => {
  const p = await player(); await p.go('#clues/c1'); const shown = () => p.page.locator('#clues li').count();
  assert.equal(await shown(), 0); assert.ok(await p.page.isVisible('#canvas'));
  await p.page.fill('#q', (await p.state()).answer); assert.equal(await p.page.locator('#hits li').count(), 0, 'typing the country does not give the capital away');
  const answer = await cap(p), wrong = ['Lima', 'Cairo', 'Tokyo', 'Paris', 'Accra', 'Hanoi', 'Quito'].filter(x => x !== answer);
  for (let i = 0; i < 5; i++) { await p.guess(wrong[i]); assert.equal(await shown(), i + 1); }
  await p.guess(wrong[5]); assert.equal((await p.state()).over, 'lost');
  await p.go('#clues/c2'); await p.guess(await cap(p)); assert.equal((await p.state()).over, 'won'); assert.match(await p.page.textContent('#done'), /Solved in 1 guess/);
});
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
test('clue texts', () => {
  const says = id => Object.fromEntries(clues(byId.get(id), byId));
  assert.equal(says('MDG').Neighbours, 'None by land'); assert.equal(says('PRT').Neighbours, 'Spain');
  assert.equal(says('TCD')['First letter'], 'N, of 8 letters'); assert.equal(says('PER')['Every other letter'].replace(/\u2009/g, ''), 'L_m_');
});
test('Quiz marks each answer at once, gives the right one, and scores out of seven', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#quiz'); const next = () => p.page.locator('#drop').tap();
  const list = await p.page.evaluate(() => geo.round.answer.places.map(c => [c.name, c.cap[0]])); assert.equal(new Set(list.map(String)).size, 7);
  assert.equal((await p.state()).say, `1 of 7: ${list[0][0]}`);
  for (const [name, cap] of list.filter(([name, cap]) => !cap.startsWith(name))) { await p.page.fill('#q', name); assert.ok(!(await p.page.locator('#hits').textContent()).includes(cap), `${name} gives ${cap} away`); }
  await p.guess(list[0][1]); assert.equal((await p.state()).say, `Right, ${list[0][1]}`); await next();
  await p.guess(list[0][1]); assert.equal((await p.state()).say, `Wrong, it is ${list[1][1]}`); await next();
  await p.go('#quiz'); assert.equal((await p.state()).say, `3 of 7: ${list[2][0]}`, 'kept on reload');
  await p.page.locator('#giveup').tap(); assert.match((await p.state()).say, /^Wrong/); await next();
  for (let i = 3; i < 7; i++) { await p.guess(list[i][1]); if (i < 6) await next(); }
  assert.equal((await p.state()).over, 'won'); await next(); assert.equal(await p.title(), '5 of 7 right');
});
test('the daily Quiz never asks for the capital hidden in another game that day', async () => {
  const p = await player();
  assert.equal(await p.page.evaluate(() => { let n = 0, before = []; for (let i = 0; i < 300; i++) { const d = new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10), q = geo.GAMES.quiz.puzzle(d, true).places.map(c => c.id); n += [geo.todays('capitals', d), geo.todays('clues', d), ...geo.GAMES['pinpoint-capitals'].puzzle(d, true).places].filter(c => q.includes(c.id)).length; n += q.filter(x => before.includes(x)).length + 7 - new Set(q).size; before = q; } return n; }), 0, 'nor one from the day before');
});
test('Higher or lower goes on until a miss, never asks a close call, and the higher score wins a challenge', async () => {
  const p = await player(); await p.page.evaluate(() => localStorage.setItem('geo.prefs', '{"theme":"auto","units":"km","contrast":"normal","name":"Sam"}'));
  assert.ok(await p.page.evaluate(() => { let least = 9; for (let s = 0; s < 200; s++) { const c = geo.GAMES.higher.puzzle('s' + s).chain; if (c.length !== 21 || new Set(c).size !== 21) return false; for (let i = 1; i < c.length; i++) least = Math.min(least, Math.max(c[i].pop, c[i - 1].pop) / Math.min(c[i].pop, c[i - 1].pop)); } return least >= 1.3; }));
  const answer = async (q, good) => { const up = await q.page.evaluate(() => { const c = geo.round.answer.chain, i = geo.round.guesses.length; return c[i + 1].pop > c[i].pop; }); await q.page.locator('.choose button', {hasText: up === good ? 'Higher' : 'Lower'}).tap(); };
  const ready = q => q.page.waitForFunction(() => !geo.round.shown);
  await p.go('#higher/h1'); for (let i = 0; i < 3; i++) { await answer(p, true); await ready(p); } assert.equal((await p.state()).over, null);
  await answer(p, false); await ready(p); assert.equal((await p.state()).over, 'won'); assert.match(await p.page.textContent('#done'), /3 in a row/);
  await p.page.locator('#done button', {hasText: 'Challenge'}).tap(); const kim = await player(); await kim.go('#' + await p.link()); assert.match(await kim.page.textContent('#panel-body'), /Sam: 3 in a row/); await kim.page.locator('#panel .pill').tap();
  for (let i = 0; i < 20; i++) { await answer(kim, true); await ready(kim); } assert.equal((await kim.state()).over, 'won'); assert.equal(await kim.title(), 'You win');
});
