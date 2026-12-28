// Pinpoint: five places to find on a blank map, up to 100 points each.
import {daily, pick, km, shuffled, hash} from './kit.js';

export const PLACES = 5, BEST = PLACES * 100;
const GROUPS = [['Africa'], ['Asia'], ['Europe'], ['North America'], ['South America', 'Oceania']];

/** One place from each part of the world, the best known first. A daily puzzle works through each list in turn. */
export function places(list, salt, seed, day) {
  return GROUPS.map(g => { const some = list.filter(c => g.includes(c.cont)); return day ? daily(some, salt + g[0], seed) : pick(some, salt + g[0], seed); })
    .sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1));
}
/** Which of the five ask for the capital: every other one, or all ('c') or none ('l'). */
export const mixed = (seed, kind) => Array.from({length: PLACES}, (_, i) => kind ? kind === 'c' : (i + hash('mixed' + seed)) % 2 === 1);
/** Five places from a chosen part of the world. */
export const placesFrom = (list, salt, seed) => shuffled(list, salt + seed).slice(0, PLACES).sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1));
/** From a pin to a country: the distance to its nearest border and where that is, or 0 inside it. */
export function toCountry(pin, c) {
  if (d3.geoContains(c.shape, pin)) return {km: 0, at: pin};
  let best = {km: Infinity, at: pin};
  const polygons = c.shape.geometry.type === 'Polygon' ? [c.shape.geometry.coordinates] : c.shape.geometry.coordinates;
  for (const ring of polygons.flat()) for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]], parts = Math.ceil(km(a, b) / 40) || 1, along = parts > 1 ? d3.geoInterpolate(a, b) : null;
    for (let k = 0; k < parts; k++) { const at = k ? along(k / parts) : a, d = km(pin, at); if (d < best.km) best = {km: d, at}; }
  }
  return best;
}
export const toCity = (pin, c) => { const at = [c.cap[1], c.cap[2]]; return {km: km(pin, at), at}; };
/** 100 within 30 km, about 80 at 500 km, 60 at 1,000 and 10 at 4,500. */
export const points = d => Math.round(100 * Math.exp(-Math.max(0, d - 30) / 2000));
