import test from 'node:test';
import assert from 'node:assert/strict';
import {player, wait} from './helper.mjs';

/** Waits for the words, however slow the machine. */
const hears = async (p, text) => { await p.page.waitForFunction(t => document.querySelector('#spoken').textContent === t, text).catch(async () => assert.equal(await p.page.textContent('#spoken'), text)); };
const heard = p => p.page.waitForTimeout(90).then(() => p.page.textContent('#spoken')), focus = p => p.page.evaluate(() => document.activeElement.id || document.activeElement.tagName);

test('Pinpoint can be played by keyboard, and says where the pin is once the map rests', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#pinpoint'); await p.page.focus('#canvas'); assert.match(await p.page.getAttribute('#canvas', 'aria-label'), /Enter drops the pin/);
  await p.page.evaluate(() => { geo.view.lon = 0; geo.view.lat = 0; }); await p.page.keyboard.press('ArrowUp'); await p.page.keyboard.press('ArrowLeft'); await hears(p, 'Pin at 12 degrees north, 12 degrees west');
  await p.page.keyboard.press('Shift+ArrowRight'); await hears(p, 'Pin at 12 degrees north, 11 degrees west');
  await p.page.evaluate(() => { document.querySelector('#spoken').textContent = ''; }); await p.page.keyboard.press('+'); await p.page.waitForFunction(() => document.querySelector('#spoken').textContent.startsWith('Pin at'));   // also after a zoom
  await p.page.keyboard.press('ArrowRight'); await p.page.keyboard.press('Enter'); assert.match((await p.state()).say, /km away/); await wait(700); assert.equal(await heard(p), '', 'nothing about the middle of the result');
  await p.go('#countries/abc'); await p.win(); await p.page.locator('#done .pill').first().tap(); await p.page.waitForFunction(() => !geo.round.over); await wait(100); assert.equal(await heard(p), '', 'the last ending is gone');
});
test('Routes, Neighbours and the end of a round are spoken', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#routes/d0'); await p.guess('Peru'); await hears(p, 'Peru: no land route'); await p.guess('Laos'); await hears(p, 'Laos: on a shortest route');
  await p.go('#neighbours'); await p.guess('Fiji'); assert.match(await heard(p), /^Fiji: [\d,]+\skm away$/); await p.go('#countries'); const {answer} = await p.state(); await p.win(); await hears(p, `${answer}. Solved in 1 guess`);
});
test('Flags names the colours of the pieces shown, and never the country', async () => {
  const p = await player(); const seed = await p.page.evaluate(async () => { const k = await import('./kit.js'); for (let i = 0; ; i++) if (k.pick(geo.poolFor('flags', 's' + i), 'flags', 's' + i).id === 'FRA') return 's' + i; });
  await p.go('#flags/' + seed); await p.page.waitForSelector('#flag.ready'); const label = () => p.page.getAttribute('#flag', 'aria-label'); assert.match(await label(), /1 of 6 pieces shown\. (Top|Bottom) (left: dark blue|middle: white|right: red)$/);
  for (const x of ['Fiji', 'Peru', 'Chad', 'Cuba', 'Mali']) await p.guess(x); const all = await label(); for (const t of ['Top left: dark blue', 'Top middle: white', 'Top right: red', 'Bottom left: dark blue', 'Bottom middle: white', 'Bottom right: red']) assert.ok(all.includes(t), t); assert.ok(!all.includes('France')); assert.match(await heard(p), /^New piece, /);
});
test('closing a panel goes back to its button, and leaving the box closes the suggestions', async () => {
  const p = await player(); await p.go('#countries/abc'); await p.page.fill('#q', 's'); assert.ok(await p.page.isVisible('#hits')); await p.page.keyboard.press('Tab'); assert.ok(await p.page.isVisible('#hits'), 'Guess is part of the form'); await p.page.keyboard.press('Tab'); assert.ok(!await p.page.isVisible('#hits'));
  await p.win(); await p.page.waitForFunction(() => document.activeElement.tagName === 'H2'); for (const b of ['open-settings', 'open-help', 'open-stats']) { await p.page.focus('#' + b); await p.page.keyboard.press('Enter'); await p.title(); await p.page.keyboard.press('Escape'); await wait(80); assert.equal(await focus(p), b); }
});
test('with the keyboard open the chosen suggestion is in sight, and a friend’s squares are put in words', async () => {
  const p = await player(); await p.page.setViewportSize({width: 375, height: 320}); await p.go('#countries/abc'); await p.page.fill('#q', 's'); await p.page.keyboard.press('ArrowUp'); assert.ok(await p.page.evaluate(() => document.querySelector('#hits [aria-selected="true"]').getBoundingClientRect().bottom <= innerHeight + 1));
  await p.page.setViewportSize({width: 393, height: 659}); await p.go('#countries/c/' + Buffer.from(JSON.stringify([2, 'abc', ['kim', 'Kim', 3, 1, '05x']])).toString('base64url')); if (await p.page.isVisible('#panel .pill')) await p.page.locator('#panel .pill').first().tap(); await p.win(); await p.title(); assert.match(await p.page.textContent('.scores'), /very far, very close, right/);
});
test('flag colours are named as the eye sees them', async () => {
  const p = await player(); const seen = await p.page.evaluate(async () => { const out = {}; for (const id of ['THA', 'LTU', 'QAT', 'LUX', 'NLD', 'JPN', 'GRC', 'BTN', 'NZL', 'ARG']) { const img = new Image(); img.src = `flags/${id}.svg`; await new Promise(r => { img.onload = r; }); out[id] = [0, 1, 2, 3, 4, 5].map(i => geo.coloursOf(img, i)); } return out; });
  const all = id => [...new Set(seen[id].flat())].sort(); assert.deepEqual(all('THA'), ['dark blue', 'dark red', 'white']); assert.deepEqual(all('LTU'), ['green', 'red', 'yellow']); assert.deepEqual(all('QAT'), ['dark red', 'white']); assert.deepEqual(all('LUX'), ['light blue', 'red', 'white']); assert.deepEqual(all('NLD'), ['blue', 'red', 'white']);
  assert.deepEqual(all('JPN'), ['red', 'white']); assert.deepEqual(all('GRC'), ['blue', 'white']); assert.ok(all('BTN').includes('orange')); assert.ok(all('NZL').includes('red')); assert.ok(all('ARG').includes('light blue'));
});
test('a flag that fails says so, a reopened round says nothing new, and suggestions come back', async () => {
  const p = await player(); let broken = true; await p.page.route('**/flags/*.svg', r => broken ? r.abort() : r.continue()); await p.go('#flags/abc'); await p.page.waitForSelector('#flag-error:not([hidden])'); assert.match(await heard(p), /did not load/);
  broken = false; await p.page.locator('#flag-error button').tap(); await p.page.waitForSelector('#flag.ready'); await p.guess('Fiji'); assert.match(await heard(p), /^New piece/); await p.go('#flags/abc'); await p.page.waitForSelector('#flag.ready'); assert.equal(await heard(p), '');
  await p.page.fill('#q', 's'); await p.page.keyboard.press('Tab'); await p.page.keyboard.press('Tab'); await p.page.focus('#q'); await p.page.keyboard.press('ArrowDown'); assert.ok(await p.page.isVisible('#hits'));
});
