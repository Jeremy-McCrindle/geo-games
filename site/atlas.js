// Your map: the countries you have got right, how well you know each, and the milestones on the way. See docs/improvements.md.
// An atlas is {c: {FRA: [1, '2027-01-02']}, m: {found10: '2027-01-02'}}: a step from 1 to 3 with the day it was reached, and
// the day of each milestone.
import {isDay} from './challenge.js';

export const STEPS = ['Found', 'Known', 'By heart'];
/** Days to wait before the next step counts. They set how fast the map fills, and cannot be hurried by playing more. */
export const GAPS = [7, 30];
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

/** Adds what a round got right. Gives the ids that moved, by the step they reached: [found, known, by heart]. */
export function add(atlas, ids, day) {
  const moved = [[], [], []];
  for (const id of new Set(ids)) {
    const [step, since] = atlas.c[id] ?? [0];
    if (step === 3 || step && days(since, day) < GAPS[step - 1]) continue;
    atlas.c[id] = [step + 1, day]; moved[step].push(id);
  }
  return moved;
}
/** How many countries have reached each step or gone past it. */
export const totals = atlas => STEPS.map((_, i) => Object.values(atlas.c).filter(([step]) => step > i).length);

/** Every milestone with how far along it is, in the order they are listed. `countries` are those the games ask about, and
 *  `best` says for each game whether an excellent daily round has been played: {name: {title, text, done}}. */
export function milestones(atlas, countries, best) {
  const [found, , heart] = totals(atlas), all = countries.length, of = (key, text, have, need) => ({key, text, have: Math.min(have, need), need});
  const conts = [...new Set(countries.map(c => c.cont))].sort();
  return [
    ...[10, 50, 100].map(n => of('found' + n, `${n} countries found`, found, n)), of('foundall', `All ${all} countries found`, found, all),
    ...conts.map(k => { const list = countries.filter(c => c.cont === k); return of('all' + k, `All of ${k} found`, list.filter(c => atlas.c[c.id]).length, list.length); }),
    of('heart1', 'First country known by heart', heart, 1), ...[25, 100].map(n => of('heart' + n, `${n} countries known by heart`, heart, n)), of('heartall', `All ${all} known by heart`, heart, all),
    ...Object.entries(best).map(([name, b]) => of('best' + name, `${b.title}: ${b.text}`, +b.done, 1)),
  ];
}
/** Marks the milestones reached since the last look, and gives them. One once marked stays. */
export function mark(atlas, list, day) {
  const now = list.filter(m => m.have >= m.need && !atlas.m[m.key]);
  for (const m of now) atlas.m[m.key] = day;
  return now;
}
/** Two atlases as one: the further step of each country, and the earlier day when they are level. Joining again changes nothing. */
export function join(a, b) {
  const c = {...a.c}, m = {...a.m};
  for (const [id, [step, day]] of Object.entries(b.c)) if (!c[id] || step > c[id][0] || step === c[id][0] && day < c[id][1]) c[id] = [step, day];
  for (const [key, day] of Object.entries(b.m)) if (!m[key] || day < m[key]) m[key] = day;
  return {c, m};
}
/** Only what a real atlas could hold, as it may come from a damaged save or from a link that anyone could write. */
export function clean(raw, ids, today = '9999-12-31', latest = today) {
  // A day later than `latest` comes from a clock set wrong. Left alone it would hold a country back until then.
  const good = day => typeof day === 'string' && isDay(day), fit = day => day > latest ? today : day, pairs = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x) : [];
  return {
    c: Object.fromEntries(pairs(raw?.c).filter(([id, v]) => ids.has(id) && Array.isArray(v) && [1, 2, 3].includes(v[0]) && good(v[1])).map(([id, v]) => [id, [v[0], fit(v[1])]])),
    m: Object.fromEntries(pairs(raw?.m).filter(([key, day]) => /^(found|heart|all|best)[A-Za-z0-9 ]{1,20}$/.test(key) && good(day)).map(([key, day]) => [key, fit(day)])),
  };
}
