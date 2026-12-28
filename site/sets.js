// Games of a few questions in a row: which ones a round asks, and numbers of people as words and points.
import {shuffled, dayNumber} from './kit.js';

export const QUIZ = 7, SIZES = 5;

/** `n` questions. A daily set works through one shuffle. One that is in `skip`, or clashes with another in the set, gives
 *  its place to one from half the list away, so the next days do not ask for that one again. */
export function setOf(list, salt, seed, day, n, skip = [], clash = () => false) {
  if (list.length < n + skip.length) throw new Error(`too few for ${salt}`);
  const order = shuffled(list, day ? salt : salt + seed), from = day ? dayNumber(seed) * n : 0, out = [];
  const at = i => order[((i % order.length) + order.length) % order.length], fresh = c => !skip.includes(c) && !out.includes(c), fits = c => fresh(c) && !out.some(o => clash(o, c));
  for (let i = 0; i < n; i++) if (fits(at(from + i))) out.push(at(from + i));
  const half = from + (order.length >> 1);
  for (let i = 0; out.length < n && i < order.length; i++) if (fits(at(half + i))) out.push(at(half + i));
  for (let i = 0; out.length < n; i++) if (fresh(at(half + i))) out.push(at(half + i));   // a short list may not have enough that differ
  return out;
}
/** The largest countries first, as they are the best known. */
export const bySize = list => [...list].sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1));

/** Population in words, rounded as an estimate should be. */
export const people = n => n >= 995e6 ? `${(n / 1e9).toFixed(1)} billion` : n >= 9.95e6 ? `${Math.round(n / 1e6)} million` : n >= 9.95e5 ? `${(n / 1e6).toFixed(1)} million` : new Intl.NumberFormat().format(n < 1000 ? Math.round(n / 10) * 10 : +n.toPrecision(2));
/** The stops of the slider, each about a tenth more than the last: 10,000 to 2 billion. */
export const sizes = Array.from({length: 128}, (_, i) => +(1e4 * 10 ** (i / 24)).toPrecision(2)).filter(n => n <= 2e9);
/** 100 within a tenth, then less by ratio: 50 for twice or half, 8 for ten times. */
export const sizePoints = (guess, real) => { const r = Math.max(guess, real) / Math.min(guess, real); return Math.round(100 * Math.min(1, (r / 1.1) ** -1.16)); };
