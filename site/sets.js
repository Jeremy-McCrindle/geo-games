// The two games made of quick questions: Quiz, a set of capitals, and Higher or lower, a chain of countries.
import {shuffled, dayNumber} from './kit.js';

export const QUIZ = 7, CHAIN = 20;

/** Seven countries to name the capital of, the largest first. A daily set works through one shuffle. A country
 *  in `skip` gives its place to one from half the list away, so the next days do not ask for that one again. */
export function quizSet(list, seed, day, skip = []) {
  if (list.length < QUIZ + skip.length) throw new Error('too few countries for a quiz');
  const order = day ? shuffled(list, 'quiz') : shuffled(list, 'quiz' + seed), from = day ? dayNumber(seed) * QUIZ : 0, out = [];
  const at = i => order[((i % order.length) + order.length) % order.length], fresh = c => !skip.includes(c) && !out.includes(c);
  for (let i = 0; i < QUIZ; i++) if (fresh(at(from + i))) out.push(at(from + i));
  for (let i = from + (order.length >> 1); out.length < QUIZ; i++) if (fresh(at(i))) out.push(at(i));
  return out.sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1));
}
/** Countries to compare, each with its neighbour in the chain. The figures are estimates some years old, so neighbours
 *  differ by at least 30%: newer figures should not turn an answer round. */
export function chain(list, seed) {
  // In a short list the last few can all be too close, so another order is tried.
  for (let turn = 0; turn < 200; turn++) {
    const left = shuffled(list, 'chain' + seed + (turn || '')), out = [left.shift()];
    while (out.length <= CHAIN) {
      const last = out.at(-1).pop, i = left.findIndex(c => Math.max(c.pop, last) / Math.min(c.pop, last) >= 1.3);
      if (i < 0) break;
      out.push(...left.splice(i, 1));
    }
    if (out.length > CHAIN) return out;
  }
  return null;
}
/** Population in words, rounded as an estimate should be. */
export const people = n => n >= 995e6 ? `${(n / 1e9).toFixed(1)} billion` : n >= 9.95e6 ? `${Math.round(n / 1e6)} million` : n >= 9.95e5 ? `${(n / 1e6).toFixed(1)} million` : new Intl.NumberFormat().format(n < 1000 ? Math.round(n / 10) * 10 : +n.toPrecision(2));

/** What the later clues of a capital say. The first clue is the outline, which is enough on its own. */
export function clues(c, byId) {
  const letters = [...c.cap[0]].filter(x => /\p{L}/u.test(x)).length; let k = 0;
  return [
    ['Neighbours', c.nb.length ? c.nb.map(id => byId.get(id).name).sort().join(', ') : 'None by land'],
    ['Flag', null],
    ['Country', c.name],
    ['First letter', `${c.cap[0][0]}, of ${letters} letters`],
    ['Every other letter', [...c.cap[0]].map(x => (/\p{L}/u.test(x) ? (k++ % 2 ? '_' : x) : x)).join('\u2009')],
  ];
}
