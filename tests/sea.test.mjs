import test from 'node:test';
import assert from 'node:assert/strict';
import {player} from './helper.mjs';

test('the sea is never painted as land, at the angles where d3 would', async () => {
  const p = await player(); await p.go('#countries/abc');
  const {bad, met, n} = await p.page.evaluate(async () => {
    // d3 decides what is inside by comparing with one point, and slips where a point of the map lines up with it. So look for such angles.
    const {view, W} = geo, disc = Math.min(view.w, view.h) / 2 - 9, x = document.createElement('canvas').getContext('2d'), bad = [], cv = document.querySelector('#canvas'), c = cv.getContext('2d', {willReadFrequently: true}); let met = 0, n = 0, seed = 7; const land = getComputedStyle(document.documentElement).getPropertyValue('--land').trim().match(/[0-9a-f]{2}/gi).map(h => parseInt(h, 16)).join();
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, sea = [[-35, 30], [-25, -25], [80, -30], [-140, 0], [-120, -40], [170, 30], [70, 5], [-150, 40], [100, -50], [60, -15]];
    const views = [[68.15771, 2.10227, 2.15238], ...Array.from({length: 1200}, () => [rnd() * 360 - 180, Math.asin(rnd() * 2 - 1) * 57.3 * .94, 1 + rnd() * 1.5])];
    for (const [lon, lat, k] of views) {
      const p = d3.geoOrthographic().rotate([-lon, -lat]).translate([view.w / 2, view.h / 2]).scale(disc * k).clipAngle(k > 1.05 ? Math.min(90, Math.asin(1 / k) * 57.3 + 4) : 90).precision(.4), at = sea.filter(s => d3.geoDistance(s, [lon, lat]) < Math.asin(1 / k) * .8).map(p); if (!at.length) continue; n++;
      x.beginPath(); d3.geoPath(p, x)(W.close.land); if (!at.every(([a, b]) => x.isPointInPath(a, b))) continue; met++;
      Object.assign(view, {lon, lat, k, moved: -1e3, dirty: true}); while (view.dirty) await new Promise(f => requestAnimationFrame(f));
      const [r, g, b] = c.getImageData(at[0][0] * view.dpr, at[0][1] * view.dpr, 1, 1).data; if ([r, g, b].join() === land) bad.push([lon, lat, k]);
    }
    return {bad, met, n};
  });
  assert.ok(met >= 1, `the known angle is still one of them (${met} of ${n})`); assert.deepEqual(bad, []);
});
