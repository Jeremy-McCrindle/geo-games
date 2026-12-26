import test from 'node:test';
import assert from 'node:assert/strict';
import {player, ready, URL0, wait} from './helper.mjs';

test('streaks follow local midnight and break on a missed day', async () => {
  const p = await player({date: '2027-01-01T23:58'}), answers = new Set();
  for (const [d, streak] of [['2027-01-01T23:58', 1], ['2027-01-02T00:02', 2], ['2027-01-03T12:00', 3], ['2027-01-05T12:00', 1]]) {
    await p.at(d); await p.go('#countries'); answers.add((await p.state()).answer);
    await p.guess('Fiji'); await p.go('#countries'); assert.equal((await p.state()).n, 1, 'kept on reload');
    await p.win(); assert.equal((await p.stats()).streak, streak, d);
  }
  assert.equal(answers.size, 4); assert.equal((await p.stats()).best, 3);
  await p.go('#countries/zz'); await p.win(); assert.equal((await p.stats()).played, 4, 'unlimited is not counted');
});
test('a finished round left open gives way to the new day, and two tabs count once', async () => {
  const p = await player({date: '2027-01-01T12:00'}); await p.go('#countries'); await p.win(); await p.title();
  await p.at('2027-01-02T09:00'); await p.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.page.waitForFunction(() => !geo.round.over);
  const s = await p.state(); assert.equal(s.over, null);
  const tab = await p.page.context().newPage(); await tab.clock.setFixedTime(new Date('2027-01-02T09:00')); await tab.goto(URL0 + '#countries'); await ready(tab);
  await p.win(); await tab.fill('#q', s.answer); await tab.press('#q', 'Enter'); await wait(150);
  assert.deepEqual([(await p.stats()).played, (await p.stats()).streak], [2, 2]);
});
test('no daily answer returns before the list is used up; unlimited survives a reload', async () => {
  const p = await player();
  const gaps = await p.page.evaluate(async () => { const k = await import('./kit.js'); return ['countries', 'capitals', 'shapes'].map(n => { const last = {}; let min = 999; for (let i = 0; i < 400; i++) { const c = k.daily(geo.poolFor(n), n, new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10)).id; if (c in last) min = Math.min(min, i - last[c]); last[c] = i; } return min; }); });
  assert.ok(gaps.every(g => g >= 125), gaps.join());
  await p.go('#countries/f1'); await p.guess('Peru'); await p.go('#countries/f1'); assert.equal((await p.state()).n, 1);
});
test('distances and directions', async () => {
  const p = await player();
  const r = await p.page.evaluate(async () => { const k = await import('./kit.js'), c = i => geo.W.byId.get(i), km = (a, b) => geo.W.borderKm(c(a), c(b)), way = (a, b) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(k.bearing(c(a).center, c(b).center) / 45) % 8];
    return {fr: km('GBR', 'FRA'), kor: km('KOR', 'PRK'), ru: km('USA', 'RUS'), brazil: km('BRA', 'MLI'), self: km('FRA', 'FRA'), nz: way('NZL', 'CHL'), jp: way('JPN', 'USA'), br: way('FRA', 'BRA'), n: geo.W.countries.length}; });
  assert.ok(Math.abs(r.fr - 33) <= 6 && r.kor === 0 && r.ru < 12 && r.brazil > 2800 && r.self === 0, JSON.stringify(r));
  assert.deepEqual([r.nz, r.jp, r.br, r.n], ['E', 'E', 'SW', 195]);
});
