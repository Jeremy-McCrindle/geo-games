import test from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {player, ready, URL0} from './helper.mjs';
import {open} from '../tools/shot.mjs';

test('every possible answer has a flag', async () => {
  const p = await player(), ids = await p.page.evaluate(() => geo.poolFor('flags', 'aaaaaa-faensox').map(c => c.id));
  assert.ok(ids.length > 180); await Promise.all(ids.map(id => access(new URL(`../site/flags/${id}.svg`, import.meta.url))));
});
test('each miss uncovers one more piece, the same ones for everyone, and the end shows it all', async () => {
  const [a, b] = await Promise.all([player(), player()]), shown = p => p.page.$$eval('#flag i', x => x.map(t => +t.classList.contains('off')).join(''));
  const count = async p => (await shown(p)).replaceAll('0', '').length;
  await Promise.all([a, b].map(p => p.go('#flags/f1')));
  const {answer} = await a.state(), wrong = ['Peru', 'Chile', 'Cuba', 'Fiji', 'Mali', 'Oman', 'Iran'].filter(x => x !== answer);
  await a.page.waitForSelector('#flag.ready');
  assert.equal(await count(a), 1); assert.equal(await shown(a), await shown(b));
  for (let i = 0; i < 5; i++) { await a.guess(wrong[i]); assert.equal(await count(a), i + 2); }
  assert.equal((await a.state()).over, null, 'the whole flag is seen before the last guess');
  await b.guess(wrong[0]); await b.win(); assert.ok(await b.page.isVisible('#done img'), 'the whole flag'); assert.ok(await b.page.isVisible('#canvas'), 'and where the country is'); assert.equal((await b.state()).over, 'won');
});
test('a new round never shows more than its first piece, with animations on', async () => {
  const {page, close} = await open(URL0, 'phone'); await ready(page);
  await page.evaluate(() => { localStorage.setItem('geo.seen.flags', 'true'); location.hash = 'flags/f1'; }); await page.waitForSelector('#flag.ready');
  await page.locator('#q').fill('Peru'); await page.locator('#form .pill').tap(); await page.locator('#giveup').tap(); await page.locator('#giveup').tap(); await page.waitForTimeout(400);
  const most = await page.evaluate(async () => {
    let most = 0; const cover = () => [...document.querySelectorAll('#flag i')].filter(i => getComputedStyle(i).opacity < 1).length;
    location.hash = 'flags/f2'; await new Promise(f => addEventListener('hashchange', f, {once: true}));
    for (let i = 0; i < 30; i++) { await new Promise(requestAnimationFrame); if (document.querySelector('#flag.ready')) most = Math.max(most, cover()); }
    return most;
  });
  assert.equal(most, 1); await close();
});
test('a flag that fails to load can be tried again, and a look-alike costs nothing', async () => {
  const p = await player(); await p.page.route('**/flags/*.svg', r => r.abort()); await p.go('#flags/f1');
  await p.page.waitForSelector('#flag-error:not([hidden])'); await p.page.unroute('**/flags/*.svg');
  await p.page.locator('#flag-error button').tap(); await p.page.waitForSelector('#flag.ready');
  const seed = await p.page.evaluate(async () => { const k = await import('./kit.js'); for (let i = 0; ; i++) if (k.pick(geo.poolFor('flags'), 'flags', 's' + i).id === 'ROU') return 's' + i; });
  await p.go('#flags/' + seed); await p.guess('Chad'); assert.equal((await p.state()).n, 0); assert.match((await p.state()).toast, /almost the same flag/);
});
