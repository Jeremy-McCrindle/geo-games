// Country data and geometry. Load vendor/d3-array.min.js, vendor/d3-geo.min.js and vendor/topojson-client.min.js first.
const EARTH = 6371;
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
  .replace(/\bst\b\.?/g, 'saint').replace(/['’.]/g, '').replace(/[^a-z]+/g, ' ').replace(/^the /, '').trim();

export async function load() {
  const made = {}, once = (k, make) => made[k] ??= make();
  const w = await (await fetch(new URL('./world.json', import.meta.url).href)).json();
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
    c.capKeys = [c.cap[0], ...c.capAlias].map(norm);
  }
  // The borders of tiny countries stay whole, or the smallest would be squashed away.
  const tiny = new Set(), arcs = x => Array.isArray(x) ? x.forEach(arcs) : tiny.add(x < 0 ? ~x : x), rough = (gap, whole) => thin(w.topo, gap, whole);
  for (const g of w.topo.objects.c.geometries) if (byId.get(g.id)?.tiny) arcs(g.arcs);
  /** A map with fewer points, and each country's shape from it, worked out when first drawn. */
  function lighter(gap, whole) {
    const topo = rough(gap, whole), geometry = new Map(topo.objects.c.geometries.map(g => [g.id, g])), shapes = new Map();
    return {...layers(topo), shape(c) {
      if (!shapes.has(c.id)) { const g = topojson.feature(topo, geometry.get(c.id)).geometry, s = solid({coordinates: g.type === 'Polygon' ? [g.coordinates] : g.coordinates}); shapes.set(c.id, s.coordinates.length ? s : c.shape); }
      return shapes.get(c.id);
    }};
  }
  return {
    countries: w.countries, shapes, byId, topo: w.topo,
    // Slow to make, and the home page needs none of them, so each is made when first asked for.
    get map() { return once('map', () => ({...layers(w.topo), shape: c => c.shape})); }, get moving() { return once('moving', () => lighter(.4)); },
    /** Finer: also what the whole globe shows at rest, where its missing points hardly show. Every island is still there. */
    get close() { return once('close', () => lighter(.12, tiny)); }, get movingClose() { return once('movingClose', () => lighter(.12)); },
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
/** A fixed order for a salt, the same on every device. */
export const shuffled = (list, salt) => list.map(c => [hash(salt + c.id), c]).sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(x => x[1]);
export const dayNumber = day => Math.round((Date.parse(day) - Date.parse('2026-12-26')) / 864e5);
/** What the globe draws: all land as one shape, and its lines. */
function layers(topo) {
  const all = topo.objects.c;
  // Antarctica stays apart: joining rebuilds its ring from another corner, and d3 then fills the globe from some angles.
  const joined = topojson.merge(topo, all.geometries.filter(g => g.id !== 'ATA')), south = topojson.feature(topo, all.geometries.find(g => g.id === 'ATA')).geometry;
  return {land: solid({coordinates: [...joined.coordinates, ...(south.type === 'Polygon' ? [south.coordinates] : south.coordinates)]}), borders: topojson.mesh(topo, all, (a, b) => a !== b), coast: offSeam(topojson.mesh(topo, all, (a, b) => a === b))};
}
/** Drops rings that thinning has squashed flat or turned inside out: d3 would paint the whole globe for one of those. */
function solid({coordinates}) {
  const area = ring => d3.geoArea({type: 'Polygon', coordinates: [ring]}), real = a => a > 1e-9 && a < 2 * Math.PI, corners = ring => new Set(ring.map(String)).size > 2;
  return {type: 'MultiPolygon', coordinates: coordinates.filter(([outer]) => corners(outer) && real(area(outer)))
    .map(([outer, ...holes]) => [outer, ...holes.filter(h => corners(h) && real(4 * Math.PI - area(h)))])};
}
/** The same map with points closer than `gap` degrees left out, quick enough to redraw while it moves. With `whole`, a set of
 *  arcs to leave alone, an island too small for that becomes a triangle instead of nothing. */
function thin(topo, gap, whole) {
  const {scale: [sx, sy], translate: [tx, ty]} = topo.transform;
  return {type: 'Topology', objects: topo.objects, arcs: topo.arcs.map((arc, n) => {
    let x = 0, y = 0;
    const points = arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
    if (whole?.has(n)) return points;
    const kept = points.filter((p, i) => {
      // Always kept: ends, and the edge the map data runs along 180 degrees and round the pole.
      if (i === 0 || i === points.length - 1 || p[1] < -84 || Math.abs(p[0]) > 179.9) { x = p[0]; y = p[1]; return true; }
      if (Math.hypot((p[0] - x) * Math.cos(p[1] * Math.PI / 180), p[1] - y) < gap) return false;
      x = p[0]; y = p[1]; return true;
    });
    const last = points.length - 1, island = whole && kept.length < 4 && last > 2 && String(points[0]) === String(points[last]);
    return island ? [0, Math.round(last / 3), Math.round(last * 2 / 3), last].map(i => points[i]) : kept;
  })};
}
/** Today's puzzle: one fixed shuffle of the list, a step a day, so an answer returns only after all the others. */
export function daily(list, salt, day, ahead = 0) {
  const order = list.map(c => [hash(salt + c.id), c]).sort((a, b) => a[0] - b[0] || a[1].id.localeCompare(b[1].id)).map(x => x[1]);
  const n = dayNumber(day) + ahead;
  return order[(n % order.length + order.length) % order.length];
}
/** Coasts without the straight cut the map data makes along 180 degrees. */
function offSeam({coordinates}) {
  const cut = p => Math.abs(p[0]) > 179.99, lines = [];
  for (const line of coordinates) {
    let run = [line[0]];
    for (let i = 1; i < line.length; i++) { if (cut(line[i]) && cut(line[i - 1])) { lines.push(run); run = []; } run.push(line[i]); }
    lines.push(run);
  }
  return {type: 'MultiLineString', coordinates: lines.filter(l => l.length > 1)};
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
/** Direction from a to b in degrees as it looks on a flat map, the shorter way round; not the great-circle route over a pole. */
export function bearing([x1, y1], [x2, y2]) {
  const r = Math.PI / 180, up = y => Math.log(Math.tan(Math.PI / 4 + y * r / 2));
  const dx = ((x2 - x1 + 540) % 360 - 180) * r;
  return (Math.atan2(dx, up(y2) - up(y1)) / r + 360) % 360;
}
/** One item from a list, always the same for the same salt and seed. */
export function pick(list, salt, seed) {
  return list[hash(salt + seed) % list.length];
}
export function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
