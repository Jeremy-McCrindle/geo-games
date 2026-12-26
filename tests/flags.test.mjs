import test from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {player} from './helper.mjs';

test('every possible answer has a flag', async () => {
  const p = await player(), ids = await p.page.evaluate(() => geo.poolFor('flags').map(c => c.id));
  assert.ok(ids.length > 120); await Promise.all(ids.map(id => access(new URL(`../site/flags/${id}.svg`, import.meta.url))));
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
  await b.guess(wrong[0]); await b.win(); assert.equal(await count(b), 6); assert.equal((await b.state()).over, 'won');
});
