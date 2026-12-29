// Writes site/nature.js: the course of each river and the outline of each mountain range in tools/nature.txt, with its countries and fact.
// Usage: node tools/build-nature.mjs <folder with ne_10m_rivers_lake_centerlines.geojson and ne_10m_geography_regions_polys.geojson>
// It also compares the countries written by hand with those the map crosses, and prints where they differ, to be looked at by a person.
import fs from 'node:fs';
import vm from 'node:vm';
const here = f => new URL('../' + f, import.meta.url), KM = 6371, folder = process.argv[2];
for (const f of ['d3-array', 'd3-geo', 'topojson-client']) vm.runInThisContext(fs.readFileSync(here(`site/vendor/${f}.min.js`), 'utf8'));
const world = JSON.parse(fs.readFileSync(here('site/world.json'))), ids = new Set(world.countries.map(c => c.id));
const lands = topojson.feature(world.topo, world.topo.objects.c).features.filter(f => ids.has(f.id)).map(f => ({f, b: d3.geoBounds(f)}));
const read = f => JSON.parse(fs.readFileSync(`${folder}/${f}.geojson`)).features.filter(f => f.geometry?.coordinates?.length);
const lines = read('ne_10m_rivers_lake_centerlines'), areas = read('ne_10m_geography_regions_polys'), of = (f, k) => f.properties[k] ?? f.properties[k.toUpperCase()];
const parts = (g, single) => (g.type === single ? [g.coordinates] : g.coordinates).filter(p => p.length);
/** Fewer points, none of them moved, and no part of the line more than `gap` degrees from where it was. */
function simpler(line, gap) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], cos = Math.cos(a[1] * Math.PI / 180), dx = (b[0] - a[0]) * cos, dy = b[1] - a[1], len = Math.hypot(dx, dy); let far = 0, at = 0;
  line.forEach((p, i) => { const x = (p[0] - a[0]) * cos, y = p[1] - a[1], d = len ? Math.abs(x * dy - y * dx) / len : Math.hypot(x, y); if (d > far) { far = d; at = i; } });
  return far <= gap ? [a, b] : [...simpler(line.slice(0, at + 1), gap).slice(0, -1), ...simpler(line.slice(at), gap)];
}
/** Hundredths of a degree, each point as the step from the one before. */
function pack(line) { let x = 0, y = 0; return line.flatMap(p => { const a = Math.round(p[0] * 100), b = Math.round(p[1] * 100), out = [a - x, b - y]; x = a; y = b; return out; }); }
function crossed(kind, shapes) {
  const spots = [], count = {};
  if (kind === 'r') for (const l of shapes) for (let i = 1; i < l.length; i++) { const n = Math.ceil(d3.geoDistance(l[i - 1], l[i]) * KM / 8), t = d3.geoInterpolate(l[i - 1], l[i]); for (let j = 0; j < n; j++) spots.push(t(j / n)); }
  else for (const p of shapes) { const f = {type: 'Polygon', coordinates: p}, [[w, s], [e, n]] = d3.geoBounds(f), by = Math.max(.12, (n - s) / 35); for (let y = s; y < n; y += by) for (let x = w; x < e; x += by * 1.3) if (d3.geoContains(f, [x, y])) spots.push([x, y]); }
  for (const p of spots) for (const {f, b: [[w, s], [e, n]]} of lands) if (p[1] >= s && p[1] <= n && (w <= e ? p[0] >= w && p[0] <= e : p[0] >= w || p[0] <= e) && d3.geoContains(f, p)) count[f.id] = (count[f.id] ?? 0) + 1;
  return Object.keys(count).filter(id => count[id] > (kind === 'r' ? 0 : spots.length * .01));
}
const out = [];
for (const row of fs.readFileSync(here('tools/nature.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#')) {
  const [id, type, name, source, countries, fact] = row.split(' | ').map(x => x.trim()), [, near] = source.match(/@(-?[\d.]+,-?[\d.]+)/) ?? [], cuts = [...source.matchAll(/!(-?[\d.]+(?:,-?[\d.]+){3})/g)].map(m => m[1].split(',').map(Number)), kind = type[0];
  const names = source.split('+').map(n => n.replace(/[@!].*/, '')), said = countries.split(' '), shown = said.filter(c => c[0] !== '~'), all = said.map(c => c.replace('~', '')); for (const c of all) if (!ids.has(c)) throw new Error(`${id}: no country ${c}`);
  let found = (kind === 'r' ? lines : areas.filter(f => /mtn|Plateau/.test(of(f, 'featurecla')))).filter(f => names.includes(of(f, 'name')) || names.includes(of(f, 'name_en')));
  if (near) found = found.filter(f => d3.geoDistance(d3.geoCentroid(f), near.split(',').map(Number)) * KM < 1500); if (!found.length) throw new Error('nothing for ' + id);
  let shapes = found.flatMap(f => kind === 'r' ? parts(f.geometry, 'LineString').map(l => l.map(p => p.slice(0, 2))) : parts(f.geometry, 'Polygon').map(p => p.slice(0, 1).map(l => l.map(q => q.slice(0, 2)))));
  for (const [w, s, e, n] of cuts) { const inside = p => p[0] > w && p[0] < e && p[1] > s && p[1] < n; shapes = shapes.flatMap(l => { const runs = [[]]; for (const p of l) inside(p) ? runs.at(-1).length && runs.push([]) : runs.at(-1).push(p); return runs.filter(x => x.length > 1); }); }
  const map = crossed(kind, shapes), more = map.filter(c => !all.includes(c)), less = shown.filter(c => !map.includes(c)); if (more.length || less.length) console.log(id.padEnd(16), more.length ? 'only on the map: ' + more.join(' ') : '', less.length ? 'only by hand: ' + less.join(' ') : '');
  const lean = kind === 'r' ? shapes.map(l => simpler(l, .06)) : shapes.flatMap(p => p.map(l => { const half = l.length >> 1; return [...simpler(l.slice(0, half + 1), .08).slice(0, -1), ...simpler(l.slice(half), .08)]; })).filter(l => l.length > 3);
  out.push({id, kind, ...type[1] === '*' && {placed: true}, name, ids: shown, also: all.filter(c => !shown.includes(c)), fact, line: lean.filter(l => kind === 'm' || l.length > 1).map(pack)});
}
fs.writeFileSync(here('site/nature.js'), `// Rivers ('r') and mountain ranges ('m'), best known first within each kind. Made by tools/build-nature.mjs from tools/nature.txt and Natural Earth\n// (public domain). \`line\` holds the course or outline in hundredths of a degree, each point as the step from the one before.\nexport const NATURE = [\n${out.map(x => JSON.stringify(x)).join(',\n')}\n];\n`);
console.log(out.filter(x => x.kind === 'r').length, 'rivers,', out.filter(x => x.kind === 'm').length, 'ranges,', fs.statSync(here('site/nature.js')).size, 'bytes');
