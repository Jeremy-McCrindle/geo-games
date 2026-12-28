import test from 'node:test';
import assert from 'node:assert/strict';
import {player, ready, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

const GOLDEN = ['RWA IDN PER VNM', 'DNK FRA NIC MOZ', 'MLI-SOM IRQ-KGZ ARE-DEU AUT-KOR', 'KEN TZA FRA VEN', 'ETH* SAU CUB* NOR URY*', 'TZA AFG PER CMR AUS SYR SOM', 'NER BFA TUN FRA RWA',
  'gateway-arch schonbrunn-palace borobudur great-wall-of-china mount-fuji colosseum darvaza-gas-crater'];
const DAYS = ['2026-12-26', '2027-01-01', '2027-01-02', '2028-02-29'];
const answers = page => page.evaluate(async days => { return [...['countries', 'flags', 'routes', 'neighbours'].map(n => days.map(d => geo.todays(n, d).id).join(' ')),
    ...['pinpoint', 'quiz', 'population', 'landmarks'].map(n => { const a = geo.GAMES[n].puzzle(days[1], true); return a.places.map((c, i) => c.id + (a.city?.[i] ? '*' : '')).join(' '); })]; }, DAYS);

test('every device gets the same daily puzzle, and an update does not change it', async () => {
  const phone = await player(), laptop = await open(URL0, 'laptop'); await ready(laptop.page);
  const got = await answers(phone.page);
  assert.deepEqual(await answers(laptop.page), got); await laptop.close();
  // If this fails, the change reshuffles puzzles people have been playing. Do that only knowingly (docs/spec.md).
  assert.deepEqual(got, GOLDEN);
});
test('unlimited play is open before the daily, and an unfinished round can be continued', async () => {
  const p = await player();
  await p.page.locator('#games .more').first().tap(); await p.page.locator('#panel .pill').tap(); await p.page.waitForFunction(() => geo.round); const {answer} = await p.state();
  await p.guess(answer === 'Fiji' ? 'Peru' : 'Fiji'); await p.go('');
  assert.equal(await p.page.locator('#games .more').first().textContent(), 'Continue unlimited');
  await p.page.locator('#games .more').first().tap(); await p.page.waitForFunction(() => geo.round);
  assert.deepEqual([(await p.state()).n, (await p.state()).answer], [1, answer]);
  await p.go('#countries'); assert.equal((await p.state()).n, 0, 'the daily is untouched');
});
