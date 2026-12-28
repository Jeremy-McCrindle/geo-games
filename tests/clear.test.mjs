import test from 'node:test';
import assert from 'node:assert/strict';
import {player, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

test('the text on every score can be read, in light, dark and high contrast', async () => {
  const p = await player({date: '2027-03-01T12:00'}); await p.go('#population/abc');
  for (const theme of ['light', 'dark']) for (const contrast of ['normal', 'high']) {
    await p.page.evaluate(v => localStorage.setItem('geo.prefs', JSON.stringify(v)), {theme, contrast, units: 'km'}); await p.go('#population/abc');
    const worst = await p.page.evaluate(() => {
      const dot = document.createElement('canvas').getContext('2d', {willReadFrequently: true}), rgb = c => { dot.fillStyle = c; dot.fillRect(0, 0, 1, 1); return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const light = c => rgb(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
      return Math.min(...Array.from({length: 101}, (_, n) => { const li = geo.pointRow(n, false, 'x', 'y'); document.querySelector('#rows').append(li); const s = getComputedStyle(li.firstChild), [a, b] = [light(s.color), light(s.backgroundColor)].sort((x, y) => y - x); li.remove(); return (a + .05) / (b + .05); }));
    });
    assert.ok(worst >= 4.5, `${theme} ${contrast}: ${worst.toFixed(2)}`);
  }
});
test('on a laptop the whole globe is in sight in Population, and answering in Capitals moves no row', async () => {
  const {page, close} = await open('about:blank', 'laptop'); try {
    await page.goto(URL0); await page.evaluate(() => ['population', 'quiz'].forEach(n => localStorage.setItem('geo.seen.' + n, 'true')));
    await page.goto(URL0 + '#population/abc'); await page.waitForFunction(() => window.geo?.view.w); const end = () => page.evaluate(() => document.querySelector('#canvas').getBoundingClientRect().bottom); assert.ok(await end() <= 800, `${await end()}`);
    await page.locator('#drop').click(); assert.ok(await end() <= 800, `${await end()} after an answer`);
    await page.goto('about:blank'); await page.goto(URL0 + '#quiz/abc'); await page.waitForFunction(() => window.geo?.view.w); const top = () => page.evaluate(() => document.querySelector('#rows').getBoundingClientRect().top), was = await top(); await page.locator('#giveup').click(); assert.equal(await top(), was);
  } finally { await close(); }
});
test('nothing is cut off in Settings, the header or the unlimited choices when space is short', async () => {
  const p = await player(); for (const width of [320, 197]) {
    await p.page.setViewportSize({width, height: 568}); await p.go('#countries/abc'); assert.ok(await p.page.evaluate(() => document.querySelector('#open-settings').getBoundingClientRect().right <= innerWidth), `header at ${width}`);
    await p.page.locator('#open-settings').tap(); assert.deepEqual(await p.page.evaluate(() => [...document.querySelectorAll('#panel .seg')].filter(s => s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > document.querySelector('#panel').getBoundingClientRect().right).length), 0, `settings at ${width}`);
  }
  await p.page.setViewportSize({width: 375, height: 659}); await p.go(''); await p.page.locator('#games .more').first().tap(); assert.equal(await p.page.evaluate(() => { const h = [...document.querySelectorAll('.range span')].map(x => x.getBoundingClientRect().height); return h.every((x, i) => i % 2 || Math.abs(x - h[i + 1]) < .6); }), true);
});
