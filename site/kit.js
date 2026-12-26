// Country data and geometry. Load vendor/d3.min.js and vendor/topojson-client.min.js first.
const EARTH = 6371;
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
  .replace(/\bst\b\.?/g, 'saint').replace(/['’.]/g, '').replace(/[^a-z]+/g, ' ').replace(/^the /, '').trim();

export async function load() {
  const w = await (await fetch(new URL('./world.json', import.meta.url))).json();
  // Every shape on the map, including territories and disputed land that are not playable (un === false).
  const shapes = topojson.feature(w.topo, w.topo.objects.c).features;
  const byId = new Map(w.countries.map((c, i) => [c.id, Object.assign(c, {i})]));
  for (const f of shapes) {
    f.country = byId.get(f.id) || null;
    if (f.country) f.country.shape = f;
  }
  for (const c of w.countries) {
    c.area = d3.geoArea(c.shape) * EARTH * EARTH;               // km2
    c.main = largest(c.shape);                                   // biggest landmass, for framing and labels
    c.center = d3.geoCentroid(c.main);                           // [lon, lat]
    c.tiny = c.area < 12000;                                     // needs a marker or enlarged touch target
    c.keys = [c.name, ...c.alias].map(norm);
    c.capKeys = [norm(c.cap[0])];
  }
  return {
    countries: w.countries, shapes, byId, topo: w.topo,
    borders: topojson.mesh(w.topo, w.topo.objects.c, (a, b) => a !== b),
    coast: topojson.mesh(w.topo, w.topo.objects.c, (a, b) => a === b),
    /** Kilometres between the nearest borders; 0 when they touch or are the same country. */
    borderKm(a, b) {
      if (a === b) return 0;
      const i = Math.max(a.i, b.i), j = Math.min(a.i, b.i);
      return w.dist[i * (i - 1) / 2 + j];
    },
  };
}
/** Countries whose names (as listed by `keys`) match what was typed: best first, near spellings last and marked. */
export function search(list, text, keys, n = 6) {
  const k = norm(text);
  if (!k) return [];
  const score = c => Math.min(...keys(c).map(x => x === k ? 0 : x.startsWith(k) ? 1 : x.includes(' ' + k) ? 2
    : k.length > 3 && Math.min(edits(x, k), edits(x.slice(0, k.length), k), edits(x.slice(0, k.length + 1), k)) <= (k.length > 6 ? 2 : 1) ? 3 : 9));
  const hits = list.map(c => ({c, score: score(c)})).filter(x => x.score < 9).sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name));
  return hits.filter(h => h.score < 3 || hits[0].score === 3).slice(0, n);
}
function largest(f) {
  if (f.geometry.type === 'Polygon') return f;
  let best, m = -1;
  for (const p of f.geometry.coordinates) {
    const g = {type: 'Polygon', coordinates: p}, a = d3.geoArea(g);
    if (a > m) { m = a; best = g; }
  }
  return {type: 'Feature', geometry: best};
}
function edits(a, b) {
  let r = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, r[j] + 1, r[j - 1] + (a[i - 1] !== b[j - 1]));
    r = q;
  }
  return r[b.length];
}
/** Great-circle kilometres between two [lon, lat] points. */
export const km = (a, b) => d3.geoDistance(a, b) * EARTH;
/** Compass bearing in degrees from a to b. */
export function bearing([x1, y1], [x2, y2]) {
  const r = Math.PI / 180, dx = (x2 - x1) * r;
  return (Math.atan2(Math.sin(dx) * Math.cos(y2 * r),
    Math.cos(y1 * r) * Math.sin(y2 * r) - Math.sin(y1 * r) * Math.cos(y2 * r) * Math.cos(dx)) / r + 360) % 360;
}
/** The same puzzle for everyone on a local calendar day; `?seed=3` or a replay button passes another number. */
export function pick(list, salt, seed = new Date().toLocaleDateString('en-CA')) {
  let h = 2166136261;
  for (const ch of salt + seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return list[(h >>> 0) % list.length];
}
