import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {player, wait} from './helper.mjs';

test('the globe is never empty while its size changes, as when Safari’s bar slides away', async () => {
  const p = await player(); for (const game of ['population', 'countries', 'pinpoint']) {
    await p.go(`#${game}/abc`); if (game === 'population') await p.page.locator('#drop').tap(); await wait(400);
    await p.page.evaluate(() => { window.seen = []; const cv = document.querySelector('#canvas'), x = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d', {willReadFrequently: true});
      // After the frame's own work, so this is what goes to the screen.
      const look = () => { x.clearRect(0, 0, 1, 1); x.drawImage(cv, cv.width / 2, cv.height / 2, 1, 1, 0, 0, 1, 1); seen.push([cv.height, x.getImageData(0, 0, 1, 1).data[3]]); }, tick = () => { const c = new MessageChannel(); c.port1.onmessage = look; c.port2.postMessage(0); requestAnimationFrame(tick); }; tick(); });
    for (let height = 560; height <= 640; height += 10) { await p.page.setViewportSize({width: 393, height}); await wait(40); }
    const seen = await p.page.evaluate(() => window.seen); assert.ok(new Set(seen.map(([h]) => h)).size > 3, 'its size did change'); assert.equal(seen.filter(([, a]) => a < 255).length, 0, `${game}: empty frames of ${seen.length}`);
  }
});
test('nothing on the game page is sized by the height that changes during a scroll', () => {
  const css = readFileSync(new URL('../site/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); assert.deepEqual(css.split('\n').filter(l => l.includes('dvh')).map(l => l.split(' {')[0]), ['body', 'dialog']);
});
