import test from 'node:test';
import assert from 'node:assert/strict';
import {player, ready, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

const GOLDEN = ['RWA IDN PER VNM', 'MEX LKA NLD CRI', 'MEX BLR MMR OMN', 'DNK FRA NIC MOZ', 'MLI-SOM IRQ-KGZ ARE-DEU AUT-KOR', 'SWE YEM KHM KOR', 'RUS CAN MWI TJK NZL', 'NER CUB SWE LAO URY',
  'ITA TZA AFG AUS SYR SOM NOR', 'DZA HRV POL SLV MWI MYS SEN VEN'];
const DAYS = ['2026-12-26', '2027-01-01', '2027-01-02', '2028-02-29'];
const answers = page => page.evaluate(async days => { return [...['countries', 'capitals', 'shapes', 'flags', 'routes', 'clues'].map(n => days.map(d => geo.todays(n, d).id).join(' ')),
    ...['pinpoint', 'pinpoint-capitals'].map(n => geo.GAMES[n].puzzle(days[0], true).places.map(c => c.id).join(' ')),
    geo.GAMES.quiz.puzzle(days[1], true).places.map(c => c.id).join(' '), geo.GAMES.higher.puzzle(days[1]).chain.slice(0, 8).map(c => c.id).join(' ')]; }, DAYS);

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
