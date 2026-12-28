import test from 'node:test';
import assert from 'node:assert/strict';
import {player} from './helper.mjs';

test('Neighbours and Routes always say what is asked and what is left, also when reopened', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#neighbours'); const {answer} = await p.state(); await p.guess('Fiji'); assert.match((await p.state()).say, new RegExp(`^${answer}: 0 of \\d+ found, 3 misses left$`)); await p.go('#neighbours'); assert.ok((await p.state()).say.startsWith(answer));
  await p.go('#routes/d0'); assert.match((await p.state()).say, /^Join Cambodia to Ukraine by land/); await p.guess('Austria'); const {n: between} = await p.page.evaluate(() => ({n: geo.round.answer.between}));
  assert.equal((await p.state()).say, `Cambodia to Ukraine, ${between} countries between. ${between + 3} guesses left.`);
  for (const x of ['Peru', 'Chad', 'Laos'].slice(0, between - 1)) await p.guess(x); assert.match((await p.state()).say, /Not joined up yet\. 4 guesses left\.$/); await p.go('#routes/d0'); assert.match((await p.state()).say, /Not joined up yet/);
});
test('a message covers neither the box, Guess nor the suggestions', async () => {
  const p = await player(); await p.go('#countries/abc'); const top = () => p.page.locator('#toast').evaluate(t => t.getBoundingClientRect().top), low = s => p.page.locator(s).evaluate(t => t.getBoundingClientRect().bottom);
  await p.guess('Atlantis'); assert.match((await p.state()).toast, /^Not one of the 195/); assert.ok(await top() >= await low('#form')); await p.guess('Guinea'); await p.guess('Repub'); if (await p.page.isVisible('#hits')) assert.ok(await top() >= await low('#hits'));
});
test('on the home page no two links share a spot, and a first visit explains itself', async () => {
  const p = await player({help: true}); await p.go(''); assert.match(await p.page.textContent('#hint'), /Unlimited/); assert.ok(await p.page.isVisible('#hint'));
  const over = await p.page.evaluate(() => { const r = [...document.querySelectorAll('#games a')].map(a => a.getBoundingClientRect()); return r.flatMap((a, i) => r.slice(i + 1).filter(b => a.top < b.bottom - .5 && b.top < a.bottom - .5 && a.left < b.right && b.left < a.right)).length; }); assert.equal(over, 0);
  await p.go('#countries'); assert.equal(await p.title(), 'How to play'); await p.page.locator('#panel .pill', {hasText: 'Play'}).tap(); assert.ok(!await p.page.isVisible('#panel')); await p.win(); await p.go(''); assert.ok(!await p.page.isVisible('#hint'));
});
test('after an unlimited round the options can be changed', async () => {
  const p = await player(); await p.go('#countries/abc'); await p.win(); await p.page.locator('#done .link').tap(); assert.equal(await p.title(), 'Unlimited Hot and cold');
});
