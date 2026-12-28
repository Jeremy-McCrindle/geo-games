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
  await p.page.setViewportSize({width: 197, height: 568}); await p.go(''); assert.ok(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'home at 200% zoom');
  await p.page.setViewportSize({width: 320, height: 659}); await p.go(''); await p.page.locator('#games .more').first().tap(); assert.equal(await p.page.evaluate(() => { const h = [...document.querySelectorAll('.range span')].map(x => x.getBoundingClientRect().height); return h.every((x, i) => i % 2 || Math.abs(x - h[i + 1]) < .6) && document.querySelector('#panel').scrollWidth <= document.querySelector('#panel').clientWidth; }), true);
});
test('the numbers on heat colours can be read in every mode', async () => {
  const p = await player(); for (const theme of ['light', 'dark']) for (const contrast of ['normal', 'high']) {
    await p.page.evaluate(v => localStorage.setItem('geo.prefs', JSON.stringify(v)), {theme, contrast, units: 'km'}); await p.go('');
    const worst = await p.page.evaluate(() => { const css = getComputedStyle(document.documentElement), light = c => c.trim().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').match(/[0-9a-f]{2}/gi).map(h => parseInt(h, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
      return Math.min(...[0, 1, 2, 3, 4, 5].map(i => { const [a, b] = [light(css.getPropertyValue('--h' + i)), light(i > 3 ? '#ffffff' : '#1a1a1a')].sort((x, y) => y - x); return (a + .05) / (b + .05); })); });
    assert.ok(worst >= 4.5, `${theme} ${contrast}: ${worst.toFixed(2)}`);
  }
});
test('a covered flag shows none of its colour at any pixel density, and its six pieces can be told apart', async () => {
  const p = await player(), browser = p.page.context().browser(), magenta = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2"><path fill="#f0f" d="M0 0h3v2H0z"/></svg>';
  await Promise.all([1, 1.25, 1.5, 1.75, 2, 2.625, 3].map(async deviceScaleFactor => {
    const context = await browser.newContext({deviceScaleFactor, viewport: {width: 393, height: 659}}), page = await context.newPage(); await page.route('**/flags/*.svg', r => r.fulfill({contentType: 'image/svg+xml', body: magenta}));
    await page.goto(URL0); await page.evaluate(() => localStorage.setItem('geo.seen.flags', 'true')); await page.goto(URL0 + '#flags'); await page.waitForSelector('#flag.ready');
    await page.evaluate(() => document.querySelectorAll('#flag i').forEach(i => { i.style.transition = 'none'; i.classList.remove('off'); }));
    for (const width of [393, 375, 361, 820]) {
      await page.setViewportSize({width, height: 659}); const png = (await page.locator('#flag').screenshot()).toString('base64');
      const seen = await page.evaluate(async png => { const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0)), img = await createImageBitmap(new Blob([bytes], {type: 'image/png'})), c = new OffscreenCanvas(img.width, img.height).getContext('2d'); c.drawImage(img, 0, 0);
        const at = (x, y) => c.getImageData(x, y, 1, 1).data, d = c.getImageData(0, 0, img.width, img.height).data; let leak = 0; for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 1] > 20 && d[i + 2] - d[i + 1] > 20) leak++;
        const y = img.height >> 2, base = at(img.width >> 3, y)[0]; let lines = 0, on = false; for (let x = 6; x < img.width - 6; x++) { const line = at(x, y)[0] > base + 12; if (line && !on) lines++; on = line; } return {leak, lines}; }, png);
      assert.deepEqual(seen, {leak: 0, lines: 2}, `${deviceScaleFactor} at ${width}`);
    }
    await context.close();
  }));
});
