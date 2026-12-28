import test from 'node:test';
import assert from 'node:assert/strict';
import {player} from './helper.mjs';

test('unknown, misspelt, partial and repeated guesses are free', async () => {
  const p = await player(); await p.go('#countries/t1');
  for (const [text, says] of [['Taiwan', /Not one of the 195 countries/], ['Siberia', /Did you mean/], ['Swizterland', /Switzerland/], ['n', /Choose one/], ['united', /Choose one/]]) {
    await p.guess(text); const s = await p.state(); assert.equal(s.n, 0, text); assert.match(s.toast, says);
  }
  await p.guess('franc'); await p.guess('France'); const s = await p.state(); assert.equal(s.n, 1); assert.match(s.toast, /Already/);
});
test('aliases, accents and old names work', async () => {
  const p = await player(); await p.go('#countries/t1');
  let n = 0; for (const x of ['uk', "cote d'ivoire", 'Türkiye', 'sao tome', 'usa', 'Burma']) { await p.guess(x); assert.equal((await p.state()).n, ++n, x); }
  await p.go('#quiz/t1');
  n = 0; for (const x of ['Bogota', 'Washington DC', 'ndjamena', 'Kiev', 'La Paz', 'Colombo']) { await p.guess(x); assert.equal((await p.state()).n, ++n, x); await p.page.locator('#drop').tap(); }
});
test('suggestions can be tapped or chosen with the arrow keys', async () => {
  const p = await player(); await p.go('#countries/t1');
  await p.page.fill('#q', 'united'); await p.page.press('#q', 'ArrowDown'); await p.page.press('#q', 'ArrowDown'); await p.page.press('#q', 'Enter');
  assert.equal((await p.state()).last, 'GBR');
  await p.page.fill('#q', 'united'); await p.page.locator('#hits li:nth-child(3) button').tap(); assert.equal((await p.state()).last, 'USA');
});
test('Flags ends after six guesses, and giving up needs two taps', async () => {
  const p = await player(); await p.go('#flags/t2');
  const answer = (await p.state()).answer;
  for (const x of ['Peru', 'Chile', 'Cuba', 'Fiji', 'Mali', 'Oman', 'Iran'].filter(x => x !== answer).slice(0, 6)) await p.guess(x);
  assert.equal((await p.state()).over, 'lost');
  await p.go('#countries/t3'); await p.guess('Peru'); await p.page.locator('#giveup').tap(); assert.equal((await p.state()).over, null);
  await p.page.locator('#giveup').tap(); assert.equal((await p.state()).over, 'lost');
});
