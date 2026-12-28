import test from 'node:test';
import assert from 'node:assert/strict';
import {player, wait} from './helper.mjs';

const heard = p => p.page.waitForTimeout(90).then(() => p.page.textContent('#spoken')), focus = p => p.page.evaluate(() => document.activeElement.id || document.activeElement.tagName);

test('Pinpoint can be played by keyboard, and says where the pin is once the map rests', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#pinpoint'); await p.page.focus('#canvas'); assert.match(await p.page.getAttribute('#canvas', 'aria-label'), /Enter drops the pin/);
  await p.page.evaluate(() => { geo.view.lon = 0; geo.view.lat = 0; }); await p.page.keyboard.press('ArrowUp'); await p.page.keyboard.press('ArrowLeft'); assert.equal(await heard(p), ''); await wait(600); assert.equal(await heard(p), 'Pin at 12 degrees north, 12 degrees west');
  await p.page.keyboard.press('Shift+ArrowRight'); await wait(600); assert.equal(await heard(p), 'Pin at 12 degrees north, 11 degrees west');
  await p.page.keyboard.press('Enter'); assert.match((await p.state()).say, /km away/);
});
test('Routes, Neighbours and the end of a round are spoken', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#routes/d0'); await p.guess('Peru'); assert.equal(await heard(p), 'Peru: no land route'); await p.guess('Laos'); assert.equal(await heard(p), 'Laos: on a shortest route');
  await p.go('#neighbours'); await p.guess('Fiji'); assert.match(await heard(p), /^Fiji: [\d,]+\skm away$/); await p.go('#countries'); const {answer} = await p.state(); await p.win(); assert.equal(await heard(p), `${answer}. Solved in 1 guess`);
});
test('Flags names the colours of the pieces shown, and never the country', async () => {
  const p = await player(); const seed = await p.page.evaluate(async () => { const k = await import('./kit.js'); for (let i = 0; ; i++) if (k.pick(geo.poolFor('flags', 's' + i), 'flags', 's' + i).id === 'FRA') return 's' + i; });
  await p.go('#flags/' + seed); await p.page.waitForSelector('#flag.ready'); const label = () => p.page.getAttribute('#flag', 'aria-label'); assert.match(await label(), /1 of 6 pieces shown\. (Top|Bottom) (left: blue|middle: white|right: red)$/);
  for (const x of ['Fiji', 'Peru', 'Chad', 'Cuba', 'Mali']) await p.guess(x); const all = await label(); for (const t of ['Top left: blue', 'Top middle: white', 'Top right: red', 'Bottom left: blue', 'Bottom middle: white', 'Bottom right: red']) assert.ok(all.includes(t), t); assert.ok(!all.includes('France')); assert.match(await heard(p), /^New piece, /);
});
test('closing a panel goes back to its button, and leaving the box closes the suggestions', async () => {
  const p = await player(); await p.go('#countries/abc'); await p.page.fill('#q', 's'); assert.ok(await p.page.isVisible('#hits')); await p.page.keyboard.press('Tab'); assert.ok(await p.page.isVisible('#hits'), 'Guess is part of the form'); await p.page.keyboard.press('Tab'); assert.ok(!await p.page.isVisible('#hits'));
  await p.win(); await p.page.waitForFunction(() => document.activeElement.tagName === 'H2'); for (const b of ['open-settings', 'open-help', 'open-stats']) { await p.page.focus('#' + b); await p.page.keyboard.press('Enter'); await p.title(); await p.page.keyboard.press('Escape'); await wait(80); assert.equal(await focus(p), b); }
});
test('with the keyboard open the chosen suggestion is in sight, and a friend’s squares are put in words', async () => {
  const p = await player(); await p.page.setViewportSize({width: 375, height: 320}); await p.go('#countries/abc'); await p.page.fill('#q', 's'); await p.page.keyboard.press('ArrowUp'); assert.ok(await p.page.evaluate(() => document.querySelector('#hits [aria-selected="true"]').getBoundingClientRect().bottom <= innerHeight + 1));
  await p.page.setViewportSize({width: 393, height: 659}); await p.go('#countries/c/' + Buffer.from(JSON.stringify([2, 'abc', ['kim', 'Kim', 3, 1, '05x']])).toString('base64url')); if (await p.page.isVisible('#panel .pill')) await p.page.locator('#panel .pill').first().tap(); await p.win(); await p.title(); assert.match(await p.page.textContent('.scores'), /very far, very close, right/);
});
